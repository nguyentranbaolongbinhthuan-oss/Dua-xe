import { BuilderPiece, CarId, CARS, SaveData } from './types';

const STORAGE_KEY = 'street_apex_3d_save_v1';

const DEFAULT_CUSTOM_TRACK: BuilderPiece[] = [
  { id: 'def-start', type: 'start', gx: 0, gz: 2, rot: 0 },
  { id: 'def-s1', type: 'straight', gx: 0, gz: 1, rot: 0 },
  { id: 'def-c1', type: 'coin', gx: 0, gz: 0, rot: 0 },
  { id: 'def-ramp', type: 'ramp', gx: 0, gz: -1, rot: 0 },
  { id: 'def-s2', type: 'straight', gx: 0, gz: -2, rot: 0 },
  { id: 'def-cur1', type: 'curveR', gx: 0, gz: -3, rot: 0 },
  { id: 'def-obs', type: 'obstacle', gx: 1, gz: -3, rot: 1 },
  { id: 'def-fin', type: 'finish', gx: 2, gz: -3, rot: 1 },
];

export function createDefaultSave(): SaveData {
  const carColors: Partial<Record<CarId, string>> = {};
  for (const car of CARS) {
    carColors[car.id] = car.defaultColor;
  }
  return {
    coins: 500,
    unlockedCars: ['sedan'],
    selectedCar: 'sedan',
    carColors,
    bestScores: {},
    bestTimes: {},
    customTrack: DEFAULT_CUSTOM_TRACK,
    muted: false,
  };
}

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const defaults = createDefaultSave();
    const unlocked = Array.isArray(parsed.unlockedCars) && parsed.unlockedCars.length > 0
      ? (parsed.unlockedCars.filter((id) => CARS.some((c) => c.id === id)) as CarId[])
      : ['sedan' as CarId];
    if (!unlocked.includes('sedan')) unlocked.unshift('sedan');
    const selected: CarId = unlocked.includes(parsed.selectedCar as CarId)
      ? (parsed.selectedCar as CarId)
      : 'sedan';
    return {
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : defaults.coins,
      unlockedCars: unlocked,
      selectedCar: selected,
      carColors: { ...defaults.carColors, ...(parsed.carColors || {}) },
      bestScores: parsed.bestScores || {},
      bestTimes: parsed.bestTimes || {},
      customTrack: Array.isArray(parsed.customTrack) && parsed.customTrack.length > 0
        ? parsed.customTrack
        : DEFAULT_CUSTOM_TRACK,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}
