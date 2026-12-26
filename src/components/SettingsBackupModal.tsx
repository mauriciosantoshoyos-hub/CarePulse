import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  Copy,
  Download,
  FileJson,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type { AppSettings, BackupPayload, CarePulseState, GlucoseUnit } from '../types';
import { parseAndValidateBackup, serializeBackup } from '../utils/backup';
import { toDateKey } from '../utils/dateUtils';
import { BottomSheetModal } from './BottomSheetModal';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsBackupModalProps {
  open: boolean;
  onClose: () => void;
  state: CarePulseState;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotificationPermission: () => Promise<void>;
  onSendTestReminder: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onMarkExported: (isoTimestamp: string) => void;
  onImportBackup: (incoming: CarePulseState, mode: 'replace' | 'merge') => void;
  onResetDemoData: () => void;
}

export const SettingsBackupModal: React.FC<SettingsBackupModalProps> = ({
  open,
  onClose,
  state,
  notificationPermission,
  onRequestNotificationPermission,
  onSendTestReminder,
  onUpdateSettings,
  onMarkExported,
  onImportBackup,
  onResetDemoData,
}) => {
  const [activeTab, setActiveTab] = useState<'backup' | 'preferences'>('backup');
  const [copiedJson, setCopiedJson] = useState(false);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingBackup, setPendingBackup] = useState<BackupPayload | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportDownload = () => {
    const nowIso = new Date().toISOString();
    const json = serializeBackup(state, nowIso);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `carepulse-backup-${toDateKey(new Date())}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onMarkExported(nowIso);
  };

  const handleCopyJson = async () => {
    const nowIso = new Date().toISOString();
    const json = serializeBackup(state, nowIso);
    try {
      await navigator.clipboard.writeText(json);
      setCopiedJson(true);
      onMarkExported(nowIso);
      setTimeout(() => setCopiedJson(false), 2200);
    } catch {
      setImportError('Clipboard access is unavailable in this browser. Use Download JSON instead.');
    }
  };

  const processRawJson = (rawText: string) => {
    setImportError(null);
    const result = parseAndValidateBackup(rawText);
    if (!result.ok) {
      setPendingBackup(null);
      setImportError(result.error);
      return;
    }
    setPendingBackup(result.payload);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      processRawJson(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      setImportError('Could not read the selected file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImport = (mode: 'replace' | 'merge') => {
    if (!pendingBackup) return;
    onImportBackup(pendingBackup.data, mode);
    setPendingBackup(null);
    setPasteText('');
    setPasteMode(false);
    onClose();
  };

  return (
    <BottomSheetModal
      open={open}
      onClose={onClose}
      title="Backup & Settings"
      subtitle="All records are stored 100% locally on this device."
      maxWidthClass="md:max-w-xl"
    >
      <div className="space-y-5">
        {/* Section Switcher */}
        <div className="flex items-center gap-1 p-1 bg-[#E8EEEC] rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'backup'
                ? 'bg-white text-[#11211D] shadow-xs'
                : 'text-[#4A5D57] hover:text-[#11211D]'
            }`}
          >
            JSON Backup &amp; Restore
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('preferences')}
            className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'preferences'
                ? 'bg-white text-[#11211D] shadow-xs'
                : 'text-[#4A5D57] hover:text-[#11211D]'
            }`}
          >
            Reminders &amp; Targets
          </button>
        </div>

        {activeTab === 'backup' ? (
          <div className="space-y-5">
            {/* Local Data Inventory */}
            <section className="rounded-2xl bg-[#F4F7F6] border border-[#DCE5E2] p-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <FileJson className="w-4 h-4 text-[#0F766E]" />
                  <h3 className="text-sm font-bold text-[#11211D]">Local Backup Summary</h3>
                </div>
                {state.settings.lastBackupAt && (
                  <span className="text-xs text-[#526660] tabular-nums">
                    Last backup {new Date(state.settings.lastBackupAt).toLocaleDateString()}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="bg-white rounded-xl p-2.5 border border-[#E5ECE9]">
                  <p className="text-base font-bold font-mono text-[#11211D] tabular-nums">
                    {state.medications.length}
                  </p>
                  <p className="text-[11px] text-[#526660]">Meds</p>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-[#E5ECE9]">
                  <p className="text-base font-bold font-mono text-[#11211D] tabular-nums">
                    {state.doseLogs.length}
                  </p>
                  <p className="text-[11px] text-[#526660]">Doses</p>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-[#E5ECE9]">
                  <p className="text-base font-bold font-mono text-[#11211D] tabular-nums">
                    {state.refillHistory.length}
                  </p>
                  <p className="text-[11px] text-[#526660]">Refills</p>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-[#E5ECE9]">
                  <p className="text-base font-bold font-mono text-[#11211D] tabular-nums">
                    {state.diabetesLogs.length}
                  </p>
                  <p className="text-[11px] text-[#526660]">Diabetes</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleExportDownload}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#0D9488] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Export JSON Backup</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#CBD7D3] bg-white text-sm font-medium text-[#11211D] hover:bg-[#EFF4F2] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  {copiedJson ? (
                    <>
                      <Check className="w-4 h-4 text-[#15803D]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy JSON</span>
                    </>
                  )}
                </button>
              </div>
            </section>

            {/* Import JSON Section */}
            <section className="rounded-2xl border border-[#DCE5E2] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#11211D]">Import JSON Backup</h3>
                <button
                  type="button"
                  onClick={() => {
                    setPasteMode((v) => !v);
                    setImportError(null);
                  }}
                  className="text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  {pasteMode ? 'Use file picker' : 'Paste JSON instead'}
                </button>
              </div>

              <p className="text-xs text-[#526660]">
                Restore a CarePulse <span className="font-mono">.json</span> backup file. You can
                preview record counts before merging or replacing your local data.
              </p>

              {!pasteMode ? (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileChange}
                    aria-label="Choose JSON backup file"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-dashed border-[#9DB3AC] bg-[#FAFDFC] text-sm font-semibold text-[#0F5E58] hover:bg-[#EAF6F4] inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Choose Backup .json File</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <label htmlFor="paste-json-input" className="sr-only">
                    Paste CarePulse JSON backup
                  </label>
                  <textarea
                    id="paste-json-input"
                    rows={5}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder='Paste exported JSON starting with { "app": "CarePulse", ... }'
                    className="w-full p-3 rounded-xl border border-[#CBD7D3] font-mono text-xs text-[#11211D] focus:outline-none focus:border-[#0F766E]"
                  />
                  <button
                    type="button"
                    onClick={() => processRawJson(pasteText)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#11211D] text-white text-xs font-semibold hover:bg-[#233731]"
                  >
                    Validate Pasted JSON
                  </button>
                </div>
              )}

              {importError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-2 text-xs text-[#B91C1C]"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{importError}</span>
                </div>
              )}

              {pendingBackup && (
                <div className="p-4 rounded-xl bg-[#EAF6F4] border border-[#99DDD5] space-y-3">
                  <div>
                    <p className="text-sm font-bold text-[#0F5E58]">Valid Backup Ready to Import</p>
                    <p className="text-xs text-[#2A3D37] mt-1 tabular-nums">
                      {pendingBackup.counts.medications} medications ·{' '}
                      {pendingBackup.counts.doseLogs} dose logs ·{' '}
                      {pendingBackup.counts.refillHistory} refills ·{' '}
                      {pendingBackup.counts.diabetesLogs} diabetes entries
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleConfirmImport('merge')}
                      className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D9488] whitespace-nowrap"
                    >
                      Merge with Existing
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmImport('replace')}
                      className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#0F766E] bg-white text-[#0F5E58] text-xs font-semibold hover:bg-[#F4FBF9] whitespace-nowrap"
                    >
                      Replace All Data
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingBackup(null)}
                      className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-[#4A5D57] hover:bg-white/70"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Reset Sample Data */}
            <section className="pt-2 border-t border-[#EEF3F1] flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#11211D]">Restore Demo Data</p>
                <p className="text-xs text-[#526660]">
                  Reset local storage back to the initial sample schedule
                </p>
              </div>
              {confirmReset ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#CBD7D3] text-xs font-medium text-[#4A5D57]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemoData();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold"
                  >
                    Reset
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DCE5E2] text-xs font-medium text-[#4A5D57] hover:bg-[#F3F6F5] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </section>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Daily Reminder Notifications */}
            <section className="rounded-2xl border border-[#DCE5E2] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#0F766E]" />
                <h3 className="text-sm font-bold text-[#11211D]">Daily Reminder Alerts</h3>
              </div>
              <p className="text-xs text-[#526660]">
                CarePulse checks your medication schedule every minute while open and can send
                device notifications on Android &amp; desktop browsers.
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                {notificationPermission === 'granted' ? (
                  <span className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1.5 py-2">
                    <Check className="w-4 h-4" />
                    Browser notifications enabled
                  </span>
                ) : notificationPermission === 'denied' ? (
                  <span className="text-xs text-[#B91C1C]">
                    Notifications blocked in browser settings. In-app reminder banners remain active.
                  </span>
                ) : notificationPermission === 'default' ? (
                  <button
                    type="button"
                    onClick={onRequestNotificationPermission}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D9488]"
                  >
                    Enable Device Notifications
                  </button>
                ) : (
                  <span className="text-xs text-[#526660]">
                    In-app reminder banners are active on this device.
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onSendTestReminder();
                    onClose();
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD7D3] bg-white text-xs font-semibold text-[#11211D] hover:bg-[#EFF4F2]"
                >
                  Test Daily Reminder Now
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div>
                  <label
                    htmlFor="pref-lead"
                    className="block text-xs font-semibold text-[#2A3D37] mb-1"
                  >
                    Remind Before Dose
                  </label>
                  <select
                    id="pref-lead"
                    value={state.settings.reminderLeadMinutes}
                    onChange={(e) =>
                      onUpdateSettings({ reminderLeadMinutes: Number(e.target.value) })
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] bg-white text-sm text-[#11211D]"
                  >
                    <option value={0}>At scheduled time</option>
                    <option value={10}>10 minutes early</option>
                    <option value={15}>15 minutes early</option>
                    <option value={30}>30 minutes early</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pref-grace"
                    className="block text-xs font-semibold text-[#2A3D37] mb-1"
                  >
                    Mark Missed After
                  </label>
                  <select
                    id="pref-grace"
                    value={state.settings.missedGraceMinutes}
                    onChange={(e) =>
                      onUpdateSettings({ missedGraceMinutes: Number(e.target.value) })
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] bg-white text-sm text-[#11211D]"
                  >
                    <option value={60}>1 hour late</option>
                    <option value={120}>2 hours late</option>
                    <option value={180}>3 hours late</option>
                  </select>
                </div>
              </div>
            </section>

            {/* Diabetes Targets */}
            <section className="rounded-2xl border border-[#DCE5E2] p-4 space-y-3">
              <h3 className="text-sm font-bold text-[#11211D]">Diabetes Target Range</h3>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="pref-unit"
                    className="block text-xs font-semibold text-[#2A3D37] mb-1"
                  >
                    Display Unit
                  </label>
                  <select
                    id="pref-unit"
                    value={state.settings.glucoseUnit}
                    onChange={(e) =>
                      onUpdateSettings({ glucoseUnit: e.target.value as GlucoseUnit })
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] bg-white text-sm text-[#11211D]"
                  >
                    <option value="mg/dL">mg/dL</option>
                    <option value="mmol/L">mmol/L</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pref-low"
                    className="block text-xs font-semibold text-[#2A3D37] mb-1"
                  >
                    Low (mg/dL)
                  </label>
                  <input
                    id="pref-low"
                    type="number"
                    min="50"
                    max="110"
                    value={state.settings.targetLowMgdl}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val) && val >= 50 && val < state.settings.targetHighMgdl) {
                        onUpdateSettings({ targetLowMgdl: val });
                      }
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pref-high"
                    className="block text-xs font-semibold text-[#2A3D37] mb-1"
                  >
                    High (mg/dL)
                  </label>
                  <input
                    id="pref-high"
                    type="number"
                    min="120"
                    max="300"
                    value={state.settings.targetHighMgdl}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val) && val > state.settings.targetLowMgdl && val <= 300) {
                        onUpdateSettings({ targetHighMgdl: val });
                      }
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#CBD7D3] font-mono text-sm text-[#11211D]"
                  />
                </div>
              </div>
            </section>

            {/* Android / PWA Install Block */}
            <section className="rounded-2xl bg-[#F4F7F6] border border-[#DCE5E2] p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#11211D]">Android Home Screen App</p>
                <p className="text-xs text-[#526660] mt-0.5">
                  Install CarePulse via Chrome&apos;s &ldquo;Install app&rdquo; menu for full-screen
                  offline access.
                </p>
              </div>
              <PWAInstallButton compact />
            </section>
          </div>
        )}

        <p className="pt-2 border-t border-[#EEF3F1] text-[11px] text-[#647872] text-center">
          CarePulse · Free and open-source software licensed under the GNU GPL v3.0
        </p>
      </div>
    </BottomSheetModal>
  );
};
