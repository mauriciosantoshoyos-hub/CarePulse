import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  History,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import type { CarePulseState, DoseStatus, ScheduledDoseInstance } from '../types';
import {
  addDays,
  formatFullDate,
  formatTime12h,
  formatTimeFromIso,
  getWeekdayShort,
} from '../utils/dateUtils';
import {
  buildActivityFeedForRange,
  buildDailySchedule,
  computeDailyAdherence,
} from '../utils/medicineLogic';

interface ActivityLogViewProps {
  state: CarePulseState;
  todayKey: string;
  nowMinutes: number;
  onDoseAction: (
    medicationId: string,
    dateKey: string,
    scheduledTime: string,
    status: DoseStatus | null
  ) => void;
}

type StatusFilter = 'all' | 'taken' | 'missed' | 'skipped';

export const ActivityLogView: React.FC<ActivityLogViewProps> = ({
  state,
  todayKey,
  nowMinutes,
  onDoseAction,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(7);

  const rawFeed = useMemo(
    () =>
      buildActivityFeedForRange(
        state.medications,
        state.doseLogs,
        todayKey,
        nowMinutes,
        state.settings.missedGraceMinutes,
        rangeDays
      ),
    [
      state.medications,
      state.doseLogs,
      todayKey,
      nowMinutes,
      state.settings.missedGraceMinutes,
      rangeDays,
    ]
  );

  const counts = useMemo(() => {
    let taken = 0;
    let missed = 0;
    let skipped = 0;
    for (const item of rawFeed) {
      if (item.status === 'taken') taken++;
      else if (item.status === 'missed') missed++;
      else if (item.status === 'skipped') skipped++;
    }
    const total = rawFeed.length;
    const adherencePct = total > 0 ? Math.round((taken / total) * 100) : 100;
    return { total, taken, missed, skipped, adherencePct };
  }, [rawFeed]);

  const filteredFeed = useMemo(() => {
    if (statusFilter === 'all') return rawFeed;
    return rawFeed.filter((item) => item.status === statusFilter);
  }, [rawFeed, statusFilter]);

  const groupedByDate = useMemo(() => {
    const groups: { dateKey: string; items: ScheduledDoseInstance[] }[] = [];
    for (const item of filteredFeed) {
      const last = groups[groups.length - 1];
      if (last && last.dateKey === item.dateKey) {
        last.items.push(item);
      } else {
        groups.push({ dateKey: item.dateKey, items: [item] });
      }
    }
    return groups;
  }, [filteredFeed]);

  // Last 7 days mini adherence chart
  const sevenDayBars = useMemo(() => {
    const bars: { dateKey: string; label: string; taken: number; total: number; percent: number; missed: number }[] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const key = addDays(todayKey, -offset);
      const sched = buildDailySchedule(
        state.medications,
        state.doseLogs,
        key,
        todayKey,
        nowMinutes,
        state.settings.missedGraceMinutes
      );
      const adh = computeDailyAdherence(sched);
      bars.push({
        dateKey: key,
        label: getWeekdayShort(key),
        taken: adh.taken,
        total: adh.total,
        percent: adh.percent,
        missed: adh.missed,
      });
    }
    return bars;
  }, [state.medications, state.doseLogs, todayKey, nowMinutes, state.settings.missedGraceMinutes]);

  return (
    <div className="space-y-6">
      {/* Top Controls: Status Filter + Range Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 p-1 bg-[#E8EEEC] rounded-xl overflow-x-auto"
          role="tablist"
          aria-label="Filter activity by dose status"
        >
          {(
            [
              { id: 'all', label: `All (${counts.total})` },
              { id: 'taken', label: `Taken (${counts.taken})` },
              { id: 'missed', label: `Missed (${counts.missed})` },
              { id: 'skipped', label: `Skipped (${counts.skipped})` },
            ] as { id: StatusFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white text-[#11211D] shadow-xs'
                  : 'text-[#4A5D57] hover:text-[#11211D]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#E8EEEC] rounded-xl w-fit shrink-0">
          {([7, 14, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                rangeDays === days
                  ? 'bg-white text-[#11211D] shadow-xs'
                  : 'text-[#4A5D57] hover:text-[#11211D]'
              }`}
            >
              {days}d
            </button>
          ))}
        </div>
      </div>

      {/* Summary Metrics + 7-Day Adherence Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 grid grid-cols-3 gap-3">
          <div className="bg-white rounded-2xl border border-[#DCE5E2] p-4">
            <p className="text-xs text-[#526660]">Adherence</p>
            <p className="text-2xl font-bold font-mono text-[#0F766E] tabular-nums mt-1">
              {counts.adherencePct}%
            </p>
            <p className="text-[11px] text-[#647872] mt-0.5">Last {rangeDays} days</p>
          </div>
          <div className="bg-white rounded-2xl border border-[#DCE5E2] p-4">
            <p className="text-xs text-[#526660]">Taken</p>
            <p className="text-2xl font-bold font-mono text-[#15803D] tabular-nums mt-1">
              {counts.taken}
            </p>
            <p className="text-[11px] text-[#647872] mt-0.5">Logged doses</p>
          </div>
          <div className="bg-white rounded-2xl border border-[#DCE5E2] p-4">
            <p className="text-xs text-[#526660]">Missed</p>
            <p className="text-2xl font-bold font-mono text-[#B91C1C] tabular-nums mt-1">
              {counts.missed}
            </p>
            <p className="text-[11px] text-[#647872] mt-0.5">Needs attention</p>
          </div>
        </div>

        <section
          aria-label="7-day daily adherence breakdown"
          className="lg:col-span-7 bg-white rounded-2xl border border-[#DCE5E2] p-4"
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-[#11211D]">7-Day Completion Rate</h3>
            <span className="text-xs text-[#526660]">Taken vs scheduled per day</span>
          </div>
          <div className="grid grid-cols-7 gap-2 items-end h-24">
            {sevenDayBars.map((bar) => (
              <div key={bar.dateKey} className="flex flex-col items-center h-full justify-end gap-1.5">
                <span className="text-[11px] font-mono text-[#526660] tabular-nums">
                  {bar.taken}/{bar.total}
                </span>
                <div className="w-full max-w-[28px] h-12 bg-[#EDF2F0] rounded-lg overflow-hidden flex items-end">
                  <div
                    className={`w-full rounded-t-md transition-all duration-300 ${
                      bar.missed > 0 ? 'bg-[#D97706]' : 'bg-[#0F766E]'
                    }`}
                    style={{ height: `${Math.max(bar.percent > 0 ? 12 : 0, bar.percent)}%` }}
                  />
                </div>
                <span
                  className={`text-[11px] font-medium ${
                    bar.dateKey === todayKey ? 'text-[#0F766E] font-bold' : 'text-[#526660]'
                  }`}
                >
                  {bar.label}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Chronological Dose Activity Log */}
      {groupedByDate.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#DCE5E2] p-8 text-center">
          <History className="w-7 h-7 text-[#647872] mx-auto mb-2" />
          <p className="text-base font-semibold text-[#11211D]">No activity entries match this filter</p>
          <p className="text-sm text-[#526660] mt-1">
            {statusFilter === 'missed'
              ? 'Great work — no missed doses recorded in this window.'
              : 'Doses you mark as taken, skipped, or missed will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map((group) => (
            <section
              key={group.dateKey}
              aria-label={`Activity for ${formatFullDate(group.dateKey, todayKey)}`}
              className="bg-white rounded-2xl border border-[#DCE5E2] overflow-hidden"
            >
              <div className="px-5 py-3 bg-[#F7FAF9] border-b border-[#ECF1EF] flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#11211D]">
                  {formatFullDate(group.dateKey, todayKey)}
                </h3>
                <span className="text-xs text-[#526660] tabular-nums">
                  {group.items.length} event{group.items.length !== 1 ? 's' : ''}
                </span>
              </div>

              <ul className="divide-y divide-[#EEF3F1]">
                {group.items.map((inst) => {
                  const isTaken = inst.status === 'taken';
                  const isMissed = inst.status === 'missed';
                  const timeLabel = formatTime12h(inst.scheduledTime);

                  return (
                    <li
                      key={inst.key}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            isTaken
                              ? 'bg-[#EAF8EE] text-[#15803D]'
                              : isMissed
                              ? 'bg-[#FEF2F2] text-[#B91C1C]'
                              : 'bg-[#F1F5F4] text-[#526660]'
                          }`}
                          aria-hidden="true"
                        >
                          {isTaken ? (
                            <Check className="w-4 h-4" />
                          ) : isMissed ? (
                            <AlertTriangle className="w-4 h-4" />
                          ) : (
                            <SkipForward className="w-4 h-4" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-[#11211D]">
                              {inst.medication.name}
                            </span>
                            <span className="text-xs text-[#526660] tabular-nums">
                              {inst.medication.dosage}
                            </span>
                          </div>
                          <p className="text-xs text-[#526660] mt-0.5 tabular-nums">
                            <span
                              className={`font-semibold ${
                                isTaken
                                  ? 'text-[#15803D]'
                                  : isMissed
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#475569]'
                              }`}
                            >
                              {isTaken ? 'Taken' : isMissed ? 'Missed' : 'Skipped'}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>Scheduled {timeLabel}</span>
                            {isTaken && inst.log?.loggedAt && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>Logged {formatTimeFromIso(inst.log.loggedAt)}</span>
                              </>
                            )}
                            {inst.log?.note && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>{inst.log.note}</span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isMissed ? (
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
                            aria-label={`Mark ${inst.medication.name} on ${group.dateKey} as taken`}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#EAF6F4] text-[#0F5E58] text-xs font-semibold hover:bg-[#D7EFEA] transition-colors whitespace-nowrap"
                          >
                            Mark Taken
                          </button>
                        ) : (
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
                            aria-label={`Reset ${inst.medication.name} on ${group.dateKey}`}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE5E2] bg-white text-xs font-medium text-[#4A5D57] hover:bg-[#F3F6F5] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Undo</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
