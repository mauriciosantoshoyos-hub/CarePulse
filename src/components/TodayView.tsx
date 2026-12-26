import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  Clock,
  Droplets,
  Package,
  Plus,
  RotateCcw,
  SkipForward,
  Sun,
  Sunset,
  Moon,
  Sunrise,
} from 'lucide-react';
import type {
  CarePulseState,
  DoseStatus,
  Medication,
  ScheduledDoseInstance,
} from '../types';
import {
  formatFullDate,
  formatShortDate,
  formatTime12h,
  formatTimeFromIso,
  getDayOfMonth,
  getSurroundingDateKeys,
  getWeekdayShort,
} from '../utils/dateUtils';
import {
  buildDailySchedule,
  calculateRefillInfo,
  computeAdherenceStreak,
  computeDailyAdherence,
} from '../utils/medicineLogic';
import {
  classifyGlucose,
  computeDiabetesSummary,
  formatGlucoseValue,
} from '../utils/diabetesLogic';

interface TodayViewProps {
  state: CarePulseState;
  selectedDateKey: string;
  todayKey: string;
  nowMinutes: number;
  activeReminders: ScheduledDoseInstance[];
  onSelectDate: (dateKey: string) => void;
  onDoseAction: (
    medicationId: string,
    dateKey: string,
    scheduledTime: string,
    status: DoseStatus | null
  ) => void;
  onSnoozeReminder: (instanceKey: string) => void;
  onOpenRefill: (med: Medication) => void;
  onOpenAddMedication: () => void;
  onOpenAddDiabetes: () => void;
  onNavigateTab: (tab: 'today' | 'meds' | 'activity' | 'diabetes') => void;
}

const BUCKET_META: Record<
  ScheduledDoseInstance['bucket'],
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  morning: { label: 'Morning', icon: Sunrise },
  afternoon: { label: 'Afternoon', icon: Sun },
  evening: { label: 'Evening', icon: Sunset },
  bedtime: { label: 'Bedtime', icon: Moon },
};

export const TodayView: React.FC<TodayViewProps> = ({
  state,
  selectedDateKey,
  todayKey,
  nowMinutes,
  activeReminders,
  onSelectDate,
  onDoseAction,
  onSnoozeReminder,
  onOpenRefill,
  onOpenAddMedication,
  onOpenAddDiabetes,
  onNavigateTab,
}) => {
  const dateKeys = useMemo(() => getSurroundingDateKeys(todayKey, 4, 2), [todayKey]);

  const schedule = useMemo(
    () =>
      buildDailySchedule(
        state.medications,
        state.doseLogs,
        selectedDateKey,
        todayKey,
        nowMinutes,
        state.settings.missedGraceMinutes
      ),
    [state.medications, state.doseLogs, selectedDateKey, todayKey, nowMinutes, state.settings.missedGraceMinutes]
  );

  const adherence = useMemo(() => computeDailyAdherence(schedule), [schedule]);

  const streakDays = useMemo(
    () =>
      computeAdherenceStreak(
        state.medications,
        state.doseLogs,
        todayKey,
        nowMinutes,
        state.settings.missedGraceMinutes
      ),
    [state.medications, state.doseLogs, todayKey, nowMinutes, state.settings.missedGraceMinutes]
  );

  const lowSupplyMeds = useMemo(() => {
    return state.medications
      .filter((m) => m.active)
      .map((med) => ({ med, refill: calculateRefillInfo(med, todayKey) }))
      .filter(({ refill }) => refill.urgency !== 'ok')
      .sort((a, b) => a.refill.daysRemaining - b.refill.daysRemaining);
  }, [state.medications, todayKey]);

  const diabetesSummary = useMemo(
    () =>
      computeDiabetesSummary(
        state.diabetesLogs,
        state.settings.targetLowMgdl,
        state.settings.targetHighMgdl,
        todayKey,
        7
      ),
    [state.diabetesLogs, state.settings.targetLowMgdl, state.settings.targetHighMgdl, todayKey]
  );

  const groupedSchedule = useMemo(() => {
    const order: ScheduledDoseInstance['bucket'][] = ['morning', 'afternoon', 'evening', 'bedtime'];
    return order
      .map((bucket) => ({
        bucket,
        items: schedule.filter((s) => s.bucket === bucket),
      }))
      .filter((g) => g.items.length > 0);
  }, [schedule]);

  // SVG progress ring geometry
  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (adherence.percent / 100) * ringCircumference;

  return (
    <div className="space-y-6">
      {/* Horizontal 7-Day Date Strip */}
      <section aria-label="Select schedule date" className="bg-white rounded-2xl border border-[#DCE5E2] p-3">
        <div className="flex items-center justify-between px-1 mb-2.5">
          <h2 className="text-sm font-semibold text-[#11211D]">
            {formatFullDate(selectedDateKey, todayKey)}
          </h2>
          {selectedDateKey !== todayKey && (
            <button
              type="button"
              onClick={() => onSelectDate(todayKey)}
              className="text-xs font-medium text-[#0F766E] hover:text-[#0D9488] px-2 py-1 rounded-lg hover:bg-[#ECF7F5] transition-colors whitespace-nowrap"
            >
              Jump to Today
            </button>
          )}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {dateKeys.map((key) => {
            const isSelected = key === selectedDateKey;
            const isToday = key === todayKey;
            const daySched = buildDailySchedule(
              state.medications,
              state.doseLogs,
              key,
              todayKey,
              nowMinutes,
              state.settings.missedGraceMinutes
            );
            const dayAdh = computeDailyAdherence(daySched);
            const hasMissed = dayAdh.missed > 0;
            const allDone = dayAdh.total > 0 && dayAdh.taken === dayAdh.total;

            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectDate(key)}
                aria-label={`View schedule for ${formatFullDate(key, todayKey)}`}
                aria-pressed={isSelected}
                className={`min-h-[58px] flex flex-col items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E] ${
                  isSelected
                    ? 'bg-[#0F766E] text-white'
                    : isToday
                    ? 'bg-[#EAF5F3] text-[#0F766E] hover:bg-[#DCF0EC]'
                    : 'bg-transparent text-[#2A3D37] hover:bg-[#F1F5F4]'
                }`}
              >
                <span
                  className={`text-[11px] font-medium ${
                    isSelected ? 'text-[#CCFBF1]' : 'text-[#526660]'
                  }`}
                >
                  {getWeekdayShort(key)}
                </span>
                <span className="text-base font-bold tabular-nums leading-tight mt-0.5">
                  {getDayOfMonth(key)}
                </span>
                <span className="h-1.5 mt-1 flex items-center justify-center" aria-hidden="true">
                  {allDone ? (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-[#99F6E4]' : 'bg-[#15803D]'
                      }`}
                    />
                  ) : hasMissed ? (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-[#FECACA]' : 'bg-[#B91C1C]'
                      }`}
                    />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Daily Reminders Banner (Android-style actionable alert) */}
      {selectedDateKey === todayKey && activeReminders.length > 0 && (
        <section
          aria-label="Active medication reminders"
          className="bg-[#EAF6F4] border border-[#99DDD5] rounded-2xl p-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F5E58] mb-3">
            <Bell className="w-4 h-4 shrink-0" />
            <span>
              {activeReminders.length === 1
                ? '1 Daily Reminder Ready'
                : `${activeReminders.length} Daily Reminders Ready`}
            </span>
          </div>
          <div className="space-y-2.5">
            {activeReminders.slice(0, 3).map((rem) => (
              <div
                key={rem.key}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-xl p-3.5 border border-[#CDE9E5]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#11211D] truncate">
                    {rem.medication.name}{' '}
                    <span className="font-normal text-[#526660]">{rem.medication.dosage}</span>
                  </p>
                  <p className="text-xs text-[#526660] mt-0.5 tabular-nums">
                    Scheduled {formatTime12h(rem.scheduledTime)}
                    {rem.medication.instructions ? ` · ${rem.medication.instructions}` : ''}
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSnoozeReminder(rem.key)}
                    aria-label={`Snooze ${rem.medication.name} reminder for 15 minutes`}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD7D3] bg-white text-xs font-medium text-[#2A3D37] hover:bg-[#F3F6F5] transition-colors whitespace-nowrap"
                  >
                    Snooze 15m
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onDoseAction(rem.medication.id, rem.dateKey, rem.scheduledTime, 'taken')
                    }
                    aria-label={`Take ${rem.medication.name} ${formatTime12h(rem.scheduledTime)} now`}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D9488] transition-colors whitespace-nowrap"
                  >
                    Take Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Responsive 2-Column Layout on Desktop, Clean Stacked on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Daily Medication Schedule */}
        <div className="lg:col-span-8 space-y-5">
          {groupedSchedule.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#DCE5E2] p-8 text-center">
              <p className="text-base font-semibold text-[#11211D]">No doses scheduled</p>
              <p className="text-sm text-[#526660] mt-1">
                Add your first medication to receive daily reminders and track refills.
              </p>
              <button
                type="button"
                onClick={onOpenAddMedication}
                className="mt-4 inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-medium hover:bg-[#0D9488] transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add Medication</span>
              </button>
            </div>
          ) : (
            groupedSchedule.map(({ bucket, items }) => {
              const BucketIcon = BUCKET_META[bucket].icon;
              return (
                <section
                  key={bucket}
                  aria-label={`${BUCKET_META[bucket].label} medications`}
                  className="bg-white rounded-2xl border border-[#DCE5E2] overflow-hidden"
                >
                  <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#ECF1EF]">
                    <div className="flex items-center gap-2">
                      <BucketIcon className="w-4 h-4 text-[#0F766E]" />
                      <h3 className="text-sm font-bold text-[#11211D]">
                        {BUCKET_META[bucket].label}
                      </h3>
                    </div>
                    <span className="text-xs text-[#526660] tabular-nums">
                      {items.filter((i) => i.status === 'taken').length} of {items.length} taken
                    </span>
                  </div>

                  <ul className="divide-y divide-[#EEF3F1]">
                    {items.map((inst) => {
                      const timeLabel = formatTime12h(inst.scheduledTime);
                      const isTaken = inst.status === 'taken';
                      const isSkipped = inst.status === 'skipped';
                      const isMissed = inst.status === 'missed';

                      return (
                        <li
                          key={inst.key}
                          className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-[#FAFDFC] transition-colors"
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                                isTaken
                                  ? 'bg-[#EAF8EE] text-[#15803D]'
                                  : isMissed
                                  ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                  : isSkipped
                                  ? 'bg-[#F1F5F4] text-[#526660]'
                                  : 'bg-[#EAF5F3] text-[#0F766E]'
                              }`}
                              aria-hidden="true"
                            >
                              {isTaken ? (
                                <Check className="w-5 h-5" />
                              ) : isMissed ? (
                                <AlertTriangle className="w-5 h-5" />
                              ) : isSkipped ? (
                                <SkipForward className="w-4 h-4" />
                              ) : (
                                <Clock className="w-4 h-4" />
                              )}
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-baseline gap-2 flex-wrap">
                                <p
                                  className={`text-base font-semibold leading-snug ${
                                    isTaken
                                      ? 'text-[#3F534D]'
                                      : 'text-[#11211D]'
                                  }`}
                                >
                                  {inst.medication.name}
                                </p>
                                <span className="text-sm font-medium text-[#526660] tabular-nums">
                                  {inst.medication.dosage}
                                </span>
                              </div>

                              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-[#526660] mt-1 tabular-nums">
                                <span className="font-mono font-medium text-[#2A3D37]">
                                  {timeLabel}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {inst.medication.doseQuantity} {inst.medication.unitLabel}
                                  {inst.medication.doseQuantity !== 1 ? 's' : ''}
                                </span>
                              </div>
                              {inst.medication.instructions && (
                                <p className="text-xs text-[#647872] mt-0.5 line-clamp-1">
                                  {inst.medication.instructions}
                                </p>
                              )}

                              {/* Explicit accessible status text (never color-only) */}
                              <div className="mt-1.5 text-xs font-medium tabular-nums">
                                {isTaken && (
                                  <span className="text-[#15803D]">
                                    Taken
                                    {inst.log?.loggedAt
                                      ? ` at ${formatTimeFromIso(inst.log.loggedAt)}`
                                      : ''}
                                  </span>
                                )}
                                {isMissed && (
                                  <span className="text-[#B91C1C]">
                                    Missed dose · Tap Take if taken late
                                  </span>
                                )}
                                {isSkipped && (
                                  <span className="text-[#526660]">Skipped</span>
                                )}
                                {inst.status === 'due' && (
                                  <span className="text-[#0F766E]">Due now</span>
                                )}
                                {inst.status === 'upcoming' && (
                                  <span className="text-[#647872]">Scheduled</span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Action buttons (>= 44px touch targets) */}
                          <div className="flex items-center gap-2 shrink-0 sm:ml-2">
                            {isTaken || isSkipped ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onDoseAction(
                                    inst.medication.id,
                                    inst.dateKey,
                                    inst.scheduledTime,
                                    null
                                  )
                                }
                                aria-label={`Undo ${inst.medication.name} ${timeLabel}`}
                                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D4DFDC] bg-white text-xs font-medium text-[#2A3D37] hover:bg-[#F3F6F5] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Undo</span>
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onDoseAction(
                                      inst.medication.id,
                                      inst.dateKey,
                                      inst.scheduledTime,
                                      'skipped'
                                    )
                                  }
                                  aria-label={`Skip ${inst.medication.name} ${timeLabel}`}
                                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D4DFDC] bg-white text-xs font-medium text-[#4A5D57] hover:bg-[#F3F6F5] transition-colors whitespace-nowrap"
                                >
                                  Skip
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onDoseAction(
                                      inst.medication.id,
                                      inst.dateKey,
                                      inst.scheduledTime,
                                      'taken'
                                    )
                                  }
                                  aria-label={`Take ${inst.medication.name} ${timeLabel}`}
                                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D9488] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                                >
                                  <Check className="w-4 h-4" />
                                  <span>Take</span>
                                </button>
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })
          )}
        </div>

        {/* Right Column: Adherence Summary, Refill Alerts & Diabetes Snapshot */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Adherence Progress Card */}
          <section
            aria-label="Daily progress summary"
            className="bg-white rounded-2xl border border-[#DCE5E2] p-5"
          >
            <div className="flex items-center gap-4">
              <div className="relative w-20 h-20 shrink-0">
                <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
                  <circle
                    cx="40"
                    cy="40"
                    r={ringRadius}
                    fill="none"
                    stroke="#E6EFECE6"
                    strokeWidth="7"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r={ringRadius}
                    fill="none"
                    stroke="#0F766E"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-[stroke-dashoffset] duration-300"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span
                    className="text-lg font-bold font-mono text-[#11211D] tabular-nums"
                    data-testid="today-adherence-percent"
                  >
                    {adherence.percent}%
                  </span>
                </div>
              </div>

              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#11211D]">Daily Adherence</h3>
                <p
                  className="text-sm text-[#4A5D57] mt-0.5 tabular-nums"
                  data-testid="today-taken-count"
                >
                  {adherence.taken} of {adherence.total} doses taken
                </p>
                <p className="text-xs text-[#647872] mt-1 tabular-nums">
                  {streakDays > 0 ? `${streakDays}-day steady streak` : 'Log doses to start a streak'}
                  {adherence.missed > 0 ? ` · ${adherence.missed} missed` : ''}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-[#EEF3F1] text-center">
              <div>
                <p className="text-xs text-[#526660]">Taken</p>
                <p className="text-base font-bold font-mono text-[#15803D] tabular-nums mt-0.5">
                  {adherence.taken}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#526660]">Remaining</p>
                <p className="text-base font-bold font-mono text-[#0F766E] tabular-nums mt-0.5">
                  {adherence.pending}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#526660]">Missed</p>
                <p className="text-base font-bold font-mono text-[#B91C1C] tabular-nums mt-0.5">
                  {adherence.missed}
                </p>
              </div>
            </div>
          </section>

          {/* Refill Countdown Alerts */}
          <section
            aria-label="Upcoming refills"
            className="bg-white rounded-2xl border border-[#DCE5E2] p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-[#0F766E]" />
                <h3 className="text-sm font-bold text-[#11211D]">Refill Watch</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('meds')}
                className="text-xs font-medium text-[#0F766E] hover:underline"
              >
                All meds
              </button>
            </div>

            {lowSupplyMeds.length === 0 ? (
              <p className="text-sm text-[#526660]">
                All medications have plenty of supply on hand.
              </p>
            ) : (
              <ul className="divide-y divide-[#EEF3F1]">
                {lowSupplyMeds.map(({ med, refill }) => (
                  <li key={med.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#11211D] truncate">{med.name}</p>
                      <p
                        className={`text-xs font-medium mt-0.5 tabular-nums ${
                          refill.urgency === 'empty' || refill.urgency === 'urgent'
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]'
                        }`}
                      >
                        {refill.urgency === 'empty'
                          ? 'Out of stock'
                          : `${refill.daysRemaining} day${refill.daysRemaining !== 1 ? 's' : ''} left`}{' '}
                        · Refill by {formatShortDate(refill.estimatedRefillDate)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenRefill(med)}
                      aria-label={`Log refill for ${med.name}`}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#CBD7D3] bg-[#F7FAF9] text-xs font-semibold text-[#0F766E] hover:bg-[#EAF5F3] transition-colors whitespace-nowrap shrink-0"
                    >
                      Log Refill
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Diabetes Snapshot */}
          <section
            aria-label="Diabetes quick snapshot"
            className="bg-white rounded-2xl border border-[#DCE5E2] p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-[#0F766E]" />
                <h3 className="text-sm font-bold text-[#11211D]">Diabetes Snapshot</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('diabetes')}
                className="text-xs font-medium text-[#0F766E] hover:underline"
              >
                Open log
              </button>
            </div>

            {diabetesSummary.latestReading && diabetesSummary.latestReading.glucoseMgdl !== null ? (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#526660]">Latest Blood Sugar</p>
                    <p className="text-2xl font-bold font-mono text-[#11211D] tabular-nums mt-0.5">
                      {formatGlucoseValue(
                        diabetesSummary.latestReading.glucoseMgdl,
                        state.settings.glucoseUnit
                      )}{' '}
                      <span className="text-xs font-sans font-normal text-[#526660]">
                        {state.settings.glucoseUnit}
                      </span>
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      classifyGlucose(
                        diabetesSummary.latestReading.glucoseMgdl,
                        state.settings.targetLowMgdl,
                        state.settings.targetHighMgdl
                      ).category === 'in_range'
                        ? 'text-[#15803D]'
                        : classifyGlucose(
                            diabetesSummary.latestReading.glucoseMgdl,
                            state.settings.targetLowMgdl,
                            state.settings.targetHighMgdl
                          ).category === 'low'
                        ? 'text-[#B91C1C]'
                        : 'text-[#B45309]'
                    }`}
                  >
                    {
                      classifyGlucose(
                        diabetesSummary.latestReading.glucoseMgdl,
                        state.settings.targetLowMgdl,
                        state.settings.targetHighMgdl
                      ).label
                    }
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-[#526660] pt-3 border-t border-[#EEF3F1] tabular-nums">
                  <span>
                    7-day avg:{' '}
                    <strong className="font-mono text-[#11211D]">
                      {diabetesSummary.averageMgdl !== null
                        ? formatGlucoseValue(diabetesSummary.averageMgdl, state.settings.glucoseUnit)
                        : '—'}
                    </strong>
                  </span>
                  <span>
                    Insulin today:{' '}
                    <strong className="font-mono text-[#11211D]">
                      {diabetesSummary.todayTotalInsulin} u
                    </strong>
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#526660]">No blood sugar readings logged yet.</p>
            )}

            <button
              type="button"
              onClick={onOpenAddDiabetes}
              className="mt-4 w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD7D3] bg-[#F7FAF9] text-sm font-semibold text-[#11211D] hover:bg-[#EAF5F3] hover:border-[#99DDD5] transition-colors"
            >
              Log Blood Sugar or Insulin
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
};
