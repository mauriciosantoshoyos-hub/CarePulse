import type {
  CarePulseState,
  DerivedDoseStatus,
  DoseLogEntry,
  DoseStatus,
  Medication,
  RefillInfo,
  RefillUrgency,
  ScheduledDoseInstance,
} from '../types';
import { addDays, daysBetweenDates, getTimeOfDayBucket, timeToMinutes } from './dateUtils';

export function makeDoseKey(medicationId: string, dateKey: string, scheduledTime: string): string {
  return `${medicationId}__${dateKey}__${scheduledTime}`;
}

export function calculateRefillInfo(med: Medication, referenceDateKey: string): RefillInfo {
  const dosesPerDay = Math.max(1, med.times.length);
  const dailyUsage = Math.max(0.01, dosesPerDay * Math.max(0.25, med.doseQuantity));
  const supply = Math.max(0, med.currentSupply);
  const packBase = Math.max(1, med.refillPackSize || 30);

  let daysRemaining: number;
  let estimatedRefillDate: string;

  if (med.manualRefillDate) {
    estimatedRefillDate = med.manualRefillDate;
    daysRemaining = Math.max(0, daysBetweenDates(referenceDateKey, med.manualRefillDate));
  } else {
    daysRemaining = Math.floor(supply / dailyUsage);
    estimatedRefillDate = addDays(referenceDateKey, daysRemaining);
  }

  let urgency: RefillUrgency = 'ok';
  if (supply <= 0 || daysRemaining === 0) {
    urgency = 'empty';
  } else if (daysRemaining <= Math.min(3, med.refillAlertDays)) {
    urgency = 'urgent';
  } else if (daysRemaining <= med.refillAlertDays) {
    urgency = 'soon';
  }

  const percentSupply = Math.min(100, Math.round((supply / packBase) * 100));

  return {
    daysRemaining,
    dailyUsage,
    estimatedRefillDate,
    urgency,
    percentSupply,
  };
}

export function buildDailySchedule(
  medications: Medication[],
  doseLogs: DoseLogEntry[],
  dateKey: string,
  todayKey: string,
  nowMinutes: number,
  missedGraceMinutes = 120
): ScheduledDoseInstance[] {
  const logByKey = new Map<string, DoseLogEntry>();
  for (const log of doseLogs) {
    if (log.dateKey === dateKey) {
      logByKey.set(makeDoseKey(log.medicationId, log.dateKey, log.scheduledTime), log);
    }
  }

  const isPastDay = dateKey < todayKey;
  const isToday = dateKey === todayKey;

  const instances: ScheduledDoseInstance[] = [];
  for (const med of medications) {
    if (!med.active) continue;
    const createdDateKey = med.createdAt ? med.createdAt.slice(0, 10) : '';
    if (createdDateKey && /^\d{4}-\d{2}-\d{2}$/.test(createdDateKey) && dateKey < createdDateKey) {
      continue;
    }
    for (const scheduledTime of med.times) {
      const key = makeDoseKey(med.id, dateKey, scheduledTime);
      const log = logByKey.get(key);
      let status: DerivedDoseStatus;

      if (log) {
        status = log.status;
      } else if (isPastDay) {
        status = 'missed';
      } else if (isToday) {
        const schedMin = timeToMinutes(scheduledTime);
        if (nowMinutes - schedMin > missedGraceMinutes) {
          status = 'missed';
        } else if (nowMinutes >= schedMin - 30) {
          status = 'due';
        } else {
          status = 'upcoming';
        }
      } else {
        status = 'upcoming';
      }

      instances.push({
        key,
        medication: med,
        dateKey,
        scheduledTime,
        bucket: getTimeOfDayBucket(scheduledTime),
        status,
        log,
      });
    }
  }

  instances.sort((a, b) => {
    const diff = timeToMinutes(a.scheduledTime) - timeToMinutes(b.scheduledTime);
    if (diff !== 0) return diff;
    return a.medication.name.localeCompare(b.medication.name);
  });

  return instances;
}

export interface DailyAdherenceSummary {
  total: number;
  taken: number;
  missed: number;
  skipped: number;
  pending: number;
  percent: number;
}

export function computeDailyAdherence(instances: ScheduledDoseInstance[]): DailyAdherenceSummary {
  let taken = 0;
  let missed = 0;
  let skipped = 0;
  let pending = 0;

  for (const inst of instances) {
    if (inst.status === 'taken') taken++;
    else if (inst.status === 'missed') missed++;
    else if (inst.status === 'skipped') skipped++;
    else pending++;
  }

  const total = instances.length;
  const percent = total === 0 ? 100 : Math.round((taken / total) * 100);
  return { total, taken, missed, skipped, pending, percent };
}

export function computeAdherenceStreak(
  medications: Medication[],
  doseLogs: DoseLogEntry[],
  todayKey: string,
  nowMinutes: number,
  missedGraceMinutes = 120,
  maxLookbackDays = 30
): number {
  let streak = 0;
  for (let offset = 0; offset < maxLookbackDays; offset++) {
    const dayKey = addDays(todayKey, -offset);
    const schedule = buildDailySchedule(
      medications,
      doseLogs,
      dayKey,
      todayKey,
      nowMinutes,
      missedGraceMinutes
    );
    if (schedule.length === 0) break;

    const summary = computeDailyAdherence(schedule);
    if (offset === 0) {
      // Today counts if user has taken at least one dose and hasn't missed any, or completed >= 80%
      if (summary.taken > 0 && summary.missed === 0) {
        streak++;
      } else if (summary.missed > 0) {
        break;
      }
      continue;
    }

    if (summary.percent >= 80) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

export function findActiveReminders(
  todayInstances: ScheduledDoseInstance[],
  nowMinutes: number,
  leadMinutes: number,
  snoozedUntilMinutes: Record<string, number>
): ScheduledDoseInstance[] {
  return todayInstances.filter((inst) => {
    if (!inst.medication.remindersEnabled) return false;
    if (inst.status === 'taken' || inst.status === 'skipped') return false;
    const snoozedUntil = snoozedUntilMinutes[inst.key];
    if (typeof snoozedUntil === 'number' && nowMinutes < snoozedUntil) {
      return false;
    }
    const schedMin = timeToMinutes(inst.scheduledTime);
    // Due within lead window before scheduled time, or overdue today (status due/missed without log)
    return nowMinutes >= schedMin - leadMinutes;
  });
}

export interface DoseActionInput {
  medicationId: string;
  dateKey: string;
  scheduledTime: string;
  status: DoseStatus | null; // null = undo/clear log
  timestampIso: string;
  note?: string;
}

export function applyDoseAction(state: CarePulseState, input: DoseActionInput): CarePulseState {
  const med = state.medications.find((m) => m.id === input.medicationId);
  if (!med) return state;

  const id = makeDoseKey(input.medicationId, input.dateKey, input.scheduledTime);
  const existingLog = state.doseLogs.find((l) => l.id === id);

  let supplyDelta = 0;
  const wasTaken = existingLog?.status === 'taken';
  const willBeTaken = input.status === 'taken';

  if (!wasTaken && willBeTaken) {
    supplyDelta = -med.doseQuantity;
  } else if (wasTaken && !willBeTaken) {
    supplyDelta = med.doseQuantity;
  }

  const nextMedications =
    supplyDelta === 0
      ? state.medications
      : state.medications.map((m) =>
          m.id === med.id
            ? { ...m, currentSupply: Math.max(0, Number((m.currentSupply + supplyDelta).toFixed(2))) }
            : m
        );

  let nextLogs: DoseLogEntry[];
  if (input.status === null) {
    nextLogs = state.doseLogs.filter((l) => l.id !== id);
  } else {
    const newEntry: DoseLogEntry = {
      id,
      medicationId: med.id,
      medicationName: med.name,
      dosage: med.dosage,
      dateKey: input.dateKey,
      scheduledTime: input.scheduledTime,
      status: input.status,
      loggedAt: input.timestampIso,
      note: input.note,
    };
    if (existingLog) {
      nextLogs = state.doseLogs.map((l) => (l.id === id ? newEntry : l));
    } else {
      nextLogs = [newEntry, ...state.doseLogs];
    }
  }

  return {
    ...state,
    medications: nextMedications,
    doseLogs: nextLogs,
  };
}

export function applyRefill(
  state: CarePulseState,
  medicationId: string,
  quantityAdded: number,
  refillDateKey: string,
  note?: string
): CarePulseState {
  const med = state.medications.find((m) => m.id === medicationId);
  if (!med || quantityAdded <= 0) return state;

  const updatedMeds = state.medications.map((m) =>
    m.id === medicationId
      ? {
          ...m,
          currentSupply: Number((m.currentSupply + quantityAdded).toFixed(2)),
          lastRefillDate: refillDateKey,
          manualRefillDate: undefined,
        }
      : m
  );

  const refillEntry = {
    id: `refill_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    medicationId: med.id,
    medicationName: med.name,
    quantityAdded,
    refillDate: refillDateKey,
    note: note?.trim() || undefined,
  };

  return {
    ...state,
    medications: updatedMeds,
    refillHistory: [refillEntry, ...state.refillHistory],
  };
}

export function buildActivityFeedForRange(
  medications: Medication[],
  doseLogs: DoseLogEntry[],
  todayKey: string,
  nowMinutes: number,
  missedGraceMinutes: number,
  daysCount = 7
): ScheduledDoseInstance[] {
  const all: ScheduledDoseInstance[] = [];
  for (let offset = 0; offset < daysCount; offset++) {
    const dayKey = addDays(todayKey, -offset);
    const daySchedule = buildDailySchedule(
      medications,
      doseLogs,
      dayKey,
      todayKey,
      nowMinutes,
      missedGraceMinutes
    );
    for (const inst of daySchedule) {
      // Activity log shows resolved doses: taken, missed, skipped
      if (inst.status === 'taken' || inst.status === 'missed' || inst.status === 'skipped') {
        all.push(inst);
      }
    }
  }
  // Sort newest date first, latest scheduled time first
  all.sort((a, b) => {
    if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey);
    return timeToMinutes(b.scheduledTime) - timeToMinutes(a.scheduledTime);
  });
  return all;
}
