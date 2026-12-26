/**
 * @license
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  Droplets,
  FileJson,
  History,
  Pill,
  Plus,
  WifiOff,
} from 'lucide-react';
import type {
  AppSettings,
  CarePulseState,
  DiabetesEntry,
  DoseStatus,
  GlucoseUnit,
  Medication,
  ScheduledDoseInstance,
} from './types';
import { loadLocalState, resetToSeedState, saveLocalState } from './utils/storage';
import { formatTime12h, nowMinutesOfDay, toDateKey } from './utils/dateUtils';
import {
  applyDoseAction,
  applyRefill,
  buildDailySchedule,
  calculateRefillInfo,
  findActiveReminders,
} from './utils/medicineLogic';
import { mergeCarePulseStates } from './utils/backup';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { TodayView } from './components/TodayView';
import { MedicationsView } from './components/MedicationsView';
import { ActivityLogView } from './components/ActivityLogView';
import { DiabetesLogView } from './components/DiabetesLogView';
import { MedicationFormModal } from './components/MedicationFormModal';
import { RefillModal } from './components/RefillModal';
import { DiabetesFormModal } from './components/DiabetesFormModal';
import { SettingsBackupModal } from './components/SettingsBackupModal';
import { PWAInstallButton } from './components/PWAInstallButton';

type TabId = 'today' | 'meds' | 'activity' | 'diabetes';

const NAV_ITEMS: {
  id: TabId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'today', label: 'Today', shortLabel: 'Today', icon: CalendarCheck },
  { id: 'meds', label: 'Medications', shortLabel: 'Meds', icon: Pill },
  { id: 'activity', label: 'Activity Log', shortLabel: 'Activity', icon: History },
  { id: 'diabetes', label: 'Diabetes Log', shortLabel: 'Diabetes', icon: Droplets },
];

export default function App() {
  const [state, setState] = useState<CarePulseState>(() => loadLocalState());
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [todayKey, setTodayKey] = useState<string>(() => toDateKey(new Date()));
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => toDateKey(new Date()));
  const [nowMinutes, setNowMinutes] = useState<number>(() => nowMinutesOfDay(new Date()));
  const [snoozedUntil, setSnoozedUntil] = useState<Record<string, number>>({});
  const [testReminderKey, setTestReminderKey] = useState<string | null>(null);

  // Modals
  const [medModalOpen, setMedModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Medication | null>(null);
  const [refillMed, setRefillMed] = useState<Medication | null>(null);
  const [diabetesModalOpen, setDiabetesModalOpen] = useState(false);
  const [editingDiabetes, setEditingDiabetes] = useState<DiabetesEntry | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Feedback banner
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const notifiedKeysRef = useRef<Set<string>>(new Set());

  const isOnline = useOnlineStatus();

  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  // Persist every state change to localStorage
  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  // Live clock tick every 30s for daily reminders and day rollover
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = new Date();
      const nextToday = toDateKey(now);
      setNowMinutes(nowMinutesOfDay(now));
      setTodayKey((prev) => {
        if (prev !== nextToday) {
          setSelectedDateKey(nextToday);
          notifiedKeysRef.current.clear();
        }
        return nextToday;
      });
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  const todaySchedule = useMemo(
    () =>
      buildDailySchedule(
        state.medications,
        state.doseLogs,
        todayKey,
        todayKey,
        nowMinutes,
        state.settings.missedGraceMinutes
      ),
    [state.medications, state.doseLogs, todayKey, nowMinutes, state.settings.missedGraceMinutes]
  );

  const activeReminders = useMemo(() => {
    const due = findActiveReminders(
      todaySchedule,
      nowMinutes,
      state.settings.reminderLeadMinutes,
      snoozedUntil
    );

    if (testReminderKey) {
      const testInst = todaySchedule.find(
        (s) => s.key === testReminderKey && s.status !== 'taken' && s.status !== 'skipped'
      );
      if (testInst && !due.some((d) => d.key === testInst.key)) {
        return [testInst, ...due];
      }
    }
    return due;
  }, [todaySchedule, nowMinutes, state.settings.reminderLeadMinutes, snoozedUntil, testReminderKey]);

  // Fire browser Web Notifications for newly due reminders if granted
  useEffect(() => {
    if (notificationPermission !== 'granted') return;
    for (const rem of activeReminders) {
      if (!notifiedKeysRef.current.has(rem.key)) {
        notifiedKeysRef.current.add(rem.key);
        try {
          new Notification(`Time for ${rem.medication.name}`, {
            body: `${rem.medication.dosage} scheduled at ${formatTime12h(rem.scheduledTime)}.`,
            icon: '/pwa-192x192.png',
            tag: rem.key,
          });
        } catch {
          // Ignore environments where Notification constructor is restricted
        }
      }
    }
  }, [activeReminders, notificationPermission]);

  const refillAlertCount = useMemo(
    () =>
      state.medications.filter(
        (m) => m.active && calculateRefillInfo(m, todayKey).urgency !== 'ok'
      ).length,
    [state.medications, todayKey]
  );

  // Handlers
  const handleDoseAction = useCallback(
    (medicationId: string, dateKey: string, scheduledTime: string, status: DoseStatus | null) => {
      const med = state.medications.find((m) => m.id === medicationId);
      setState((prev) =>
        applyDoseAction(prev, {
          medicationId,
          dateKey,
          scheduledTime,
          status,
          timestampIso: new Date().toISOString(),
        })
      );
      const key = `${medicationId}__${dateKey}__${scheduledTime}`;
      if (testReminderKey === key && (status === 'taken' || status === 'skipped')) {
        setTestReminderKey(null);
      }
      if (med) {
        if (status === 'taken') showToast(`Marked ${med.name} as taken`);
        else if (status === 'skipped') showToast(`Skipped ${med.name}`);
        else if (status === null) showToast(`Reset ${med.name} status`);
      }
    },
    [state.medications, testReminderKey, showToast]
  );

  const handleSnoozeReminder = useCallback(
    (instanceKey: string) => {
      setSnoozedUntil((prev) => ({ ...prev, [instanceKey]: nowMinutes + 15 }));
      if (testReminderKey === instanceKey) setTestReminderKey(null);
      showToast('Reminder snoozed for 15 minutes');
    },
    [nowMinutes, testReminderKey, showToast]
  );

  const handleSaveMedication = useCallback(
    (medData: Omit<Medication, 'id' | 'createdAt'>, existingId?: string) => {
      setState((prev) => {
        if (existingId) {
          return {
            ...prev,
            medications: prev.medications.map((m) =>
              m.id === existingId ? { ...m, ...medData } : m
            ),
          };
        }
        const created: Medication = {
          ...medData,
          id: `med_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toISOString(),
        };
        return {
          ...prev,
          medications: [created, ...prev.medications],
        };
      });
      showToast(existingId ? `Updated ${medData.name}` : `Added ${medData.name}`);
    },
    [showToast]
  );

  const handleDeleteMedication = useCallback(
    (medId: string) => {
      const med = state.medications.find((m) => m.id === medId);
      setState((prev) => ({
        ...prev,
        medications: prev.medications.filter((m) => m.id !== medId),
      }));
      if (med) showToast(`Removed ${med.name}`);
    },
    [state.medications, showToast]
  );

  const handleToggleReminder = useCallback((medId: string) => {
    setState((prev) => ({
      ...prev,
      medications: prev.medications.map((m) =>
        m.id === medId ? { ...m, remindersEnabled: !m.remindersEnabled } : m
      ),
    }));
  }, []);

  const handleConfirmRefill = useCallback(
    (medicationId: string, quantityAdded: number, refillDate: string, note: string) => {
      const med = state.medications.find((m) => m.id === medicationId);
      setState((prev) => applyRefill(prev, medicationId, quantityAdded, refillDate, note));
      if (med) showToast(`Logged +${quantityAdded} refill for ${med.name}`);
    },
    [state.medications, showToast]
  );

  const handleSaveDiabetes = useCallback(
    (entryData: Omit<DiabetesEntry, 'id'>, existingId?: string) => {
      setState((prev) => {
        if (existingId) {
          return {
            ...prev,
            diabetesLogs: prev.diabetesLogs
              .map((e) => (e.id === existingId ? { ...entryData, id: existingId } : e))
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
          };
        }
        const created: DiabetesEntry = {
          ...entryData,
          id: `diab_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        };
        return {
          ...prev,
          diabetesLogs: [created, ...prev.diabetesLogs].sort((a, b) =>
            b.timestamp.localeCompare(a.timestamp)
          ),
        };
      });
      showToast(existingId ? 'Updated diabetes entry' : 'Saved diabetes reading');
    },
    [showToast]
  );

  const handleDeleteDiabetes = useCallback(
    (entryId: string) => {
      setState((prev) => ({
        ...prev,
        diabetesLogs: prev.diabetesLogs.filter((e) => e.id !== entryId),
      }));
      showToast('Deleted diabetes entry');
    },
    [showToast]
  );

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  }, []);

  const handleRequestNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      handleUpdateSettings({ notificationsEnabled: true });
      showToast('Daily browser notifications enabled');
    }
  }, [handleUpdateSettings, showToast]);

  const handleSendTestReminder = useCallback(() => {
    const candidate: ScheduledDoseInstance | undefined =
      todaySchedule.find((s) => s.status !== 'taken' && s.status !== 'skipped') ?? todaySchedule[0];

    if (!candidate) {
      showToast('Add a medication first to test reminders');
      return;
    }

    setTestReminderKey(candidate.key);
    setSelectedDateKey(todayKey);
    setActiveTab('today');

    if (notificationPermission === 'granted') {
      try {
        new Notification(`CarePulse Reminder: ${candidate.medication.name}`, {
          body: `${candidate.medication.dosage} scheduled for ${formatTime12h(candidate.scheduledTime)}`,
          icon: '/pwa-192x192.png',
        });
      } catch {
        // Fallback to in-app alert card
      }
    }
    showToast(`Test reminder triggered for ${candidate.medication.name}`);
  }, [todaySchedule, todayKey, notificationPermission, showToast]);

  const handleImportBackup = useCallback(
    (incoming: CarePulseState, mode: 'replace' | 'merge') => {
      setState((prev) => (mode === 'replace' ? incoming : mergeCarePulseStates(prev, incoming)));
      showToast(
        mode === 'replace'
          ? `Restored backup (${incoming.medications.length} meds, ${incoming.diabetesLogs.length} diabetes entries)`
          : `Merged backup (${incoming.medications.length} meds, ${incoming.diabetesLogs.length} diabetes entries)`
      );
    },
    [showToast]
  );

  const handleResetDemoData = useCallback(() => {
    const fresh = resetToSeedState();
    setState(fresh);
    setSelectedDateKey(toDateKey(new Date()));
    setTestReminderKey(null);
    showToast('Restored initial sample data');
  }, [showToast]);

  const pageTitle: Record<TabId, string> = {
    today: 'Today',
    meds: 'Medications & Refills',
    activity: 'Daily Activity Log',
    diabetes: 'Diabetes Log',
  };

  return (
    <div className="min-h-screen bg-[#F4F7F6] text-[#11211D] flex flex-col lg:flex-row">
      {/* Desktop Left Navigation Rail (Material 3 Navigation Drawer style) */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-[#DCE5E2] z-30"
      >
        <div className="h-16 px-6 flex items-center border-b border-[#EEF3F1]">
          <span className="text-lg font-extrabold tracking-tight text-[#0F766E] font-display whitespace-nowrap">
            CarePulse
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl flex items-center justify-between gap-3 text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#DFF3EF] text-[#0F5E58]'
                    : 'text-[#4A5D57] hover:bg-[#F3F7F6] hover:text-[#11211D]'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'meds' && refillAlertCount > 0 && (
                  <span className="text-xs font-mono font-bold text-[#B45309] tabular-nums">
                    {refillAlertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#EEF3F1] space-y-2.5">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#DCE5E2] bg-[#FAFDFC] text-sm font-semibold text-[#11211D] hover:bg-[#EAF6F4] hover:border-[#99DDD5] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <FileJson className="w-4 h-4 text-[#0F766E]" />
            <span>Backup &amp; Settings</span>
          </button>
          <div className="flex justify-center">
            <PWAInstallButton compact />
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Compact Sticky Top App Bar (56px on mobile to honor 15% sticky cap with 64px bottom bar) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 backdrop-blur-md border-b border-[#DCE5E2] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden text-base font-extrabold tracking-tight text-[#0F766E] font-display whitespace-nowrap shrink-0">
              CarePulse
            </span>
            <span className="lg:hidden text-[#CBD7D3]" aria-hidden="true">
              /
            </span>
            <h1 className="text-base lg:text-xl font-bold text-[#11211D] truncate">
              {pageTitle[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open Backup and Settings"
              className="lg:hidden min-h-[44px] px-3 py-2 rounded-xl border border-[#DCE5E2] bg-white text-xs font-semibold text-[#11211D] hover:bg-[#F3F6F5] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileJson className="w-4 h-4 text-[#0F766E]" />
              <span>Backup</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeTab === 'diabetes') {
                  setEditingDiabetes(null);
                  setDiabetesModalOpen(true);
                } else {
                  setEditingMed(null);
                  setMedModalOpen(true);
                }
              }}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D9488] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{activeTab === 'diabetes' ? 'Log Reading' : 'Add Medication'}</span>
            </button>
          </div>
        </header>

        {/* Main Workspace Container */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-10">
          {!isOnline && (
            <div
              role="status"
              className="mb-4 px-4 py-2.5 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-xs font-medium text-[#92400E] flex items-center gap-2"
            >
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>Offline mode active — all changes are saved locally on your device.</span>
            </div>
          )}

          {activeTab === 'today' && (
            <TodayView
              state={state}
              selectedDateKey={selectedDateKey}
              todayKey={todayKey}
              nowMinutes={nowMinutes}
              activeReminders={activeReminders}
              onSelectDate={setSelectedDateKey}
              onDoseAction={handleDoseAction}
              onSnoozeReminder={handleSnoozeReminder}
              onOpenRefill={(med) => setRefillMed(med)}
              onOpenAddMedication={() => {
                setEditingMed(null);
                setMedModalOpen(true);
              }}
              onOpenAddDiabetes={() => {
                setEditingDiabetes(null);
                setDiabetesModalOpen(true);
              }}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'meds' && (
            <MedicationsView
              state={state}
              todayKey={todayKey}
              onAddMedication={() => {
                setEditingMed(null);
                setMedModalOpen(true);
              }}
              onEditMedication={(med) => {
                setEditingMed(med);
                setMedModalOpen(true);
              }}
              onDeleteMedication={handleDeleteMedication}
              onToggleReminder={handleToggleReminder}
              onOpenRefill={(med) => setRefillMed(med)}
            />
          )}

          {activeTab === 'activity' && (
            <ActivityLogView
              state={state}
              todayKey={todayKey}
              nowMinutes={nowMinutes}
              onDoseAction={handleDoseAction}
            />
          )}

          {activeTab === 'diabetes' && (
            <DiabetesLogView
              state={state}
              todayKey={todayKey}
              onChangeUnit={(u: GlucoseUnit) => handleUpdateSettings({ glucoseUnit: u })}
              onAddEntry={() => {
                setEditingDiabetes(null);
                setDiabetesModalOpen(true);
              }}
              onEditEntry={(entry) => {
                setEditingDiabetes(entry);
                setDiabetesModalOpen(true);
              }}
              onDeleteEntry={handleDeleteDiabetes}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Android Material 3 Bottom Navigation Bar (64px height) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#DCE5E2] pb-safe"
      >
        <div className="grid grid-cols-4 h-16 max-w-lg mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                  isActive ? 'text-[#0F5E58]' : 'text-[#526660]'
                }`}
              >
                <span
                  className={`w-14 h-8 rounded-full flex items-center justify-center transition-colors ${
                    isActive ? 'bg-[#D7F1EC]' : 'bg-transparent'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold leading-none tracking-tight">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Action Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#11211D] text-white text-xs font-medium shadow-lg whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}

      {/* Modals & Bottom Sheets */}
      <MedicationFormModal
        open={medModalOpen}
        onClose={() => {
          setMedModalOpen(false);
          setEditingMed(null);
        }}
        initialMedication={editingMed}
        onSave={handleSaveMedication}
      />

      <RefillModal
        medication={refillMed}
        todayKey={todayKey}
        onClose={() => setRefillMed(null)}
        onConfirmRefill={handleConfirmRefill}
      />

      <DiabetesFormModal
        open={diabetesModalOpen}
        onClose={() => {
          setDiabetesModalOpen(false);
          setEditingDiabetes(null);
        }}
        unit={state.settings.glucoseUnit}
        todayKey={todayKey}
        initialEntry={editingDiabetes}
        onSave={handleSaveDiabetes}
      />

      <SettingsBackupModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        state={state}
        notificationPermission={notificationPermission}
        onRequestNotificationPermission={handleRequestNotificationPermission}
        onSendTestReminder={handleSendTestReminder}
        onUpdateSettings={handleUpdateSettings}
        onMarkExported={(iso) => handleUpdateSettings({ lastBackupAt: iso })}
        onImportBackup={handleImportBackup}
        onResetDemoData={handleResetDemoData}
      />
    </div>
  );
}
