export type GameScreen = 'intro' | 'menu' | 'garage' | 'racing' | 'builder';

export type CarId = 'sedan' | 'muscle' | 'sports' | 'hyper' | 'buggy';

export type CameraMode = 'near' | 'far' | 'hood';

export type LightingTheme = 'night' | 'sunset' | 'day' | 'neonSky';

export interface CarSpec {
  id: CarId;
  name: string;
  subtitle: string;
  price: number;
  defaultColor: string;
  topSpeedKmh: number;
  maxSpeed: number; // world units/sec
  accel: number;
  brake: number;
  handling: number;
  driftGrip: number; // lower = easier slide
  mass: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  length: number;
  width: number;
  height: number;
  statSpeed: number; // 0..100 for UI bars
  statAccel: number;
  statDrift: number;
}

export const PAINT_COLORS = [
  { name: 'Trắng Ngọc', hex: '#e8edf2' },
  { name: 'Đỏ Đua', hex: '#dc2626' },
  { name: 'Xanh Dương Điện', hex: '#2563eb' },
  { name: 'Cam Hoàng Hôn', hex: '#f97316' },
  { name: 'Vàng Cyber', hex: '#eab308' },
  { name: 'Xanh Lá Độc', hex: '#16a34a' },
  { name: 'Tím Bóng Đêm', hex: '#7c3aed' },
  { name: 'Xám Titan', hex: '#475569' },
  { name: 'Đen Obsidian', hex: '#18181b' },
  { name: 'Bạc Chrome', hex: '#cbd5e1' },
];

export const CARS: CarSpec[] = [
  {
    id: 'sedan',
    name: 'Sedan Đô Thị',
    subtitle: 'Mặc định · Dễ kiểm soát',
    price: 0,
    defaultColor: '#cbd5e1',
    topSpeedKmh: 195,
    maxSpeed: 54,
    accel: 32,
    brake: 42,
    handling: 2.35,
    driftGrip: 5.8,
    mass: 1.0,
    suspensionStiffness: 95,
    suspensionDamping: 12,
    length: 4.5,
    width: 1.92,
    height: 1.42,
    statSpeed: 52,
    statAccel: 56,
    statDrift: 58,
  },
  {
    id: 'muscle',
    name: 'Xe Cơ Bắp',
    subtitle: 'Máy khỏe · Dễ drift',
    price: 600,
    defaultColor: '#f97316',
    topSpeedKmh: 228,
    maxSpeed: 63,
    accel: 42,
    brake: 40,
    handling: 2.18,
    driftGrip: 3.9,
    mass: 1.35,
    suspensionStiffness: 88,
    suspensionDamping: 11,
    length: 4.7,
    width: 2.04,
    height: 1.34,
    statSpeed: 70,
    statAccel: 76,
    statDrift: 88,
  },
  {
    id: 'sports',
    name: 'Xe Thể Thao',
    subtitle: 'Cân bằng · Bám cua sắc',
    price: 1400,
    defaultColor: '#2563eb',
    topSpeedKmh: 262,
    maxSpeed: 72,
    accel: 48,
    brake: 52,
    handling: 2.55,
    driftGrip: 5.1,
    mass: 1.05,
    suspensionStiffness: 112,
    suspensionDamping: 14,
    length: 4.45,
    width: 2.0,
    height: 1.24,
    statSpeed: 84,
    statAccel: 84,
    statDrift: 82,
  },
  {
    id: 'hyper',
    name: 'Siêu Xe Apex',
    subtitle: 'Tốc độ tối đa cực đại',
    price: 2800,
    defaultColor: '#dc2626',
    topSpeedKmh: 318,
    maxSpeed: 88,
    accel: 60,
    brake: 60,
    handling: 2.68,
    driftGrip: 4.8,
    mass: 0.95,
    suspensionStiffness: 132,
    suspensionDamping: 16,
    length: 4.65,
    width: 2.12,
    height: 1.12,
    statSpeed: 100,
    statAccel: 96,
    statDrift: 78,
  },
  {
    id: 'buggy',
    name: 'Xe Địa Hình',
    subtitle: 'Húc khỏe · Nhún êm trên dốc',
    price: 1100,
    defaultColor: '#eab308',
    topSpeedKmh: 215,
    maxSpeed: 60,
    accel: 45,
    brake: 46,
    handling: 2.45,
    driftGrip: 4.4,
    mass: 1.75,
    suspensionStiffness: 64,
    suspensionDamping: 8.5,
    length: 4.1,
    width: 2.22,
    height: 1.62,
    statSpeed: 64,
    statAccel: 80,
    statDrift: 74,
  },
];

export type LevelId =
  | 'street'
  | 'highway'
  | 'stunt'
  | 'obstacle'
  | 'apex'
  | 'police'
  | 'custom';

export interface LevelMeta {
  id: LevelId;
  index: number;
  name: string;
  subtitle: string;
  theme: LightingTheme;
  rewardCoins: number;
  parTime: number;
  isPolice?: boolean;
  isCustom?: boolean;
}

export const LEVELS: LevelMeta[] = [
  {
    id: 'street',
    index: 1,
    name: 'Đường Phố Đêm',
    subtitle: 'Đường nhựa ướt · Cua cơ bản',
    theme: 'night',
    rewardCoins: 300,
    parTime: 48,
  },
  {
    id: 'highway',
    index: 2,
    name: 'Cao Tốc Hoàng Hôn',
    subtitle: 'Cua gắt liên hoàn · Drift dài',
    theme: 'sunset',
    rewardCoins: 450,
    parTime: 62,
  },
  {
    id: 'stunt',
    index: 3,
    name: 'Đường Đua Trên Không',
    subtitle: 'Dốc nhảy cao · Vòng xoáy neon',
    theme: 'neonSky',
    rewardCoins: 650,
    parTime: 58,
  },
  {
    id: 'obstacle',
    index: 4,
    name: 'Chướng Ngại Vật',
    subtitle: 'Slalom · Cọc tiêu & rào chắn',
    theme: 'day',
    rewardCoins: 550,
    parTime: 56,
  },
  {
    id: 'apex',
    index: 5,
    name: 'Chặng Đua Tổng Hợp',
    subtitle: 'Tốc độ cao · Đủ mọi thử thách',
    theme: 'night',
    rewardCoins: 900,
    parTime: 78,
  },
  {
    id: 'police',
    index: 6,
    name: 'Cảnh Sát Rượt Đuổi',
    subtitle: 'Wanted 1–5 sao · Cắt đuôi thoát thân',
    theme: 'night',
    rewardCoins: 800,
    parTime: 120,
    isPolice: true,
  },
];

export type BuilderPieceType =
  | 'straight'
  | 'curveL'
  | 'curveR'
  | 'ramp'
  | 'loop'
  | 'obstacle'
  | 'coin'
  | 'start'
  | 'finish';

export interface BuilderPiece {
  id: string;
  type: BuilderPieceType;
  gx: number;
  gz: number;
  rot: number; // 0, 1, 2, 3 (multiples of 90 deg)
}

export interface SaveData {
  coins: number;
  unlockedCars: CarId[];
  selectedCar: CarId;
  carColors: Partial<Record<CarId, string>>;
  bestScores: Partial<Record<LevelId, number>>;
  bestTimes: Partial<Record<LevelId, number>>;
  customTrack: BuilderPiece[];
  muted: boolean;
}

export interface MinimapEntity {
  x: number;
  z: number;
  angle: number;
  kind: 'coin' | 'checkpoint' | 'finish' | 'police' | 'roadblock';
  active?: boolean;
  seeing?: boolean;
}

export interface HudSnapshot {
  speedKmh: number;
  nitro: number; // 0..100
  nitroActive: boolean;
  drifting: boolean;
  driftCombo: number;
  airTime: number;
  score: number;
  coinsEarned: number;
  totalCoins: number;
  elapsed: number;
  checkpointIdx: number;
  checkpointTotal: number;
  isPolice: boolean;
  wantedStars: number; // 0..5
  inSight: boolean;
  escapeTimer: number; // counts 0 -> 10 when out of sight
  bustTimer: number; // counts 0 -> 3 when pinned
  policeCount: number;
  takedowns: number;
  status: 'countdown' | 'playing' | 'paused' | 'finished' | 'busted' | 'escaped';
  countdownVal: number;
  cameraMode: CameraMode;
  wrongWay: boolean;
  eventBanner: string;
  eventBannerTone: 'info' | 'gold' | 'danger' | 'success';
  minimap: {
    px: number;
    pz: number;
    pAngle: number;
    bounds: number;
    isOpenCity: boolean;
    roadSegments: Array<{ x1: number; z1: number; x2: number; z2: number; w: number }>;
    entities: MinimapEntity[];
  };
  finalStats?: {
    score: number;
    time: number;
    coins: number;
    bonusCoins: number;
    takedowns: number;
    bestScore: number;
    isNewBest: boolean;
  };
}

export interface TouchInputState {
  left: boolean;
  right: boolean;
  gas: boolean;
  brake: boolean;
  handbrake: boolean;
  nitro: boolean;
}

export const BUILDER_CELL = 24;
export const BUILDER_GRID_HALF = 6; // -6..6 -> 13x13 grid
