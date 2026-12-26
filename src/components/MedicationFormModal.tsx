import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Medication, MedicationForm } from '../types';
import { BottomSheetModal } from './BottomSheetModal';

interface MedicationFormModalProps {
  open: boolean;
  onClose: () => void;
  initialMedication: Medication | null;
  onSave: (med: Omit<Medication, 'id' | 'createdAt'>, existingId?: string) => void;
}

const FORMS: { value: MedicationForm; label: string; defaultUnit: string }[] = [
  { value: 'tablet', label: 'Tablet', defaultUnit: 'tablet' },
  { value: 'capsule', label: 'Capsule', defaultUnit: 'capsule' },
  { value: 'injection', label: 'Injection', defaultUnit: 'dose' },
  { value: 'liquid', label: 'Liquid', defaultUnit: 'mL' },
  { value: 'drops', label: 'Drops', defaultUnit: 'drop' },
  { value: 'inhaler', label: 'Inhaler', defaultUnit: 'puff' },
];

export const MedicationFormModal: React.FC<MedicationFormModalProps> = ({
  open,
  onClose,
  initialMedication,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [form, setForm] = useState<MedicationForm>('tablet');
  const [doseQuantity, setDoseQuantity] = useState('1');
  const [unitLabel, setUnitLabel] = useState('tablet');
  const [times, setTimes] = useState<string[]>(['08:00']);
  const [instructions, setInstructions] = useState('');
  const [currentSupply, setCurrentSupply] = useState('30');
  const [refillPackSize, setRefillPackSize] = useState('30');
  const [refillAlertDays, setRefillAlertDays] = useState('7');
  const [manualRefillDate, setManualRefillDate] = useState('');
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (initialMedication) {
      setName(initialMedication.name);
      setDosage(initialMedication.dosage);
      setForm(initialMedication.form);
      setDoseQuantity(String(initialMedication.doseQuantity));
      setUnitLabel(initialMedication.unitLabel);
      setTimes(initialMedication.times.length > 0 ? [...initialMedication.times] : ['08:00']);
      setInstructions(initialMedication.instructions);
      setCurrentSupply(String(initialMedication.currentSupply));
      setRefillPackSize(String(initialMedication.refillPackSize));
      setRefillAlertDays(String(initialMedication.refillAlertDays));
      setManualRefillDate(initialMedication.manualRefillDate ?? '');
      setRemindersEnabled(initialMedication.remindersEnabled);
    } else {
      setName('');
      setDosage('');
      setForm('tablet');
      setDoseQuantity('1');
      setUnitLabel('tablet');
      setTimes(['08:00']);
      setInstructions('');
      setCurrentSupply('30');
      setRefillPackSize('30');
      setRefillAlertDays('7');
      setManualRefillDate('');
      setRemindersEnabled(true);
    }
  }, [open, initialMedication]);

  const handleFormTypeChange = (nextForm: MedicationForm) => {
    setForm(nextForm);
    const preset = FORMS.find((f) => f.value === nextForm);
    if (preset) setUnitLabel(preset.defaultUnit);
  };

  const handleAddTime = () => {
    setTimes((prev) => [...prev, prev.length === 1 ? '20:00' : '13:00']);
  };

  const handleUpdateTime = (index: number, value: string) => {
    setTimes((prev) => prev.map((t, idx) => (idx === index ? value : t)));
  };

  const handleRemoveTime = (index: number) => {
    if (times.length <= 1) return;
    setTimes((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    if (!name.trim()) nextErrors.name = 'Medication name is required.';
    if (!dosage.trim()) nextErrors.dosage = 'Dosage is required (e.g., 500 mg).';

    const parsedDoseQty = Number(doseQuantity);
    if (Number.isNaN(parsedDoseQty) || parsedDoseQty <= 0) {
      nextErrors.doseQuantity = 'Enter a dose quantity greater than 0.';
    }

    const parsedSupply = Number(currentSupply);
    if (currentSupply.trim() === '' || Number.isNaN(parsedSupply) || parsedSupply < 0) {
      nextErrors.currentSupply = 'Enter a valid current supply (0 or more).';
    }

    const parsedPack = Number(refillPackSize);
    if (Number.isNaN(parsedPack) || parsedPack <= 0) {
      nextErrors.refillPackSize = 'Refill pack size must be greater than 0.';
    }

    const parsedAlertDays = Number(refillAlertDays);
    if (Number.isNaN(parsedAlertDays) || parsedAlertDays < 1 || parsedAlertDays > 60) {
      nextErrors.refillAlertDays = 'Alert threshold must be between 1 and 60 days.';
    }

    const cleanTimes = Array.from(
      new Set(times.map((t) => t.trim()).filter((t) => /^\d{2}:\d{2}$/.test(t)))
    ).sort();
    if (cleanTimes.length === 0) {
      nextErrors.times = 'Add at least one valid schedule time.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSave(
      {
        name: name.trim(),
        dosage: dosage.trim(),
        form,
        doseQuantity: parsedDoseQty,
        unitLabel: unitLabel.trim() || 'unit',
        times: cleanTimes,
        instructions: instructions.trim(),
        currentSupply: parsedSupply,
        refillPackSize: parsedPack,
        refillAlertDays: parsedAlertDays,
        manualRefillDate: manualRefillDate.trim() || undefined,
        lastRefillDate: initialMedication?.lastRefillDate,
        remindersEnabled,
        active: initialMedication?.active ?? true,
      },
      initialMedication?.id
    );
    onClose();
  };

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title={initialMedication ? 'Edit Medication' : 'Add Medication'}
      subtitle="Set daily reminder times and refill countdown tracking."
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
            form="medication-form"
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D9488]"
          >
            {initialMedication ? 'Save Changes' : 'Save Medication'}
          </button>
        </div>
      }
    >
      <form id="medication-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="med-name" className="block text-xs font-semibold text-[#2A3D37] mb-1">
              Medication Name *
            </label>
            <input
              id="med-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Metoprolol"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD7D3] text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20"
            />
            {errors.name && <p className="mt-1 text-xs text-[#B91C1C]">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="med-dosage" className="block text-xs font-semibold text-[#2A3D37] mb-1">
              Dosage Strength *
            </label>
            <input
              id="med-dosage"
              type="text"
              value={dosage}
              onChange={(e) => setDosage(e.target.value)}
              placeholder="e.g., 25 mg"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD7D3] text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20"
            />
            {errors.dosage && <p className="mt-1 text-xs text-[#B91C1C]">{errors.dosage}</p>}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label htmlFor="med-form" className="block text-xs font-semibold text-[#2A3D37] mb-1">
              Form
            </label>
            <select
              id="med-form"
              value={form}
              onChange={(e) => handleFormTypeChange(e.target.value as MedicationForm)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] bg-white text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
            >
              {FORMS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="med-qty" className="block text-xs font-semibold text-[#2A3D37] mb-1">
              Qty / Dose
            </label>
            <input
              id="med-qty"
              type="number"
              min="0.25"
              step="0.25"
              value={doseQuantity}
              onChange={(e) => setDoseQuantity(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
            />
            {errors.doseQuantity && (
              <p className="mt-1 text-xs text-[#B91C1C]">{errors.doseQuantity}</p>
            )}
          </div>

          <div>
            <label htmlFor="med-unit" className="block text-xs font-semibold text-[#2A3D37] mb-1">
              Unit
            </label>
            <input
              id="med-unit"
              type="text"
              value={unitLabel}
              onChange={(e) => setUnitLabel(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
            />
          </div>
        </div>

        {/* Daily Reminder Times */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#2A3D37]">Daily Schedule Times *</label>
            <button
              type="button"
              onClick={handleAddTime}
              className="text-xs font-semibold text-[#0F766E] hover:text-[#0D9488] inline-flex items-center gap-1 py-1 px-2 rounded-lg hover:bg-[#EAF6F4]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Time</span>
            </button>
          </div>
          <div className="space-y-2">
            {times.map((t, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="time"
                  aria-label={`Schedule time ${idx + 1}`}
                  value={t}
                  onChange={(e) => handleUpdateTime(idx, e.target.value)}
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
                />
                {times.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveTime(idx)}
                    aria-label={`Remove schedule time ${idx + 1}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#DCE5E2] text-[#526660] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {errors.times && <p className="mt-1 text-xs text-[#B91C1C]">{errors.times}</p>}
        </div>

        {/* Refill Tracking Section */}
        <div className="pt-3 border-t border-[#EEF3F1]">
          <h3 className="text-xs font-bold text-[#11211D] mb-3">Supply &amp; Refill Tracking</h3>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="med-supply"
                className="block text-xs font-semibold text-[#2A3D37] mb-1"
              >
                Current Supply
              </label>
              <input
                id="med-supply"
                type="number"
                min="0"
                step="1"
                value={currentSupply}
                onChange={(e) => setCurrentSupply(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
              />
              {errors.currentSupply && (
                <p className="mt-1 text-xs text-[#B91C1C]">{errors.currentSupply}</p>
              )}
            </div>

            <div>
              <label htmlFor="med-pack" className="block text-xs font-semibold text-[#2A3D37] mb-1">
                Refill Pack
              </label>
              <input
                id="med-pack"
                type="number"
                min="1"
                step="1"
                value={refillPackSize}
                onChange={(e) => setRefillPackSize(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
              />
              {errors.refillPackSize && (
                <p className="mt-1 text-xs text-[#B91C1C]">{errors.refillPackSize}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="med-alert-days"
                className="block text-xs font-semibold text-[#2A3D37] mb-1"
              >
                Alert (Days)
              </label>
              <input
                id="med-alert-days"
                type="number"
                min="1"
                max="60"
                value={refillAlertDays}
                onChange={(e) => setRefillAlertDays(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
              />
              {errors.refillAlertDays && (
                <p className="mt-1 text-xs text-[#B91C1C]">{errors.refillAlertDays}</p>
              )}
            </div>
          </div>

          <div className="mt-3">
            <label
              htmlFor="med-manual-refill"
              className="block text-xs font-semibold text-[#2A3D37] mb-1"
            >
              Custom Refill Date (Optional — otherwise auto-calculated from supply)
            </label>
            <input
              id="med-manual-refill"
              type="date"
              value={manualRefillDate}
              onChange={(e) => setManualRefillDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="med-instructions"
            className="block text-xs font-semibold text-[#2A3D37] mb-1"
          >
            Instructions / Notes
          </label>
          <input
            id="med-instructions"
            type="text"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="e.g., Take with food"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD7D3] text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
          />
        </div>

        <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F4F7F6] cursor-pointer">
          <div>
            <span className="block text-sm font-semibold text-[#11211D]">Daily Reminders</span>
            <span className="block text-xs text-[#526660]">
              Alert me when each scheduled dose is due
            </span>
          </div>
          <input
            type="checkbox"
            checked={remindersEnabled}
            onChange={(e) => setRemindersEnabled(e.target.checked)}
            className="w-5 h-5 accent-[#0F766E] rounded"
          />
        </label>
      </form>
    </BottomSheetModal>
  );
};
