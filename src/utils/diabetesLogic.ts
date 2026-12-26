import type { DiabetesEntry, GlucoseUnit, InsulinType, MealContext } from '../types';
import { addDays } from './dateUtils';

const MGDL_PER_MMOL = 18.0182;

export function mgdlToMmol(mgdl: number): number {
  return Number((mgdl / MGDL_PER_MMOL).toFixed(1));
}

export function mmolToMgdl(mmol: number): number {
  return Math.round(mmol * MGDL_PER_MMOL);
}

export function formatGlucoseValue(mgdl: number, unit: GlucoseUnit): string {
  if (unit === 'mmol/L') {
    return mgdlToMmol(mgdl).toFixed(1);
  }
  return String(Math.round(mgdl));
}

export type GlucoseCategory = 'low' | 'in_range' | 'high' | 'very_high';

export function classifyGlucose(
  mgdl: number,
  targetLowMgdl = 70,
  targetHighMgdl = 180
): { category: GlucoseCategory; label: string } {
  if (mgdl < targetLowMgdl) {
    return { category: 'low', label: 'Low' };
  }
  if (mgdl <= targetHighMgdl) {
    return { category: 'in_range', label: 'In Range' };
  }
  if (mgdl <= 250) {
    return { category: 'high', label: 'High' };
  }
  return { category: 'very_high', label: 'Very High' };
}

export const MEAL_CONTEXT_LABELS: Record<MealContext, string> = {
  fasting: 'Fasting',
  pre_meal: 'Before Meal',
  post_meal: 'After Meal',
  bedtime: 'Bedtime',
  other: 'General',
};

export const INSULIN_TYPE_LABELS: Record<InsulinType, string> = {
  none: 'No Insulin',
  rapid: 'Rapid (Bolus)',
  basal: 'Long-Acting (Basal)',
  premix: 'Premixed',
};

export interface DiabetesSummary {
  averageMgdl: number | null;
  timeInRangePercent: number | null;
  lowCount: number;
  inRangeCount: number;
  highCount: number;
  readingCount: number;
  todayTotalInsulin: number;
  todayRapidInsulin: number;
  todayBasalInsulin: number;
  latestReading: DiabetesEntry | null;
}

export function computeDiabetesSummary(
  entries: DiabetesEntry[],
  targetLowMgdl: number,
  targetHighMgdl: number,
  todayKey: string,
  windowDays = 7
): DiabetesSummary {
  const cutoffDateKey = addDays(todayKey, -(windowDays - 1));
  const sorted = [...entries].sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const windowReadings = sorted.filter(
    (e) => e.dateKey >= cutoffDateKey && e.glucoseMgdl !== null && e.glucoseMgdl > 0
  );

  let sum = 0;
  let lowCount = 0;
  let inRangeCount = 0;
  let highCount = 0;

  for (const entry of windowReadings) {
    const val = entry.glucoseMgdl as number;
    sum += val;
    const { category } = classifyGlucose(val, targetLowMgdl, targetHighMgdl);
    if (category === 'low') lowCount++;
    else if (category === 'in_range') inRangeCount++;
    else highCount++;
  }

  const readingCount = windowReadings.length;
  const averageMgdl = readingCount > 0 ? Math.round(sum / readingCount) : null;
  const timeInRangePercent =
    readingCount > 0 ? Math.round((inRangeCount / readingCount) * 100) : null;

  let todayTotalInsulin = 0;
  let todayRapidInsulin = 0;
  let todayBasalInsulin = 0;

  for (const entry of entries) {
    if (entry.dateKey === todayKey && entry.insulinUnits && entry.insulinUnits > 0) {
      todayTotalInsulin += entry.insulinUnits;
      if (entry.insulinType === 'rapid') todayRapidInsulin += entry.insulinUnits;
      else if (entry.insulinType === 'basal') todayBasalInsulin += entry.insulinUnits;
    }
  }

  const latestReading = sorted.find((e) => e.glucoseMgdl !== null) ?? null;

  return {
    averageMgdl,
    timeInRangePercent,
    lowCount,
    inRangeCount,
    highCount,
    readingCount,
    todayTotalInsulin: Number(todayTotalInsulin.toFixed(1)),
    todayRapidInsulin: Number(todayRapidInsulin.toFixed(1)),
    todayBasalInsulin: Number(todayBasalInsulin.toFixed(1)),
    latestReading,
  };
}
