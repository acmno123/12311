import type {
  HornStyle,
  PaintFinish,
  SpoilerStyle,
  VehicleKind,
  WeatherState,
  WheelRimStyle,
} from '../types/game';

/**
 * Pure weather physics, road surface reflection parameters, and Vehicle Modification Workshop
 * catalog/pricing/performance rules for Budai Coast.
 */

export interface WeatherDrivingPhysics {
  /** Tire grip factor (0.55 - 1.0): lowers cornering stability & increases drift slip on wet roads */
  tireGrip: number;
  /** Braking deceleration multiplier */
  brakeFactor: number;
  /** Acceleration traction multiplier */
  accelTraction: number;
  /** Lateral slip damping multiplier (higher = snaps back faster, lower = longer wet drift slide) */
  lateralRecovery: number;
  /** Top speed stability cap multiplier */
  topSpeedFactor: number;
  /** Target road wetness (0 dry matte - 1 soaked puddle sheen) */
  roadWetness: number;
}

export interface RoadSurfaceProfile {
  roughness: number;
  metalness: number;
  envMapIntensity: number;
  clearcoat: number;
  clearcoatRoughness: number;
}

export const WEATHER_PHYSICS: Record<WeatherState, WeatherDrivingPhysics> = {
  clear: {
    tireGrip: 1.0,
    brakeFactor: 1.0,
    accelTraction: 1.0,
    lateralRecovery: 1.0,
    topSpeedFactor: 1.0,
    roadWetness: 0.0,
  },
  overcast: {
    tireGrip: 0.94,
    brakeFactor: 0.95,
    accelTraction: 0.97,
    lateralRecovery: 0.9,
    topSpeedFactor: 0.99,
    roadWetness: 0.14,
  },
  thunderstorm: {
    tireGrip: 0.62,
    brakeFactor: 0.68,
    accelTraction: 0.84,
    lateralRecovery: 0.45,
    topSpeedFactor: 0.92,
    roadWetness: 1.0,
  },
  haze: {
    tireGrip: 0.9,
    brakeFactor: 0.92,
    accelTraction: 0.96,
    lateralRecovery: 0.84,
    topSpeedFactor: 0.97,
    roadWetness: 0.04,
  },
};

export function interpolateRoadSurface(wetness: number, isSoftwareGl: boolean): RoadSurfaceProfile {
  const w = Math.max(0, Math.min(1, wetness));
  // Dry asphalt: matte (~0.88 roughness, low env reflection)
  // Wet thunderstorm asphalt: glossy (~0.19 roughness, strong sky/lamp reflection + clearcoat)
  return {
    roughness: 0.88 - w * 0.69,
    metalness: w * 0.16,
    envMapIntensity: 0.28 + w * 1.18,
    clearcoat: isSoftwareGl ? w * 0.28 : w * 0.92,
    clearcoatRoughness: 0.28 - w * 0.21,
  };
}

export function interpolateWeatherDrivingPhysics(
  weather: WeatherState,
  wetness: number
): WeatherDrivingPhysics {
  const base = WEATHER_PHYSICS[weather];
  const w = Math.max(0, Math.min(1, wetness));
  // Blend live wetness smoothly so roads & grip ramp organically during transitions
  const wetGrip = 1.0 - w * 0.38;
  const tireGrip = Math.min(base.tireGrip, wetGrip) * 0.6 + base.tireGrip * 0.4;
  return {
    tireGrip: Number(tireGrip.toFixed(3)),
    brakeFactor: 1.0 - w * 0.32 - (weather === 'haze' ? 0.08 : 0),
    accelTraction: 1.0 - w * 0.16 - (weather === 'haze' ? 0.04 : 0),
    lateralRecovery: 1.0 - w * 0.55 - (weather === 'haze' ? 0.14 : 0),
    topSpeedFactor: base.topSpeedFactor,
    roadWetness: w,
  };
}

// ---------------------------------------------------------------------------
// Vehicle Modification Workshop (車輛改裝工作坊)
// ---------------------------------------------------------------------------

export interface PaintOption {
  id: string;
  name: string;
  hex: number;
  css: string;
  cost: number;
}

export interface RimStyleOption {
  id: WheelRimStyle;
  name: string;
  subtitle: string;
  cost: number;
}

export interface RimColorOption {
  id: string;
  name: string;
  hex: number;
  css: string;
  cost: number;
}

export const WORKSHOP_MAX_UPGRADE_LEVEL = 5;

export const PAINT_OPTIONS: PaintOption[] = [
  { id: 'obsidian', name: '黑曜石極黑', hex: 0x111827, css: '#111827', cost: 250 },
  { id: 'pearl', name: '珍珠鹽田白', hex: 0xf8fafc, css: '#f8fafc', cost: 250 },
  { id: 'crimson', name: '法拉利烈焰紅', hex: 0xdc2626, css: '#dc2626', cost: 300 },
  { id: 'ocean', name: '鹽海湛藍', hex: 0x0284c7, css: '#0284c7', cost: 300 },
  { id: 'sunset', name: '西濱日落橘', hex: 0xea580c, css: '#ea580c', cost: 300 },
  { id: 'emerald', name: '海岸翡翠綠', hex: 0x10b981, css: '#10b981', cost: 300 },
  { id: 'amber_gold', name: '流金沙丘黃', hex: 0xf59e0b, css: '#f59e0b', cost: 350 },
  { id: 'midnight_purple', name: '霓虹午夜紫', hex: 0x7c3aed, css: '#7c3aed', cost: 350 },
  { id: 'titanium', name: '鈦合金霧銀', hex: 0x94a3b8, css: '#94a3b8', cost: 250 },
  { id: 'coral_pink', name: '高跟鞋玫瑰粉', hex: 0xec4899, css: '#ec4899', cost: 350 },
];

export const RIM_STYLE_OPTIONS: RimStyleOption[] = [
  { id: 'classic_5spoke', name: '原廠五輻競技框', subtitle: 'CLASSIC 5-SPOKE', cost: 350 },
  { id: 'mesh_10spoke', name: '十輻雙肋網狀框', subtitle: 'FORGED 10-SPOKE MESH', cost: 500 },
  { id: 'deep_dish', name: '深唇雙片寬體框', subtitle: 'DEEP-DISH STREET', cost: 650 },
  { id: 'aero_turbine', name: '渦輪低風阻扇葉框', subtitle: 'AERO TURBINE PRO', cost: 800 },
];

export const RIM_COLOR_OPTIONS: RimColorOption[] = [
  { id: 'silver', name: '亮銀電鍍', hex: 0xd4d8e0, css: '#d4d8e0', cost: 200 },
  { id: 'matte_black', name: '消光鍛造黑', hex: 0x1e293b, css: '#1e293b', cost: 200 },
  { id: 'bronze_gold', name: '冠軍古銅金', hex: 0xd97706, css: '#d97706', cost: 250 },
  { id: 'ice_blue', name: '極光電鍍藍', hex: 0x38bdf8, css: '#38bdf8', cost: 250 },
  { id: 'race_red', name: '紅唇競速塗裝', hex: 0xef4444, css: '#ef4444', cost: 250 },
];

export const ACCEL_UPGRADE_COSTS = [400, 700, 1050, 1500, 2100];
export const TOPSPEED_UPGRADE_COSTS = [450, 800, 1200, 1750, 2400];
export const HANDLING_UPGRADE_COSTS = [380, 650, 980, 1400, 1950];
export const NITRO_UPGRADE_COSTS = [420, 720, 1100, 1550, 2150];

export interface PaintFinishOption {
  id: PaintFinish;
  name: string;
  subtitle: string;
  cost: number;
}

export const PAINT_FINISH_OPTIONS: PaintFinishOption[] = [
  { id: 'gloss', name: '高透亮面漆', subtitle: 'GLOSS CLEARCOAT', cost: 200 },
  { id: 'metallic', name: '金屬珠光漆', subtitle: 'METALLIC FLAKE', cost: 400 },
  { id: 'matte', name: '極致消光霧漆', subtitle: 'SATIN MATTE', cost: 550 },
];

export interface SpoilerOption {
  id: SpoilerStyle;
  name: string;
  subtitle: string;
  cost: number;
}

export const SPOILER_OPTIONS: SpoilerOption[] = [
  { id: 'none', name: '原廠平整尾廂', subtitle: 'OEM CLEAN', cost: 0 },
  { id: 'lip', name: '碳纖鴨尾擾流板', subtitle: 'CARBON DUCKTAIL LIP', cost: 550 },
  { id: 'gt_wing', name: 'GT 賽道高架大尾翼', subtitle: 'GT CARBON WING', cost: 1150 },
];

export interface NeonOption {
  id: string;
  name: string;
  hex: number | null;
  css: string;
  cost: number;
}

export const NEON_OPTIONS: NeonOption[] = [
  { id: 'off', name: '關閉霓虹', hex: null, css: '#334155', cost: 0 },
  { id: 'cyan', name: '海港電光青', hex: 0x22d3ee, css: '#22d3ee', cost: 450 },
  { id: 'amber', name: '夕陽琥珀橘', hex: 0xf59e0b, css: '#f59e0b', cost: 450 },
  { id: 'rose', name: '霓虹桃紅', hex: 0xf43f5e, css: '#f43f5e', cost: 500 },
  { id: 'emerald', name: '極光翠綠', hex: 0x10b981, css: '#10b981', cost: 500 },
  { id: 'violet', name: '電競紫羅蘭', hex: 0xa855f7, css: '#a855f7', cost: 550 },
  { id: 'white', name: '純白氙氣底燈', hex: 0xf8fafc, css: '#f8fafc', cost: 400 },
];

export interface HornOption {
  id: HornStyle;
  name: string;
  subtitle: string;
  cost: number;
}

export const HORN_OPTIONS: HornOption[] = [
  { id: 'standard', name: '原廠雙音喇叭', subtitle: 'OEM HORN', cost: 0 },
  { id: 'dual_tone', name: '歐系低沉雙頻喇叭', subtitle: 'EURO DUAL TONE', cost: 280 },
  { id: 'sport', name: '超跑高亢競技喇叭', subtitle: 'EXOTIC HIGH PITCH', cost: 420 },
  { id: 'air_horn', name: '重卡氣壓長鳴喇叭', subtitle: 'TRUCK AIR HORN', cost: 600 },
];

export function getBaseSpecsForKind(kind: VehicleKind): {
  maxSpeed: number;
  accel: number;
  turnSpeed: number;
  radius: number;
} {
  switch (kind) {
    case 'sports':
      return { maxSpeed: 54, accel: 30, turnSpeed: 2.35, radius: 1.9 };
    case 'police':
      return { maxSpeed: 48, accel: 27, turnSpeed: 2.25, radius: 1.9 };
    case 'suv':
      return { maxSpeed: 45, accel: 24, turnSpeed: 1.98, radius: 2.05 };
    case 'pickup':
      return { maxSpeed: 38, accel: 20, turnSpeed: 1.85, radius: 2.1 };
    case 'scooter':
      return { maxSpeed: 34, accel: 25, turnSpeed: 3.0, radius: 1.0 };
    case 'boat':
      return { maxSpeed: 36, accel: 19, turnSpeed: 1.72, radius: 2.35 };
    case 'sedan':
    default:
      return { maxSpeed: 42, accel: 22, turnSpeed: 2.05, radius: 1.9 };
  }
}

export function getUpgradeCost(
  stat: 'accel' | 'topSpeed' | 'handling' | 'nitro',
  currentLevel: number
): number | null {
  if (currentLevel >= WORKSHOP_MAX_UPGRADE_LEVEL || currentLevel < 0) return null;
  if (stat === 'accel') return ACCEL_UPGRADE_COSTS[currentLevel];
  if (stat === 'topSpeed') return TOPSPEED_UPGRADE_COSTS[currentLevel];
  if (stat === 'handling') return HANDLING_UPGRADE_COSTS[currentLevel];
  return NITRO_UPGRADE_COSTS[currentLevel];
}

export function computeUpgradedSpecs(
  kind: VehicleKind,
  accelLevel: number,
  topSpeedLevel: number,
  handlingLevel = 0,
  nitroLevel = 0
): {
  maxSpeed: number;
  accel: number;
  turnSpeed: number;
  radius: number;
  nitroDrainMult: number;
  nitroBoostMult: number;
  nitroRegenMult: number;
} {
  const base = getBaseSpecsForKind(kind);
  const clampedAccel = Math.max(0, Math.min(WORKSHOP_MAX_UPGRADE_LEVEL, accelLevel));
  const clampedSpeed = Math.max(0, Math.min(WORKSHOP_MAX_UPGRADE_LEVEL, topSpeedLevel));
  const clampedHandling = Math.max(0, Math.min(WORKSHOP_MAX_UPGRADE_LEVEL, handlingLevel));
  const clampedNitro = Math.max(0, Math.min(WORKSHOP_MAX_UPGRADE_LEVEL, nitroLevel));
  return {
    ...base,
    accel: Number((base.accel * (1 + clampedAccel * 0.12)).toFixed(2)),
    maxSpeed: Number((base.maxSpeed * (1 + clampedSpeed * 0.1)).toFixed(2)),
    turnSpeed: Number((base.turnSpeed * (1 + clampedAccel * 0.02 + clampedHandling * 0.075)).toFixed(3)),
    nitroDrainMult: Number((1 - clampedNitro * 0.11).toFixed(3)),
    nitroBoostMult: Number((1.38 + clampedNitro * 0.045).toFixed(3)),
    nitroRegenMult: Number((1 + clampedNitro * 0.22).toFixed(3)),
  };
}
