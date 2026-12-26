import type { CarePulseState } from '../types';
import { createSeedState } from '../data/seedData';
import { DEFAULT_SETTINGS } from './backup';

export const STORAGE_KEY = 'carepulse_local_state_v1';

export function loadLocalState(): CarePulseState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      saveLocalState(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<CarePulseState>;
    if (!parsed || !Array.isArray(parsed.medications) || !Array.isArray(parsed.doseLogs)) {
      const seed = createSeedState();
      saveLocalState(seed);
      return seed;
    }
    return {
      medications: parsed.medications,
      doseLogs: parsed.doseLogs,
      refillHistory: Array.isArray(parsed.refillHistory) ? parsed.refillHistory : [],
      diabetesLogs: Array.isArray(parsed.diabetesLogs) ? parsed.diabetesLogs : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
    };
  } catch {
    return createSeedState();
  }
}

export function saveLocalState(state: CarePulseState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetToSeedState(): CarePulseState {
  const seed = createSeedState();
  saveLocalState(seed);
  return seed;
}
