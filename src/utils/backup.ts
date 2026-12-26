import type {
  AppSettings,
  BackupPayload,
  CarePulseState,
  DiabetesEntry,
  DoseLogEntry,
  Medication,
  RefillLogEntry,
} from '../types';

export const BACKUP_SCHEMA_VERSION = 1 as const;

export const DEFAULT_SETTINGS: AppSettings = {
  glucoseUnit: 'mg/dL',
  targetLowMgdl: 70,
  targetHighMgdl: 180,
  notificationsEnabled: false,
  reminderLeadMinutes: 15,
  missedGraceMinutes: 120,
};

export function createBackupPayload(
  state: CarePulseState,
  exportedAtIso: string = new Date().toISOString()
): BackupPayload {
  return {
    app: 'CarePulse',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: exportedAtIso,
    counts: {
      medications: state.medications.length,
      doseLogs: state.doseLogs.length,
      refillHistory: state.refillHistory.length,
      diabetesLogs: state.diabetesLogs.length,
    },
    data: {
      medications: state.medications,
      doseLogs: state.doseLogs,
      refillHistory: state.refillHistory,
      diabetesLogs: state.diabetesLogs,
      settings: {
        ...DEFAULT_SETTINGS,
        ...state.settings,
        lastBackupAt: exportedAtIso,
      },
    },
  };
}

export function serializeBackup(
  state: CarePulseState,
  exportedAtIso: string = new Date().toISOString()
): string {
  return JSON.stringify(createBackupPayload(state, exportedAtIso), null, 2);
}

function isObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function validateMedication(item: unknown, idx: number): string | null {
  if (!isObject(item)) return `Medication #${idx + 1} is not an object.`;
  if (typeof item.id !== 'string' || !item.id.trim()) return `Medication #${idx + 1} is missing an id.`;
  if (typeof item.name !== 'string' || !item.name.trim()) return `Medication #${idx + 1} is missing a name.`;
  if (typeof item.dosage !== 'string') return `Medication #${idx + 1} has an invalid dosage.`;
  if (!Array.isArray(item.times) || item.times.length === 0) {
    return `Medication "${item.name}" must have at least one scheduled time.`;
  }
  for (const t of item.times) {
    if (typeof t !== 'string' || !/^\d{2}:\d{2}$/.test(t)) {
      return `Medication "${item.name}" has an invalid time "${String(t)}". Expected HH:MM.`;
    }
  }
  if (typeof item.currentSupply !== 'number' || Number.isNaN(item.currentSupply) || item.currentSupply < 0) {
    return `Medication "${item.name}" has an invalid supply amount.`;
  }
  return null;
}

function validateDoseLog(item: unknown, idx: number): string | null {
  if (!isObject(item)) return `Dose log #${idx + 1} is not an object.`;
  if (typeof item.id !== 'string' || typeof item.medicationId !== 'string') {
    return `Dose log #${idx + 1} is missing required identifiers.`;
  }
  if (typeof item.dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.dateKey)) {
    return `Dose log #${idx + 1} has an invalid dateKey.`;
  }
  if (!['taken', 'skipped', 'missed'].includes(String(item.status))) {
    return `Dose log #${idx + 1} has an invalid status.`;
  }
  return null;
}

function validateDiabetesEntry(item: unknown, idx: number): string | null {
  if (!isObject(item)) return `Diabetes entry #${idx + 1} is not an object.`;
  if (typeof item.id !== 'string' || typeof item.timestamp !== 'string') {
    return `Diabetes entry #${idx + 1} is missing id or timestamp.`;
  }
  if (typeof item.dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.dateKey)) {
    return `Diabetes entry #${idx + 1} has an invalid dateKey.`;
  }
  const hasGlucose = typeof item.glucoseMgdl === 'number' && !Number.isNaN(item.glucoseMgdl);
  const hasInsulin = typeof item.insulinUnits === 'number' && !Number.isNaN(item.insulinUnits);
  if (!hasGlucose && !hasInsulin) {
    return `Diabetes entry #${idx + 1} must include blood sugar or insulin units.`;
  }
  return null;
}

export type ParseBackupResult =
  | { ok: true; payload: BackupPayload }
  | { ok: false; error: string };

export function parseAndValidateBackup(rawText: string): ParseBackupResult {
  if (!rawText || !rawText.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please select a valid CarePulse .json backup file.' };
  }

  if (!isObject(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  // Support both full BackupPayload wrapper and direct CarePulseState object
  let rawData: unknown;
  let exportedAt = new Date().toISOString();

  if ('data' in parsed && isObject(parsed.data)) {
    if (parsed.app && parsed.app !== 'CarePulse') {
      return { ok: false, error: `Unsupported backup source "${String(parsed.app)}". Expected CarePulse.` };
    }
    if (parsed.schemaVersion !== undefined && parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) {
      return {
        ok: false,
        error: `Unsupported backup schema version (${String(parsed.schemaVersion)}).`,
      };
    }
    rawData = parsed.data;
    if (typeof parsed.exportedAt === 'string') {
      exportedAt = parsed.exportedAt;
    }
  } else if ('medications' in parsed && 'doseLogs' in parsed) {
    rawData = parsed;
  } else {
    return {
      ok: false,
      error: 'File does not match the CarePulse backup format (missing medications/doseLogs data).',
    };
  }

  if (!isObject(rawData)) {
    return { ok: false, error: 'Backup data section is invalid.' };
  }

  const { medications, doseLogs, refillHistory = [], diabetesLogs = [], settings = {} } = rawData;

  if (!Array.isArray(medications)) {
    return { ok: false, error: 'Backup "medications" field must be an array.' };
  }
  if (!Array.isArray(doseLogs)) {
    return { ok: false, error: 'Backup "doseLogs" field must be an array.' };
  }
  if (!Array.isArray(refillHistory)) {
    return { ok: false, error: 'Backup "refillHistory" field must be an array.' };
  }
  if (!Array.isArray(diabetesLogs)) {
    return { ok: false, error: 'Backup "diabetesLogs" field must be an array.' };
  }

  for (let i = 0; i < medications.length; i++) {
    const err = validateMedication(medications[i], i);
    if (err) return { ok: false, error: err };
  }
  for (let i = 0; i < doseLogs.length; i++) {
    const err = validateDoseLog(doseLogs[i], i);
    if (err) return { ok: false, error: err };
  }
  for (let i = 0; i < diabetesLogs.length; i++) {
    const err = validateDiabetesEntry(diabetesLogs[i], i);
    if (err) return { ok: false, error: err };
  }

  const normalizedSettings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...(isObject(settings) ? (settings as Partial<AppSettings>) : {}),
  };

  if (normalizedSettings.glucoseUnit !== 'mg/dL' && normalizedSettings.glucoseUnit !== 'mmol/L') {
    normalizedSettings.glucoseUnit = 'mg/dL';
  }

  const normalizedState: CarePulseState = {
    medications: medications as Medication[],
    doseLogs: doseLogs as DoseLogEntry[],
    refillHistory: refillHistory as RefillLogEntry[],
    diabetesLogs: diabetesLogs as DiabetesEntry[],
    settings: normalizedSettings,
  };

  return {
    ok: true,
    payload: createBackupPayload(normalizedState, exportedAt),
  };
}

function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const item of incoming) {
    map.set(item.id, item);
  }
  return Array.from(map.values());
}

export function mergeCarePulseStates(
  existing: CarePulseState,
  incoming: CarePulseState
): CarePulseState {
  const mergedDiabetes = mergeById(existing.diabetesLogs, incoming.diabetesLogs).sort((a, b) =>
    b.timestamp.localeCompare(a.timestamp)
  );
  const mergedDoseLogs = mergeById(existing.doseLogs, incoming.doseLogs).sort((a, b) =>
    b.loggedAt.localeCompare(a.loggedAt)
  );
  const mergedRefills = mergeById(existing.refillHistory, incoming.refillHistory).sort((a, b) =>
    b.refillDate.localeCompare(a.refillDate)
  );

  return {
    medications: mergeById(existing.medications, incoming.medications),
    doseLogs: mergedDoseLogs,
    refillHistory: mergedRefills,
    diabetesLogs: mergedDiabetes,
    settings: {
      ...existing.settings,
      ...incoming.settings,
    },
  };
}
