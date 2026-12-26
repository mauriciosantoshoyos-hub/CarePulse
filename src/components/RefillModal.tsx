import React, { useEffect, useState } from 'react';
import type { Medication } from '../types';
import { BottomSheetModal } from './BottomSheetModal';

interface RefillModalProps {
  medication: Medication | null;
  todayKey: string;
  onClose: () => void;
  onConfirmRefill: (medicationId: string, quantityAdded: number, refillDate: string, note: string) => void;
}

export const RefillModal: React.FC<RefillModalProps> = ({
  medication,
  todayKey,
  onClose,
  onConfirmRefill,
}) => {
  const [quantity, setQuantity] = useState('30');
  const [refillDate, setRefillDate] = useState(todayKey);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!medication) return;
    setQuantity(String(medication.refillPackSize || 30));
    setRefillDate(todayKey);
    setNote('');
    setError('');
  }, [medication, todayKey]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!medication) return;
    const qty = Number(quantity);
    if (Number.isNaN(qty) || qty <= 0) {
      setError('Enter a refill quantity greater than 0.');
      return;
    }
    onConfirmRefill(medication.id, qty, refillDate || todayKey, note);
    onClose();
  };

  return (
    <BottomSheetModal
      open={!!medication}
      onClose={onClose}
      title={medication ? `Log Refill — ${medication.name}` : 'Log Refill'}
      subtitle={
        medication
          ? `Current supply: ${medication.currentSupply} ${medication.unitLabel}s`
          : undefined
      }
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
            form="refill-form"
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D9488]"
          >
            Confirm Refill
          </button>
        </div>
      }
    >
      <form id="refill-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="refill-qty" className="block text-xs font-semibold text-[#2A3D37] mb-1">
            Quantity Added ({medication?.unitLabel ?? 'unit'}s) *
          </label>
          <input
            id="refill-qty"
            type="number"
            min="1"
            step="1"
            value={quantity}
            onChange={(e) => {
              setQuantity(e.target.value);
              setError('');
            }}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
          />
          {error && <p className="mt-1 text-xs text-[#B91C1C]">{error}</p>}
        </div>

        <div>
          <label htmlFor="refill-date" className="block text-xs font-semibold text-[#2A3D37] mb-1">
            Refill Date
          </label>
          <input
            id="refill-date"
            type="date"
            value={refillDate}
            onChange={(e) => setRefillDate(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
          />
        </div>

        <div>
          <label htmlFor="refill-note" className="block text-xs font-semibold text-[#2A3D37] mb-1">
            Pharmacy / Note (Optional)
          </label>
          <input
            id="refill-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., 30-day pharmacy pickup"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD7D3] text-sm text-[#11211D] focus:outline-none focus:border-[#0F766E]"
          />
        </div>
      </form>
    </BottomSheetModal>
  );
};
