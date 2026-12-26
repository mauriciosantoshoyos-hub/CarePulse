import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Calendar,
  Edit3,
  Package,
  Pill,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { CarePulseState, Medication } from '../types';
import { formatShortDate, formatTime12h } from '../utils/dateUtils';
import { calculateRefillInfo } from '../utils/medicineLogic';

interface MedicationsViewProps {
  state: CarePulseState;
  todayKey: string;
  onAddMedication: () => void;
  onEditMedication: (med: Medication) => void;
  onDeleteMedication: (medId: string) => void;
  onToggleReminder: (medId: string) => void;
  onOpenRefill: (med: Medication) => void;
}

export const MedicationsView: React.FC<MedicationsViewProps> = ({
  state,
  todayKey,
  onAddMedication,
  onEditMedication,
  onDeleteMedication,
  onToggleReminder,
  onOpenRefill,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'refill_soon'>('all');

  const medItems = useMemo(() => {
    return state.medications
      .map((med) => ({ med, refill: calculateRefillInfo(med, todayKey) }))
      .sort((a, b) => a.refill.daysRemaining - b.refill.daysRemaining);
  }, [state.medications, todayKey]);

  const refillSoonCount = useMemo(
    () => medItems.filter((item) => item.refill.urgency !== 'ok').length,
    [medItems]
  );

  const visibleItems = useMemo(() => {
    if (filterMode === 'refill_soon') {
      return medItems.filter((item) => item.refill.urgency !== 'ok');
    }
    return medItems;
  }, [medItems, filterMode]);

  const remindersCount = useMemo(
    () => state.medications.filter((m) => m.active && m.remindersEnabled).length,
    [state.medications]
  );

  return (
    <div className="space-y-6">
      {/* Top KPI summary bar & filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#E8EEEC] rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              filterMode === 'all'
                ? 'bg-white text-[#11211D] shadow-xs'
                : 'text-[#4A5D57] hover:text-[#11211D]'
            }`}
          >
            All Medications ({medItems.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('refill_soon')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              filterMode === 'refill_soon'
                ? 'bg-white text-[#11211D] shadow-xs'
                : 'text-[#4A5D57] hover:text-[#11211D]'
            }`}
          >
            Refill Needed ({refillSoonCount})
          </button>
        </div>

        <button
          type="button"
          onClick={onAddMedication}
          className="sm:hidden inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D9488] transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Medication</span>
        </button>
      </div>

      {/* Overview Metric Row */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-[#DCE5E2] p-4">
          <p className="text-xs text-[#526660]">Active Meds</p>
          <p className="text-2xl font-bold font-mono text-[#11211D] tabular-nums mt-1">
            {state.medications.filter((m) => m.active).length}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#DCE5E2] p-4">
          <p className="text-xs text-[#526660]">Refill Alerts</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              refillSoonCount > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
            }`}
          >
            {refillSoonCount}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#DCE5E2] p-4">
          <p className="text-xs text-[#526660]">Daily Reminders</p>
          <p className="text-2xl font-bold font-mono text-[#0F766E] tabular-nums mt-1">
            {remindersCount}
          </p>
        </div>
      </div>

      {/* Medications Grid */}
      {visibleItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#DCE5E2] p-8 text-center">
          <p className="text-base font-semibold text-[#11211D]">
            {filterMode === 'refill_soon'
              ? 'No medications need a refill right now'
              : 'No medications added yet'}
          </p>
          <p className="text-sm text-[#526660] mt-1">
            {filterMode === 'refill_soon'
              ? 'All active prescriptions are stocked above your alert threshold.'
              : 'Add a medication to start tracking daily schedules and refill dates.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleItems.map(({ med, refill }) => {
            const isUrgent = refill.urgency === 'empty' || refill.urgency === 'urgent';
            const isSoon = refill.urgency === 'soon';
            const barColor = isUrgent
              ? 'bg-[#DC2626]'
              : isSoon
              ? 'bg-[#D97706]'
              : 'bg-[#0F766E]';

            return (
              <article
                key={med.id}
                className="bg-white rounded-2xl border border-[#DCE5E2] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Pill className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
                        <h3 className="text-base font-bold text-[#11211D] truncate">{med.name}</h3>
                      </div>
                      <p className="text-sm text-[#4A5D57] mt-0.5 tabular-nums">
                        {med.dosage} · {med.doseQuantity} {med.unitLabel}
                        {med.doseQuantity !== 1 ? 's' : ''} per dose · {med.form}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={med.remindersEnabled}
                      aria-label={`Toggle daily reminders for ${med.name}`}
                      onClick={() => onToggleReminder(med.id)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                        med.remindersEnabled
                          ? 'border-[#99DDD5] bg-[#EAF6F4] text-[#0F5E58]'
                          : 'border-[#DCE5E2] bg-[#F6F8F7] text-[#526660]'
                      }`}
                    >
                      {med.remindersEnabled ? (
                        <>
                          <Bell className="w-3.5 h-3.5" />
                          <span>Alerts On</span>
                        </>
                      ) : (
                        <>
                          <BellOff className="w-3.5 h-3.5" />
                          <span>Paused</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Daily Schedule Times */}
                  <div className="mt-3 text-xs text-[#4A5D57] tabular-nums">
                    <span className="font-medium text-[#11211D]">Daily times: </span>
                    <span className="font-mono">
                      {med.times.map((t) => formatTime12h(t)).join(' · ')}
                    </span>
                  </div>

                  {med.instructions && (
                    <p className="mt-1.5 text-xs text-[#526660]">{med.instructions}</p>
                  )}

                  {/* Supply & Refill Countdown */}
                  <div className="mt-4 pt-3.5 border-t border-[#EEF3F1]">
                    <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                      <span className="font-medium text-[#2A3D37]">
                        Supply: <strong className="font-mono">{med.currentSupply}</strong> /{' '}
                        {med.refillPackSize} {med.unitLabel}s
                      </span>
                      <span
                        className={`font-semibold inline-flex items-center gap-1 ${
                          isUrgent
                            ? 'text-[#B91C1C]'
                            : isSoon
                            ? 'text-[#B45309]'
                            : 'text-[#15803D]'
                        }`}
                      >
                        {(isUrgent || isSoon) && <AlertTriangle className="w-3.5 h-3.5" />}
                        {refill.urgency === 'empty'
                          ? 'Out of stock'
                          : `${refill.daysRemaining} day${refill.daysRemaining !== 1 ? 's' : ''} left`}
                      </span>
                    </div>

                    <div
                      className="w-full h-2 rounded-full bg-[#EAF0EE] overflow-hidden"
                      role="progressbar"
                      aria-valuenow={refill.percentSupply}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${med.name} supply level`}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${Math.max(4, refill.percentSupply)}%` }}
                      />
                    </div>

                    <div className="mt-2 flex items-center justify-between text-xs text-[#526660] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#647872]" />
                        Refill date:{' '}
                        <strong className="font-medium text-[#11211D]">
                          {formatShortDate(refill.estimatedRefillDate)}
                        </strong>
                      </span>
                      {med.lastRefillDate && (
                        <span>Last refilled {formatShortDate(med.lastRefillDate)}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Action Row */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#EEF3F1]">
                  <button
                    type="button"
                    onClick={() => onOpenRefill(med)}
                    aria-label={`Log refill for ${med.name}`}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#EAF6F4] text-[#0F5E58] text-xs font-semibold hover:bg-[#D7EFEA] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Log Refill</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    {confirmDeleteId === med.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#CBD7D3] text-xs font-medium text-[#4A5D57] hover:bg-[#F3F6F5]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteMedication(med.id);
                            setConfirmDeleteId(null);
                          }}
                          aria-label={`Confirm delete ${med.name}`}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B]"
                        >
                          Confirm
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditMedication(med)}
                          aria-label={`Edit ${med.name}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4A5D57] hover:bg-[#F1F5F4] hover:text-[#11211D] transition-colors"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(med.id)}
                          aria-label={`Delete ${med.name}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#526660] hover:bg-[#FEF2F2] hover:text-[#B91C1C] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Recent Refill History */}
      {state.refillHistory.length > 0 && (
        <section
          aria-label="Recent refill history"
          className="bg-white rounded-2xl border border-[#DCE5E2] overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-[#ECF1EF] flex items-center gap-2">
            <Package className="w-4 h-4 text-[#0F766E]" />
            <h3 className="text-sm font-bold text-[#11211D]">Recent Refill Log</h3>
          </div>
          <ul className="divide-y divide-[#EEF3F1]">
            {state.refillHistory.slice(0, 6).map((entry) => (
              <li
                key={entry.id}
                className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#11211D] truncate">{entry.medicationName}</p>
                  <p className="text-xs text-[#526660] tabular-nums">
                    Added +{entry.quantityAdded} units
                    {entry.note ? ` · ${entry.note}` : ''}
                  </p>
                </div>
                <span className="text-xs font-mono text-[#526660] tabular-nums shrink-0">
                  {formatShortDate(entry.refillDate)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
