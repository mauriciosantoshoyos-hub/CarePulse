import React, { useMemo, useState } from 'react';
import {
  Activity,
  Droplets,
  Edit3,
  Plus,
  Syringe,
  Trash2,
} from 'lucide-react';
import type { CarePulseState, DiabetesEntry, GlucoseUnit } from '../types';
import {
  addDays,
  formatFullDate,
  formatShortDate,
  formatTime12h,
} from '../utils/dateUtils';
import {
  classifyGlucose,
  computeDiabetesSummary,
  formatGlucoseValue,
  INSULIN_TYPE_LABELS,
  MEAL_CONTEXT_LABELS,
} from '../utils/diabetesLogic';

interface DiabetesLogViewProps {
  state: CarePulseState;
  todayKey: string;
  onChangeUnit: (unit: GlucoseUnit) => void;
  onAddEntry: () => void;
  onEditEntry: (entry: DiabetesEntry) => void;
  onDeleteEntry: (entryId: string) => void;
}

export const DiabetesLogView: React.FC<DiabetesLogViewProps> = ({
  state,
  todayKey,
  onChangeUnit,
  onAddEntry,
  onEditEntry,
  onDeleteEntry,
}) => {
  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(7);
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const unit = state.settings.glucoseUnit;
  const targetLow = state.settings.targetLowMgdl;
  const targetHigh = state.settings.targetHighMgdl;

  const summary = useMemo(
    () => computeDiabetesSummary(state.diabetesLogs, targetLow, targetHigh, todayKey, windowDays),
    [state.diabetesLogs, targetLow, targetHigh, todayKey, windowDays]
  );

  const cutoffKey = useMemo(() => addDays(todayKey, -(windowDays - 1)), [todayKey, windowDays]);

  const filteredEntries = useMemo(() => {
    return [...state.diabetesLogs]
      .filter((e) => e.dateKey >= cutoffKey)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [state.diabetesLogs, cutoffKey]);

  const chartPoints = useMemo(() => {
    return [...filteredEntries]
      .filter((e) => e.glucoseMgdl !== null && e.glucoseMgdl > 0)
      .reverse();
  }, [filteredEntries]);

  const groupedEntries = useMemo(() => {
    const groups: { dateKey: string; items: DiabetesEntry[] }[] = [];
    for (const entry of filteredEntries) {
      const last = groups[groups.length - 1];
      if (last && last.dateKey === entry.dateKey) {
        last.items.push(entry);
      } else {
        groups.push({ dateKey: entry.dateKey, items: [entry] });
      }
    }
    return groups;
  }, [filteredEntries]);

  // SVG Chart math (wider aspect ratio keeps text crisp on desktop)
  const svgW = 840;
  const svgH = 220;
  const padL = 48;
  const padR = 24;
  const padT = 18;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const minVal = 40;
  const maxVal = useMemo(() => {
    const highest = chartPoints.reduce((acc, p) => Math.max(acc, p.glucoseMgdl ?? 0), 220);
    return Math.max(240, Math.ceil((highest + 20) / 20) * 20);
  }, [chartPoints]);

  const yForMgdl = (val: number) => {
    const ratio = (val - minVal) / (maxVal - minVal);
    return padT + plotH - Math.max(0, Math.min(1, ratio)) * plotH;
  };

  const xForIndex = (idx: number, total: number) => {
    if (total <= 1) return padL + plotW / 2;
    return padL + (idx / (total - 1)) * plotW;
  };

  const activePoint =
    chartPoints.find((p) => p.id === selectedPointId) ??
    (chartPoints.length > 0 ? chartPoints[chartPoints.length - 1] : null);

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Unit Switcher, Window Selector, Primary CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div
            className="flex items-center gap-1 p-1 bg-[#E8EEEC] rounded-xl"
            role="group"
            aria-label="Blood glucose display unit"
          >
            {(['mg/dL', 'mmol/L'] as GlucoseUnit[]).map((u) => (
              <button
                key={u}
                type="button"
                aria-pressed={unit === u}
                onClick={() => onChangeUnit(u)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  unit === u
                    ? 'bg-white text-[#11211D] shadow-xs'
                    : 'text-[#4A5D57] hover:text-[#11211D]'
                }`}
              >
                {u}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#E8EEEC] rounded-xl">
            {([7, 14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  windowDays === days
                    ? 'bg-white text-[#11211D] shadow-xs'
                    : 'text-[#4A5D57] hover:text-[#11211D]'
                }`}
              >
                {days}d
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onAddEntry}
          className="sm:hidden inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D9488] transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Log Reading</span>
        </button>
      </div>

      {/* 4-Column Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-[#DCE5E2] p-4">
          <p className="text-xs text-[#526660]">{windowDays}-Day Avg Glucose</p>
          <p
            className="text-2xl font-bold font-mono text-[#11211D] tabular-nums mt-1"
            data-testid="diabetes-avg-glucose"
          >
            {summary.averageMgdl !== null ? formatGlucoseValue(summary.averageMgdl, unit) : '—'}
            <span className="text-xs font-sans font-normal text-[#526660] ml-1">{unit}</span>
          </p>
          <p className="text-[11px] text-[#647872] mt-0.5 tabular-nums">
            Target {formatGlucoseValue(targetLow, unit)}–{formatGlucoseValue(targetHigh, unit)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#DCE5E2] p-4">
          <p className="text-xs text-[#526660]">Time in Range</p>
          <p className="text-2xl font-bold font-mono text-[#15803D] tabular-nums mt-1">
            {summary.timeInRangePercent !== null ? `${summary.timeInRangePercent}%` : '—'}
          </p>
          <p className="text-[11px] text-[#647872] mt-0.5 tabular-nums">
            {summary.lowCount} low · {summary.highCount} high
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#DCE5E2] p-4">
          <p className="text-xs text-[#526660]">Insulin Today</p>
          <p
            className="text-2xl font-bold font-mono text-[#0F766E] tabular-nums mt-1"
            data-testid="diabetes-today-insulin"
          >
            {summary.todayTotalInsulin}
            <span className="text-xs font-sans font-normal text-[#526660] ml-1">units</span>
          </p>
          <p className="text-[11px] text-[#647872] mt-0.5 tabular-nums">
            Rapid {summary.todayRapidInsulin}u · Basal {summary.todayBasalInsulin}u
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#DCE5E2] p-4">
          <p className="text-xs text-[#526660]">Readings ({windowDays}d)</p>
          <p className="text-2xl font-bold font-mono text-[#11211D] tabular-nums mt-1">
            {summary.readingCount}
          </p>
          <p className="text-[11px] text-[#647872] mt-0.5">
            {filteredEntries.filter((e) => e.insulinUnits && e.insulinUnits > 0).length} insulin
            doses
          </p>
        </div>
      </div>

      {/* Glucose Trend SVG Chart */}
      <section
        aria-label="Blood sugar trend chart"
        className="bg-white rounded-2xl border border-[#DCE5E2] p-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0F766E]" />
              <h3 className="text-sm font-bold text-[#11211D]">Blood Sugar Trend</h3>
            </div>
            <span className="text-xs text-[#526660] tabular-nums">
              Shaded band: {formatGlucoseValue(targetLow, unit)}–{formatGlucoseValue(targetHigh, unit)} {unit} target
            </span>
          </div>
          {activePoint && activePoint.glucoseMgdl !== null && (
            <div className="text-xs text-[#4A5D57] tabular-nums">
              <strong className="font-mono text-[#11211D]">
                {formatGlucoseValue(activePoint.glucoseMgdl, unit)} {unit}
              </strong>
              {' · '}
              {MEAL_CONTEXT_LABELS[activePoint.mealContext]}
              {' · '}
              {formatShortDate(activePoint.dateKey)} {formatTime12h(activePoint.timeStr)}
              {activePoint.insulinUnits
                ? ` · ${activePoint.insulinUnits}u ${INSULIN_TYPE_LABELS[activePoint.insulinType]}`
                : ''}
            </div>
          )}
        </div>

        {chartPoints.length === 0 ? (
          <div className="h-44 flex items-center justify-center text-sm text-[#526660]">
            Log blood sugar readings to view your trend chart.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-auto min-w-[460px]"
              role="img"
              aria-label={`Line chart of ${chartPoints.length} blood sugar readings over the last ${windowDays} days`}
            >
              {/* Target range shaded band */}
              <rect
                x={padL}
                y={yForMgdl(targetHigh)}
                width={plotW}
                height={Math.max(4, yForMgdl(targetLow) - yForMgdl(targetHigh))}
                fill="#EAF8EE"
              />

              {/* Horizontal guide lines */}
              {[targetLow, 120, targetHigh, maxVal].map((tick) => {
                const y = yForMgdl(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke={tick === targetLow || tick === targetHigh ? '#86EFAC' : '#E8EEEC'}
                      strokeDasharray={tick === targetLow || tick === targetHigh ? '4 4' : undefined}
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-[#526660] text-[10px] font-mono"
                    >
                      {formatGlucoseValue(tick, unit)}
                    </text>
                  </g>
                );
              })}

              {/* Connecting trend line */}
              {chartPoints.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#0F766E"
                  strokeWidth="2.25"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={chartPoints
                    .map((p, i) => `${xForIndex(i, chartPoints.length)},${yForMgdl(p.glucoseMgdl!)}`)
                    .join(' ')}
                />
              )}

              {/* Interactive data points */}
              {chartPoints.map((point, idx) => {
                const cx = xForIndex(idx, chartPoints.length);
                const cy = yForMgdl(point.glucoseMgdl!);
                const { category } = classifyGlucose(point.glucoseMgdl!, targetLow, targetHigh);
                const isSelected = activePoint?.id === point.id;
                const fillColor =
                  category === 'low'
                    ? '#DC2626'
                    : category === 'in_range'
                    ? '#0F766E'
                    : '#D97706';

                return (
                  <g key={point.id}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 6.5 : 4.5}
                      fill={fillColor}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      className="cursor-pointer"
                      onClick={() => setSelectedPointId(point.id)}
                    />
                    {(idx === 0 ||
                      idx === chartPoints.length - 1 ||
                      idx === Math.floor(chartPoints.length / 2)) && (
                      <text
                        x={cx}
                        y={svgH - 8}
                        textAnchor="middle"
                        className="fill-[#526660] text-[10px] font-mono"
                      >
                        {formatShortDate(point.dateKey)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </section>

      {/* Blood Sugar & Insulin Log Entries */}
      {groupedEntries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#DCE5E2] p-8 text-center">
          <Droplets className="w-7 h-7 text-[#647872] mx-auto mb-2" />
          <p className="text-base font-semibold text-[#11211D]">No diabetes entries in this window</p>
          <p className="text-sm text-[#526660] mt-1">
            Record your blood sugar level and rapid or long-acting insulin doses here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedEntries.map((group) => (
            <section
              key={group.dateKey}
              aria-label={`Diabetes log for ${formatFullDate(group.dateKey, todayKey)}`}
              className="bg-white rounded-2xl border border-[#DCE5E2] overflow-hidden"
            >
              <div className="px-5 py-3 bg-[#F7FAF9] border-b border-[#ECF1EF] flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#11211D]">
                  {formatFullDate(group.dateKey, todayKey)}
                </h3>
                <span className="text-xs text-[#526660] tabular-nums">
                  {group.items.length} entr{group.items.length !== 1 ? 'ies' : 'y'}
                </span>
              </div>

              <ul className="divide-y divide-[#EEF3F1]">
                {group.items.map((entry) => {
                  const glucoseStatus =
                    entry.glucoseMgdl !== null
                      ? classifyGlucose(entry.glucoseMgdl, targetLow, targetHigh)
                      : null;

                  return (
                    <li
                      key={entry.id}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            glucoseStatus?.category === 'low'
                              ? 'bg-[#FEF2F2] text-[#B91C1C]'
                              : glucoseStatus?.category === 'high' ||
                                glucoseStatus?.category === 'very_high'
                              ? 'bg-[#FEF3C7] text-[#B45309]'
                              : 'bg-[#EAF5F3] text-[#0F766E]'
                          }`}
                          aria-hidden="true"
                        >
                          {entry.glucoseMgdl !== null ? (
                            <Droplets className="w-5 h-5" />
                          ) : (
                            <Syringe className="w-5 h-5" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-baseline flex-wrap gap-x-2.5 gap-y-0.5">
                            {entry.glucoseMgdl !== null && (
                              <span className="text-base font-bold font-mono text-[#11211D] tabular-nums">
                                {formatGlucoseValue(entry.glucoseMgdl, unit)}{' '}
                                <span className="text-xs font-sans font-normal text-[#526660]">
                                  {unit}
                                </span>
                              </span>
                            )}
                            {glucoseStatus && (
                              <span
                                className={`text-xs font-semibold ${
                                  glucoseStatus.category === 'in_range'
                                    ? 'text-[#15803D]'
                                    : glucoseStatus.category === 'low'
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#B45309]'
                                }`}
                              >
                                {glucoseStatus.label}
                              </span>
                            )}
                            {entry.insulinUnits !== null && entry.insulinUnits > 0 && (
                              <span className="text-sm font-semibold text-[#0F5E58] tabular-nums">
                                {entry.glucoseMgdl !== null ? '· ' : ''}
                                {entry.insulinUnits} u {INSULIN_TYPE_LABELS[entry.insulinType]}
                                {entry.insulinName ? ` (${entry.insulinName})` : ''}
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-[#526660] mt-1 tabular-nums">
                            <span className="font-mono text-[#2A3D37]">
                              {formatTime12h(entry.timeStr)}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>{MEAL_CONTEXT_LABELS[entry.mealContext]}</span>
                            {entry.carbsGrams ? (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>{entry.carbsGrams}g carbs</span>
                              </>
                            ) : null}
                            {entry.note && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>{entry.note}</span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {confirmDeleteId === entry.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#CBD7D3] text-xs font-medium text-[#4A5D57]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteEntry(entry.id);
                                setConfirmDeleteId(null);
                              }}
                              aria-label={`Confirm delete diabetes entry at ${formatTime12h(entry.timeStr)}`}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold"
                            >
                              Delete
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditEntry(entry)}
                              aria-label={`Edit diabetes entry at ${formatTime12h(entry.timeStr)}`}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4A5D57] hover:bg-[#F1F5F4] hover:text-[#11211D]"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              aria-label={`Delete diabetes entry at ${formatTime12h(entry.timeStr)}`}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#526660] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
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
