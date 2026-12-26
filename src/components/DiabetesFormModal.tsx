import React, { useEffect, useState } from 'react';
import type { DiabetesEntry, GlucoseUnit, InsulinType, MealContext } from '../types';
import { formatGlucoseValue, INSULIN_TYPE_LABELS, MEAL_CONTEXT_LABELS, mmolToMgdl } from '../utils/diabetesLogic';
import { BottomSheetModal } from './BottomSheetModal';

interface DiabetesFormModalProps {
  open: boolean;
  onClose: () => void;
  unit: GlucoseUnit;
  todayKey: string;
  initialEntry: DiabetesEntry | null;
  onSave: (entry: Omit<DiabetesEntry, 'id'>, existingId?: string) => void;
}

function getCurrentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export const DiabetesFormModal: React.FC<DiabetesFormModalProps> = ({
  open,
  onClose,
  unit,
  todayKey,
  initialEntry,
  onSave,
}) => {
  const [dateKey, setDateKey] = useState(todayKey);
  const [timeStr, setTimeStr] = useState(getCurrentTimeHHMM());
  const [glucoseInput, setGlucoseInput] = useState('');
  const [mealContext, setMealContext] = useState<MealContext>('pre_meal');
  const [insulinType, setInsulinType] = useState<InsulinType>('rapid');
  const [insulinUnits, setInsulinUnits] = useState('');
  const [insulinName, setInsulinName] = useState('');
  const [carbsGrams, setCarbsGrams] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (initialEntry) {
      setDateKey(initialEntry.dateKey);
      setTimeStr(initialEntry.timeStr);
      setGlucoseInput(
        initialEntry.glucoseMgdl !== null ? formatGlucoseValue(initialEntry.glucoseMgdl, unit) : ''
      );
      setMealContext(initialEntry.mealContext);
      setInsulinType(initialEntry.insulinType);
      setInsulinUnits(initialEntry.insulinUnits !== null ? String(initialEntry.insulinUnits) : '');
      setInsulinName(initialEntry.insulinName ?? '');
      setCarbsGrams(initialEntry.carbsGrams ? String(initialEntry.carbsGrams) : '');
      setNote(initialEntry.note ?? '');
    } else {
      setDateKey(todayKey);
      setTimeStr(getCurrentTimeHHMM());
      setGlucoseInput('');
      setMealContext('pre_meal');
      setInsulinType('rapid');
      setInsulinUnits('');
      setInsulinName('');
      setCarbsGrams('');
      setNote('');
    }
  }, [open, initialEntry, todayKey, unit]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    let parsedGlucoseMgdl: number | null = null;
    if (glucoseInput.trim() !== '') {
      const val = Number(glucoseInput);
      if (Number.isNaN(val) || val <= 0) {
        nextErrors.glucose = 'Enter a valid blood sugar reading.';
      } else {
        const mgdl = unit === 'mmol/L' ? mmolToMgdl(val) : Math.round(val);
        if (mgdl < 20 || mgdl > 650) {
          nextErrors.glucose =
            unit === 'mmol/L'
              ? 'Reading should be between 1.1 and 36.0 mmol/L.'
              : 'Reading should be between 20 and 650 mg/dL.';
        } else {
          parsedGlucoseMgdl = mgdl;
        }
      }
    }

    let parsedInsulin: number | null = null;
    if (insulinType !== 'none' && insulinUnits.trim() !== '') {
      const u = Number(insulinUnits);
      if (Number.isNaN(u) || u <= 0 || u > 200) {
        nextErrors.insulin = 'Enter an insulin dose between 0.5 and 200 units.';
      } else {
        parsedInsulin = Number(u.toFixed(1));
      }
    }

    if (parsedGlucoseMgdl === null && parsedInsulin === null) {
      nextErrors.general = 'Enter a blood sugar reading, an insulin dose, or both.';
    }

    let parsedCarbs: number | null = null;
    if (carbsGrams.trim() !== '') {
      const c = Number(carbsGrams);
      if (Number.isNaN(c) || c < 0 || c > 500) {
        nextErrors.carbs = 'Carbs should be between 0 and 500 grams.';
      } else {
        parsedCarbs = Math.round(c);
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const finalTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : getCurrentTimeHHMM();
    const finalDate = /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : todayKey;

    onSave(
      {
        timestamp: `${finalDate}T${finalTime}:00`,
        dateKey: finalDate,
        timeStr: finalTime,
        glucoseMgdl: parsedGlucoseMgdl,
        mealContext,
        insulinUnits: parsedInsulin,
        insulinType: parsedInsulin ? (insulinType === 'none' ? 'rapid' : insulinType) : 'none',
        insulinName: parsedInsulin && insulinName.trim() ? insulinName.trim() : undefined,
        carbsGrams: parsedCarbs,
        note: note.trim() || undefined,
      },
      initialEntry?.id
    );
    onClose();
  };

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title={initialEntry ? 'Edit Diabetes Entry' : 'Log Blood Sugar & Insulin'}
      subtitle="Track glucose readings, meal timing, and insulin units locally."
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD7D3] bg-white text-sm font-medium text-[#2A3D37] hover:bg-[#F1F5F4]"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="diabetes-form"
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D9488]"
          >
            {initialEntry ? 'Save Changes' : 'Save Entry'}
          </button>
        </div>
      }
    >
      <form id="diabetes-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.general && (
          <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#B91C1C]">
            {errors.general}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="diab-date" className="block text-xs font-semibold text-[#2A3D37] mb-1">
              Date
            </label>
            <input
              id="diab-date"
              type="date"
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
            />
          </div>
          <div>
            <label htmlFor="diab-time" className="block text-xs font-semibold text-[#2A3D37] mb-1">
              Time
            </label>
            <input
              id="diab-time"
              type="time"
              value={timeStr}
              onChange={(e) => setTimeStr(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
            />
          </div>
        </div>

        {/* Blood Sugar Input */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="diab-glucose"
              className="block text-xs font-semibold text-[#2A3D37] mb-1"
            >
              Blood Sugar ({unit})
            </label>
            <input
              id="diab-glucose"
              type="number"
              step={unit === 'mmol/L' ? '0.1' : '1'}
              value={glucoseInput}
              onChange={(e) => setGlucoseInput(e.target.value)}
              placeholder={unit === 'mmol/L' ? 'e.g., 6.8' : 'e.g., 124'}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
            />
            {errors.glucose && <p className="mt-1 text-xs text-[#B91C1C]">{errors.glucose}</p>}
          </div>

          <div>
            <label htmlFor="diab-meal" className="block text-xs font-semibold text-[#2A3D37] mb-1">
              Meal Timing
            </label>
            <select
              id="diab-meal"
              value={mealContext}
              onChange={(e) => setMealContext(e.target.value as MealContext)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] bg-white text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
            >
              {(Object.keys(MEAL_CONTEXT_LABELS) as MealContext[]).map((ctx) => (
                <option key={ctx} value={ctx}>
                  {MEAL_CONTEXT_LABELS[ctx]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Insulin Dose Section */}
        <div className="pt-3 border-t border-[#EEF3F1]">
          <h3 className="text-xs font-bold text-[#11211D] mb-3">Insulin Dose</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="diab-insulin-type"
                className="block text-xs font-semibold text-[#2A3D37] mb-1"
              >
                Insulin Type
              </label>
              <select
                id="diab-insulin-type"
                value={insulinType}
                onChange={(e) => setInsulinType(e.target.value as InsulinType)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] bg-white text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
              >
                {(Object.keys(INSULIN_TYPE_LABELS) as InsulinType[]).map((t) => (
                  <option key={t} value={t}>
                    {INSULIN_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="diab-insulin-units"
                className="block text-xs font-semibold text-[#2A3D37] mb-1"
              >
                Dose (Units)
              </label>
              <input
                id="diab-insulin-units"
                type="number"
                min="0"
                step="0.5"
                disabled={insulinType === 'none'}
                value={insulinType === 'none' ? '' : insulinUnits}
                onChange={(e) => setInsulinUnits(e.target.value)}
                placeholder="e.g., 4"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] disabled:bg-[#F4F7F6] disabled:text-[#8A9D97] focus:outline-none focus:border-[#0F766E]"
              />
              {errors.insulin && <p className="mt-1 text-xs text-[#B91C1C]">{errors.insulin}</p>}
            </div>

            <div>
              <label
                htmlFor="diab-insulin-name"
                className="block text-xs font-semibold text-[#2A3D37] mb-1"
              >
                Brand (Optional)
              </label>
              <input
                id="diab-insulin-name"
                type="text"
                disabled={insulinType === 'none'}
                value={insulinType === 'none' ? '' : insulinName}
                onChange={(e) => setInsulinName(e.target.value)}
                placeholder="e.g., Humalog"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] text-sm text-[#11211D] disabled:bg-[#F4F7F6] focus:outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>
        </div>

        {/* Optional Carbs & Note */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="diab-carbs" className="block text-xs font-semibold text-[#2A3D37] mb-1">
              Carbs (g, optional)
            </label>
            <input
              id="diab-carbs"
              type="number"
              min="0"
              value={carbsGrams}
              onChange={(e) => setCarbsGrams(e.target.value)}
              placeholder="e.g., 45"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
            />
            {errors.carbs && <p className="mt-1 text-xs text-[#B91C1C]">{errors.carbs}</p>}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="diab-note" className="block text-xs font-semibold text-[#2A3D37] mb-1">
              Notes (Optional)
            </label>
            <input
              id="diab-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Meal, walk, or symptoms"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD7D3] text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
            />
          </div>
        </div>
      </form>
    </BottomSheetModal>
  );
};
