import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedState } from '../data/seedData';
import {
  applyDoseAction,
  applyRefill,
  buildActivityFeedForRange,
  buildDailySchedule,
  calculateRefillInfo,
  computeDailyAdherence,
  findActiveReminders,
} from './medicineLogic';
import {
  classifyGlucose,
  computeDiabetesSummary,
  formatGlucoseValue,
  mgdlToMmol,
  mmolToMgdl,
} from './diabetesLogic';
import {
  mergeCarePulseStates,
  parseAndValidateBackup,
  serializeBackup,
} from './backup';
import { addDays, toDateKey } from './dateUtils';

test('calculateRefillInfo computes days remaining, date, and urgency thresholds', () => {
  const seed = createSeedState(new Date(2026, 11, 26, 9, 30));
  const todayKey = '2026-12-26';

  const lisinopril = seed.medications.find((m) => m.id === 'med_lisinopril')!;
  const info = calculateRefillInfo(lisinopril, todayKey);
  assert.equal(info.daysRemaining, 4);
  assert.equal(info.estimatedRefillDate, '2026-12-30');
  assert.equal(info.urgency, 'soon');

  const metformin = seed.medications.find((m) => m.id === 'med_metformin')!;
  const metInfo = calculateRefillInfo(metformin, todayKey);
  assert.equal(metInfo.dailyUsage, 2);
  assert.equal(metInfo.daysRemaining, 17);
  assert.equal(metInfo.urgency, 'ok');

  const emptyMed = { ...lisinopril, currentSupply: 0 };
  assert.equal(calculateRefillInfo(emptyMed, todayKey).urgency, 'empty');
});

test('applyDoseAction decrements supply on take and restores supply on undo', () => {
  const seed = createSeedState(new Date(2026, 11, 26, 9, 30));
  const todayKey = '2026-12-26';
  const beforeSupply = seed.medications.find((m) => m.id === 'med_metformin')!.currentSupply;

  const afterTake = applyDoseAction(seed, {
    medicationId: 'med_metformin',
    dateKey: todayKey,
    scheduledTime: '19:30',
    status: 'taken',
    timestampIso: '2026-12-26T19:31:00.000Z',
  });
  const afterTakeSupply = afterTake.medications.find((m) => m.id === 'med_metformin')!.currentSupply;
  assert.equal(afterTakeSupply, beforeSupply - 1);

  const afterUndo = applyDoseAction(afterTake, {
    medicationId: 'med_metformin',
    dateKey: todayKey,
    scheduledTime: '19:30',
    status: null,
    timestampIso: '2026-12-26T19:32:00.000Z',
  });
  const restoredSupply = afterUndo.medications.find((m) => m.id === 'med_metformin')!.currentSupply;
  assert.equal(restoredSupply, beforeSupply);
});

test('buildDailySchedule flags past unlogged doses as missed and due doses accurately', () => {
  const seed = createSeedState(new Date(2026, 11, 26, 9, 30));
  const todayKey = '2026-12-26';
  // At 15:30 (930 mins), 13:00 Vitamin D3 is 150 mins past (>120 grace) -> missed
  const schedule = buildDailySchedule(seed.medications, seed.doseLogs, todayKey, todayKey, 930, 120);
  const vitD = schedule.find((s) => s.medication.id === 'med_vitd3')!;
  const eveMet = schedule.find((s) => s.medication.id === 'med_metformin' && s.scheduledTime === '19:30')!;

  assert.equal(vitD.status, 'missed');
  assert.equal(eveMet.status, 'upcoming');

  const adherence = computeDailyAdherence(schedule);
  assert.equal(adherence.taken, 2);
  assert.equal(adherence.missed, 1);
  assert.equal(adherence.total, 6);

  const activeReminders = findActiveReminders(schedule, 930, 15, {});
  assert.ok(activeReminders.some((r) => r.key === vitD.key));
  const snoozedReminders = findActiveReminders(schedule, 930, 15, { [vitD.key]: 945 });
  assert.equal(snoozedReminders.some((r) => r.key === vitD.key), false);

  // Newly added medication today must not show as missed yesterday
  const brandNewMed = {
    ...seed.medications[0],
    id: 'med_added_today',
    name: 'Brand New Med',
    createdAt: '2026-12-26T09:00:00.000Z',
  };
  const yesterdaySchedule = buildDailySchedule(
    [brandNewMed],
    [],
    '2026-12-25',
    todayKey,
    930,
    120
  );
  assert.equal(yesterdaySchedule.length, 0);
});

test('applyRefill increases supply and appends refill history', () => {
  const seed = createSeedState(new Date(2026, 11, 26, 9, 30));
  const next = applyRefill(seed, 'med_lisinopril', 30, '2026-12-26', 'Picked up at CVS');
  const updated = next.medications.find((m) => m.id === 'med_lisinopril')!;
  assert.equal(updated.currentSupply, 34);
  assert.equal(updated.lastRefillDate, '2026-12-26');
  assert.equal(next.refillHistory.length, seed.refillHistory.length + 1);
  assert.equal(calculateRefillInfo(updated, '2026-12-26').urgency, 'ok');
});

test('buildActivityFeedForRange includes taken, missed, and skipped logs sorted newest first', () => {
  const seed = createSeedState(new Date(2026, 11, 26, 9, 30));
  const feed = buildActivityFeedForRange(seed.medications, seed.doseLogs, '2026-12-26', 570, 120, 5);
  assert.ok(feed.length >= 20);
  assert.ok(feed.some((i) => i.status === 'taken'));
  assert.ok(feed.some((i) => i.status === 'missed'));
  assert.ok(feed.some((i) => i.status === 'skipped'));
  assert.ok(feed[0].dateKey >= feed[feed.length - 1].dateKey);
});

test('diabetes conversions, range classification, and summary calculations work accurately', () => {
  assert.equal(mgdlToMmol(180), 10.0);
  assert.equal(mmolToMgdl(5.5), 99);
  assert.equal(formatGlucoseValue(126, 'mmol/L'), '7.0');
  assert.equal(classifyGlucose(65, 70, 180).category, 'low');
  assert.equal(classifyGlucose(120, 70, 180).category, 'in_range');
  assert.equal(classifyGlucose(210, 70, 180).category, 'high');
  assert.equal(classifyGlucose(280, 70, 180).category, 'very_high');

  const seed = createSeedState(new Date(2026, 11, 26, 9, 30));
  const summary = computeDiabetesSummary(seed.diabetesLogs, 70, 180, '2026-12-26', 7);
  assert.equal(summary.readingCount, 10);
  assert.equal(summary.lowCount, 1);
  assert.equal(summary.highCount, 1);
  assert.equal(summary.inRangeCount, 8);
  assert.equal(summary.timeInRangePercent, 80);
  assert.equal(summary.todayTotalInsulin, 4);
  assert.equal(summary.todayRapidInsulin, 4);
});

test('JSON backup export, validation, invalid input rejection, and merge import', () => {
  const seed = createSeedState(new Date(2026, 11, 26, 9, 30));
  const json = serializeBackup(seed, '2026-12-26T10:00:00.000Z');
  const parsed = parseAndValidateBackup(json);

  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.payload.app, 'CarePulse');
    assert.equal(parsed.payload.counts.medications, seed.medications.length);
    assert.equal(parsed.payload.counts.diabetesLogs, seed.diabetesLogs.length);
  }

  // Reject malformed JSON and wrong schemas
  assert.equal(parseAndValidateBackup('{not json').ok, false);
  assert.equal(parseAndValidateBackup(JSON.stringify({ app: 'OtherApp', data: {} })).ok, false);
  assert.equal(
    parseAndValidateBackup(
      JSON.stringify({
        app: 'CarePulse',
        schemaVersion: 1,
        data: {
          medications: [{ id: 'x', name: 'BadTime', dosage: '5mg', times: ['99:999'], currentSupply: 10 }],
          doseLogs: [],
        },
      })
    ).ok,
    false
  );

  // Merge preserves existing records and adds new ones without duplicating matching IDs
  const todayKey = toDateKey(new Date(2026, 11, 26));
  const incomingState = {
    ...seed,
    medications: [
      {
        ...seed.medications[0],
        currentSupply: 50,
      },
      {
        id: 'med_new_imported',
        name: 'Metoprolol',
        dosage: '25 mg',
        form: 'tablet' as const,
        doseQuantity: 1,
        unitLabel: 'tablet',
        times: ['09:00'],
        instructions: 'Morning blood pressure dose',
        currentSupply: 28,
        refillPackSize: 30,
        refillAlertDays: 7,
        remindersEnabled: true,
        active: true,
        createdAt: `${addDays(todayKey, -1)}T09:00:00.000Z`,
      },
    ],
  };

  const merged = mergeCarePulseStates(seed, incomingState);
  assert.equal(merged.medications.length, seed.medications.length + 1);
  assert.equal(merged.medications.find((m) => m.id === 'med_metformin')!.currentSupply, 50);
  assert.ok(merged.medications.some((m) => m.id === 'med_new_imported'));
});
