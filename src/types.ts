export type DoseStatus = 'taken' | 'skipped' | 'missed';
export type DerivedDoseStatus = DoseStatus | 'due' | 'upcoming';

export type MedicationForm = 'tablet' | 'capsule' | 'injection' | 'liquid' | 'drops' | 'inhaler';

export interface Medication {
  id: string;
  name: string;
  dosage: string; // e.g., "500 mg", "10 mg", "10 units"
  form: MedicationForm;
  doseQuantity: number; // units consumed per scheduled dose (e.g., 1 tablet)
  unitLabel: string; // e.g., "tablet", "capsule", "pen", "mL"
  times: string[]; // 24h HH:MM strings, e.g., ["08:00", "20:00"]
  instructions: string; // e.g., "Take with breakfast"
  currentSupply: number; // remaining quantity
  refillPackSize: number; // standard refill pack amount
  refillAlertDays: number; // alert when <= N days left
  manualRefillDate?: string; // optional YYYY-MM-DD override
  lastRefillDate?: string; // YYYY-MM-DD
  remindersEnabled: boolean;
  active: boolean;
  createdAt: string; // ISO string
}

export interface DoseLogEntry {
  id: string; // deterministic key `${medicationId}__${dateKey}__${scheduledTime}`
  medicationId: string;
  medicationName: string;
  dosage: string;
  dateKey: string; // YYYY-MM-DD
  scheduledTime: string; // HH:MM
  status: DoseStatus;
  loggedAt: string; // ISO timestamp
  note?: string;
}

export interface RefillLogEntry {
  id: string;
  medicationId: string;
  medicationName: string;
  quantityAdded: number;
  refillDate: string; // YYYY-MM-DD
  note?: string;
}

export type GlucoseUnit = 'mg/dL' | 'mmol/L';
export type MealContext = 'fasting' | 'pre_meal' | 'post_meal' | 'bedtime' | 'other';
export type InsulinType = 'none' | 'rapid' | 'basal' | 'premix';

export interface DiabetesEntry {
  id: string;
  timestamp: string; // ISO string
  dateKey: string; // YYYY-MM-DD
  timeStr: string; // HH:MM
  glucoseMgdl: number | null; // stored canonically in mg/dL
  mealContext: MealContext;
  insulinUnits: number | null;
  insulinType: InsulinType;
  insulinName?: string; // e.g., "Humalog", "Lantus"
  carbsGrams?: number | null;
  note?: string;
}

export interface AppSettings {
  glucoseUnit: GlucoseUnit;
  targetLowMgdl: number; // default 70
  targetHighMgdl: number; // default 180
  notificationsEnabled: boolean;
  reminderLeadMinutes: number; // notify up to N minutes before scheduled time
  missedGraceMinutes: number; // auto-flag missed after N minutes past scheduled time
  lastBackupAt?: string;
}

export interface CarePulseState {
  medications: Medication[];
  doseLogs: DoseLogEntry[];
  refillHistory: RefillLogEntry[];
  diabetesLogs: DiabetesEntry[];
  settings: AppSettings;
}

export interface BackupPayload {
  app: 'CarePulse';
  schemaVersion: 1;
  exportedAt: string;
  counts: {
    medications: number;
    doseLogs: number;
    refillHistory: number;
    diabetesLogs: number;
  };
  data: CarePulseState;
}

export interface ScheduledDoseInstance {
  key: string;
  medication: Medication;
  dateKey: string;
  scheduledTime: string;
  bucket: 'morning' | 'afternoon' | 'evening' | 'bedtime';
  status: DerivedDoseStatus;
  log?: DoseLogEntry;
}

export type RefillUrgency = 'ok' | 'soon' | 'urgent' | 'empty';

export interface RefillInfo {
  daysRemaining: number;
  dailyUsage: number;
  estimatedRefillDate: string; // YYYY-MM-DD
  urgency: RefillUrgency;
  percentSupply: number;
}
