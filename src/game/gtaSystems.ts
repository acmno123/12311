// GTA 化開放世界系統與效能剖析純邏輯模組（繁體中文註解）
import {
  GtaFeatureFlags,
  PerfMetricsSnapshot,
  VehicleKind,
  WeatherState,
} from '../types/game';

/** 路燈標準高度：等於 5 台汽車高度 (5 × 1.50m = 7.50m) */
export const STREETLAMP_HEIGHT_M = 7.5;

/** 撞擊紅綠燈造成連桿斷裂與燈箱燈罩四散的門檻時速 (km/h) */
export const HIGH_SPEED_SIGNAL_BREAK_KMH = 100;

export const DEFAULT_GTA_FLAGS: GtaFeatureFlags = {
  trafficAi: true,
  pedestrianLife: true,
  wantedPolice: true,
  missions: true,
  vehicleHandling: true,
  spatialAudio: true,
  visualAtmosphere: true,
};

export function createEmptyPerfMetrics(): PerfMetricsSnapshot {
  return {
    avgFps: 60,
    low1PercentFps: 60,
    p95FrameMs: 16.6,
    updateMs: 0,
    renderMs: 0,
    trafficMs: 0,
    pedsMs: 0,
    streamerMs: 0,
    particlesMs: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
  };
}

/**
 * 零 GC 幀時間剖析器：使用預配置 Float32Array(600) 統計平均 FPS、1% Low FPS 與 p95 幀時間
 */
export class FrameProfiler {
  private readonly capacity = 600;
  private readonly samples = new Float32Array(600);
  private readonly scratch = new Float32Array(600);
  private count = 0;
  private writeIdx = 0;

  private sumUpdateMs = 0;
  private sumRenderMs = 0;
  private sumTrafficMs = 0;
  private sumPedsMs = 0;
  private sumStreamerMs = 0;
  private sumParticlesMs = 0;
  private stageSamples = 0;

  public cachedSnapshot: PerfMetricsSnapshot = createEmptyPerfMetrics();

  public recordFrame(
    frameMs: number,
    updateMs: number,
    renderMs: number,
    trafficMs: number,
    pedsMs: number,
    streamerMs: number,
    particlesMs: number
  ): void {
    const clampedMs = Math.max(0.2, Math.min(250, frameMs));
    this.samples[this.writeIdx] = clampedMs;
    this.writeIdx = (this.writeIdx + 1) % this.capacity;
    if (this.count < this.capacity) this.count++;

    this.sumUpdateMs += updateMs;
    this.sumRenderMs += renderMs;
    this.sumTrafficMs += trafficMs;
    this.sumPedsMs += pedsMs;
    this.sumStreamerMs += streamerMs;
    this.sumParticlesMs += particlesMs;
    this.stageSamples++;
  }

  public computeSnapshot(
    drawCalls: number,
    triangles: number,
    geometries: number,
    textures: number
  ): PerfMetricsSnapshot {
    const n = this.count;
    if (n <= 0) {
      this.cachedSnapshot.drawCalls = drawCalls;
      this.cachedSnapshot.triangles = triangles;
      this.cachedSnapshot.geometries = geometries;
      this.cachedSnapshot.textures = textures;
      return this.cachedSnapshot;
    }

    let sumMs = 0;
    for (let i = 0; i < n; i++) {
      const v = this.samples[i];
      this.scratch[i] = v;
      sumMs += v;
    }
    const view = this.scratch.subarray(0, n);
    view.sort();

    const avgMs = sumMs / n;
    const p95Idx = Math.min(n - 1, Math.floor(n * 0.95));
    const p99Idx = Math.min(n - 1, Math.floor(n * 0.99));
    const p95Ms = view[p95Idx];
    const p99Ms = view[p99Idx];

    const denom = Math.max(1, this.stageSamples);
    this.cachedSnapshot.avgFps = Math.round((1000 / Math.max(1, avgMs)) * 10) / 10;
    this.cachedSnapshot.low1PercentFps = Math.round((1000 / Math.max(1, p99Ms)) * 10) / 10;
    this.cachedSnapshot.p95FrameMs = Math.round(p95Ms * 100) / 100;
    this.cachedSnapshot.updateMs = Math.round((this.sumUpdateMs / denom) * 100) / 100;
    this.cachedSnapshot.renderMs = Math.round((this.sumRenderMs / denom) * 100) / 100;
    this.cachedSnapshot.trafficMs = Math.round((this.sumTrafficMs / denom) * 100) / 100;
    this.cachedSnapshot.pedsMs = Math.round((this.sumPedsMs / denom) * 100) / 100;
    this.cachedSnapshot.streamerMs = Math.round((this.sumStreamerMs / denom) * 100) / 100;
    this.cachedSnapshot.particlesMs = Math.round((this.sumParticlesMs / denom) * 100) / 100;
    this.cachedSnapshot.drawCalls = drawCalls;
    this.cachedSnapshot.triangles = triangles;
    this.cachedSnapshot.geometries = geometries;
    this.cachedSnapshot.textures = textures;

    // 滑動平均每 120 幀平滑重置分段累積，避免數值遲滯過久
    if (this.stageSamples >= 120) {
      this.sumUpdateMs *= 0.5;
      this.sumRenderMs *= 0.5;
      this.sumTrafficMs *= 0.5;
      this.sumPedsMs *= 0.5;
      this.sumStreamerMs *= 0.5;
      this.sumParticlesMs *= 0.5;
      this.stageSamples = Math.floor(this.stageSamples * 0.5);
    }

    return this.cachedSnapshot;
  }
}

export interface GovernorHysteresisState {
  lowFpsDuration: number;
  highFpsDuration: number;
  cooldownRemaining: number;
}

/**
 * 帶遲滯與冷卻的效能調控器判斷：防止畫質階梯在臨界 FPS 來回震盪
 */
export function evaluateGovernorStep(
  state: GovernorHysteresisState,
  fps: number,
  dt: number
): 'step_down' | 'step_up' | 'hold' {
  if (state.cooldownRemaining > 0) {
    state.cooldownRemaining = Math.max(0, state.cooldownRemaining - dt);
    state.lowFpsDuration = 0;
    state.highFpsDuration = 0;
    return 'hold';
  }

  if (fps < 51) {
    state.lowFpsDuration += dt;
    state.highFpsDuration = 0;
    if (state.lowFpsDuration >= 2.2) {
      state.lowFpsDuration = 0;
      state.cooldownRemaining = 4.0;
      return 'step_down';
    }
  } else if (fps >= 57.5) {
    state.highFpsDuration += dt;
    state.lowFpsDuration = Math.max(0, state.lowFpsDuration - dt * 2);
    if (state.highFpsDuration >= 6.0) {
      state.highFpsDuration = 0;
      state.cooldownRemaining = 4.5;
      return 'step_up';
    }
  } else {
    // 遲滯區間 [51, 57.5)：緩慢衰減計時器，不立即切換
    state.lowFpsDuration = Math.max(0, state.lowFpsDuration - dt * 0.5);
    state.highFpsDuration = Math.max(0, state.highFpsDuration - dt * 0.5);
  }
  return 'hold';
}

/**
 * 依時段、區域與天氣計算交通車流密度倍率 (0.32 ~ 1.15)
 */
export function computeTrafficDensityMultiplier(
  worldHour: number,
  district: string,
  weather: WeatherState
): number {
  const h = ((worldHour % 24) + 24) % 24;
  // 深夜 (23:00~05:00) 車流稀少；尖峰白天與傍晚市集較密
  let timeFactor = 0.88;
  if (h >= 23 || h < 5) timeFactor = 0.42;
  else if (h >= 7 && h <= 10) timeFactor = 1.02;
  else if (h >= 16 && h <= 20) timeFactor = 1.08;

  let zoneFactor = 0.9;
  if (district.includes('魚市') || district.includes('市區') || district.includes('街') || district.includes('7-11')) {
    zoneFactor = 1.08;
  } else if (district.includes('港') || district.includes('布新')) {
    zoneFactor = 0.96;
  } else if (district.includes('鹽田') || district.includes('濕地') || district.includes('北門')) {
    zoneFactor = 0.68;
  }

  const weatherFactor = weather === 'thunderstorm' ? 0.78 : weather === 'haze' ? 0.88 : 1.0;
  return Math.max(0.32, Math.min(1.15, timeFactor * zoneFactor * weatherFactor));
}

/**
 * 判斷 NPC 車輛是否遇到玩家車輛阻擋並需煞停禮讓：
 * 當玩家車輛在路人車前方同向車道（或極近橫向切入）且尚未開走時，回傳 true 讓路人車完全停下；
 * 當玩家開走或離開前方走廊後回傳 false 恢復行駛。
 */
export function shouldTrafficYieldToPlayer(
  npcX: number,
  npcZ: number,
  npcDirX: number,
  npcDirZ: number,
  npcHalfLen: number,
  playerX: number,
  playerZ: number,
  playerSpeedMs: number,
  playerInVehicle: boolean,
  playerForwardDotNpc = 0
): boolean {
  if (!playerInVehicle) return false;
  const dx = playerX - npcX;
  const dz = playerZ - npcZ;
  const forward = dx * npcDirX + dz * npcDirZ;
  const lateral = Math.abs(dx * -npcDirZ + dz * npcDirX);

  // 位於後方或超出前瞻偵測距離：不需禮讓
  const stopHorizon = npcHalfLen + 12.5;
  if (forward < 0.8 || forward > stopHorizon) return false;

  // 同車道寬度含緩衝區 (~2.9m)
  if (lateral > 2.9) return false;

  // 若玩家已經朝同一方向高速開離 (> 5.5 m/s 且距車頭大於 8.5m 且與 NPC 同向)，不強制煞死
  if (playerSpeedMs > 5.5 && forward > npcHalfLen + 7.5 && playerForwardDotNpc > 0.6) {
    return false;
  }
  return true;
}

/**
 * 行人遇到玩家車輛時的禮讓 / 避險判斷
 */
export function shouldPedestrianYieldToPlayer(
  pedX: number,
  pedZ: number,
  walkDirX: number,
  walkDirZ: number,
  playerX: number,
  playerZ: number,
  playerSpeedMs: number,
  playerInVehicle: boolean
): 'flee' | 'yield' | 'clear' {
  if (!playerInVehicle) return 'clear';
  const dx = playerX - pedX;
  const dz = playerZ - pedZ;
  const distSq = dx * dx + dz * dz;
  if (distSq > 72) return 'clear';

  const dist = Math.sqrt(distSq);
  if (playerSpeedMs > 7.8 && dist < 7.2) {
    return 'flee';
  }
  const invD = 1 / Math.max(0.01, dist);
  const dot = (dx * walkDirX + dz * walkDirZ) * invD;
  if (dist < 4.9 && (dot > 0.25 || dist < 3.1)) {
    return 'yield';
  }
  return 'clear';
}

export interface PedEnvBehavior {
  activeRatio: number;
  useUmbrella: boolean;
  briskRainWalk: boolean;
  speedMultiplier: number;
}

/**
 * 計算夜間與雨天對行人的密度、撐傘與快走影響
 */
export function computePedestrianEnvironmentFactor(
  worldHour: number,
  rainAmount: number
): PedEnvBehavior {
  const h = ((worldHour % 24) + 24) % 24;
  const isNight = h >= 21 || h < 5.5;
  const isRain = rainAmount > 0.25;
  let activeRatio = 1.0;
  if (isNight) activeRatio *= 0.48;
  if (isRain) activeRatio *= Math.max(0.45, 1.0 - rainAmount * 0.45);
  return {
    activeRatio: Math.max(0.28, Math.min(1.0, activeRatio)),
    useUmbrella: rainAmount > 0.24,
    briskRainWalk: isRain,
    speedMultiplier: isRain ? 1.38 : isNight ? 1.08 : 1.0,
  };
}

/**
 * 警笛都卜勒效應頻率倍率計算：
 * 警車朝聽者高速接近時音調升高，遠離時音調降低（夾限 0.78 ~ 1.28）
 */
export function computeSirenDopplerShift(
  sirenX: number,
  sirenZ: number,
  sirenVx: number,
  sirenVz: number,
  listenerX: number,
  listenerZ: number,
  listenerVx: number,
  listenerVz: number
): number {
  const rx = sirenX - listenerX;
  const rz = sirenZ - listenerZ;
  const dist = Math.hypot(rx, rz);
  if (dist < 0.2) return 1.0;
  const ux = rx / dist;
  const uz = rz / dist;
  // 相對徑向速度（正值表示靠近、負值表示遠離）
  const vApproach = (listenerVx - sirenVx) * ux + (listenerVz - sirenVz) * uz;
  // 遊戲比例音速縮放，讓時速 60~140 km/h 即可聽出清楚的警笛都卜勒感
  const cEff = 145;
  const ratio = cEff / Math.max(60, cEff - Math.max(-75, Math.min(75, vApproach)));
  return Math.max(0.78, Math.min(1.28, ratio));
}

export interface AmbientSoundLevels {
  oceanWaves: number;
  marketChatter: number;
  rainPatter: number;
}

/**
 * 依玩家座標、區域名稱、時段與雨勢計算環境空間音訊混音權重 (0~1)
 */
export function computeAmbientMix(
  playerX: number,
  playerZ: number,
  district: string,
  worldHour: number,
  rainAmount: number
): AmbientSoundLevels {
  const h = ((worldHour % 24) + 24) % 24;
  // 漁港西側海岸線與高跟鞋公園一帶海浪聲較強
  const coastDist = Math.max(0, playerX - -110);
  const oceanWaves = Math.max(0, Math.min(1, 1 - coastDist / 260));

  // 白天至晚間漁市 / 街區人聲
  const marketDist = Math.hypot(playerX - -68, playerZ - -7);
  const isDayMarket = h >= 6 && h <= 21.5;
  const zoneMarketBoost = district.includes('魚市') || district.includes('市區') ? 0.35 : 0;
  const rawMarket = isDayMarket
    ? Math.max(0, 1 - marketDist / 180) * 0.85 + zoneMarketBoost
    : 0.08;
  const marketChatter = Math.max(0, Math.min(1, rawMarket * (1 - rainAmount * 0.5)));

  const rainPatter = Math.max(0, Math.min(1, rainAmount));
  return { oceanWaves, marketChatter, rainPatter };
}

export interface VehiclePhysicsProfile {
  category: 'scooter' | 'car' | 'truck';
  massKg: number;
  accelMult: number;
  brakeMult: number;
  steerResponse: number;
  lateralGripMult: number;
  bodyRollScale: number;
  pitchDiveScale: number;
  wetSlipFactor: number;
}

/**
 * 區分輕型機車、小轎車、貨車三類以上物理手感參數
 */
export function getVehiclePhysicsProfile(kind: VehicleKind): VehiclePhysicsProfile {
  if (kind === 'scooter') {
    return {
      category: 'scooter',
      massKg: 118,
      accelMult: 1.16,
      brakeMult: 1.24,
      steerResponse: 1.38,
      lateralGripMult: 0.94,
      bodyRollScale: 1.85,
      pitchDiveScale: 1.25,
      wetSlipFactor: 1.32,
    };
  }
  if (kind === 'pickup') {
    return {
      category: 'truck',
      massKg: 2380,
      accelMult: 0.82,
      brakeMult: 0.78,
      steerResponse: 0.78,
      lateralGripMult: 0.88,
      bodyRollScale: 1.28,
      pitchDiveScale: 1.15,
      wetSlipFactor: 1.18,
    };
  }
  if (kind === 'suv') {
    return {
      category: 'car',
      massKg: 1860,
      accelMult: 0.93,
      brakeMult: 0.92,
      steerResponse: 0.9,
      lateralGripMult: 0.96,
      bodyRollScale: 1.15,
      pitchDiveScale: 1.05,
      wetSlipFactor: 1.08,
    };
  }
  if (kind === 'sports' || kind === 'police') {
    return {
      category: 'car',
      massKg: 1380,
      accelMult: 1.08,
      brakeMult: 1.12,
      steerResponse: 1.1,
      lateralGripMult: 1.06,
      bodyRollScale: 0.78,
      pitchDiveScale: 0.85,
      wetSlipFactor: 1.02,
    };
  }
  return {
    category: 'car',
    massKg: 1460,
    accelMult: 1.0,
    brakeMult: 1.0,
    steerResponse: 1.0,
    lateralGripMult: 1.0,
    bodyRollScale: 0.95,
    pitchDiveScale: 0.96,
    wetSlipFactor: 1.08,
  };
}

export interface WantedResponsePlan {
  wantedLevel: number;
  maxCruisers: number;
  deployRoadblocks: boolean;
  deployHelicopter: boolean;
  decayRatePerSec: number;
  pursuitAggression: number;
}

/**
 * 依 1-5 星通緝等級決定警力部署規模（警車、路障、直升機與甩開冷卻速率）
 */
export function computeWantedResponsePlan(wantedLevel: number): WantedResponsePlan {
  const lvl = Math.max(0, Math.min(5, Math.floor(wantedLevel)));
  if (lvl === 0) {
    return {
      wantedLevel: 0,
      maxCruisers: 0,
      deployRoadblocks: false,
      deployHelicopter: false,
      decayRatePerSec: 0,
      pursuitAggression: 0,
    };
  }
  return {
    wantedLevel: lvl,
    maxCruisers: lvl === 1 ? 1 : lvl === 2 ? 2 : lvl === 3 ? 3 : lvl === 4 ? 4 : 5,
    deployRoadblocks: lvl >= 3,
    deployHelicopter: lvl >= 4,
    decayRatePerSec: Math.max(0.65, 1.45 - lvl * 0.16),
    pursuitAggression: 0.72 + lvl * 0.14,
  };
}

export type RepeatableJobId = 'delivery_loop' | 'taxi_fare' | 'freight_haul';

export interface RepeatableJobTemplate {
  id: RepeatableJobId;
  title: string;
  pickupLabel: string;
  pickupX: number;
  pickupZ: number;
  dropoffLabel: string;
  dropoffX: number;
  dropoffZ: number;
  pickupTimeSec: number;
  dropoffTimeSec: number;
  rewardCash: number;
  vehicleHint: string;
}

export const REPEATABLE_JOB_LOCATIONS: Array<{
  name: string;
  x: number;
  z: number;
}> = [
  { name: '布袋觀光魚市南門', x: -68, z: 16 },
  { name: '7-ELEVEN 布袋港門市', x: 148, z: 16 },
  { name: '高跟鞋教堂海景公園', x: -790, z: -240 },
  { name: '布袋嘉應廟廣場', x: 560, z: -195 },
  { name: '台17線洲南鹽場路口', x: 1056, z: -720 },
  { name: '布袋商港旅客中心', x: -1480, z: 320 },
  { name: '好美里 3D 彩繪村口', x: -1520, z: 4380 },
  { name: '台南北門井仔腳鹽田', x: -1720, z: 13040 },
];

export function generateRepeatableJob(
  id: RepeatableJobId,
  seedIdx: number
): RepeatableJobTemplate {
  const n = REPEATABLE_JOB_LOCATIONS.length;
  const pickA = REPEATABLE_JOB_LOCATIONS[Math.abs(seedIdx) % n];
  const pickB = REPEATABLE_JOB_LOCATIONS[(Math.abs(seedIdx) + 3) % n];
  const dist = Math.hypot(pickB.x - pickA.x, pickB.z - pickA.z);
  const baseReward = Math.round(dist * 0.65);

  if (id === 'delivery_loop') {
    return {
      id,
      title: '外送快遞 · 蚵仔煎急件',
      pickupLabel: pickA.name,
      pickupX: pickA.x,
      pickupZ: pickA.z,
      dropoffLabel: pickB.name,
      dropoffX: pickB.x,
      dropoffZ: pickB.z,
      pickupTimeSec: 65,
      dropoffTimeSec: Math.max(65, Math.round(dist * 0.14) + 38),
      rewardCash: Math.max(550, Math.min(2400, baseReward + 320)),
      vehicleHint: '建議駕駛輕型機車穿街送餐',
    };
  }
  if (id === 'taxi_fare') {
    return {
      id,
      title: '計程車載客 · 沿海接駁',
      pickupLabel: pickA.name,
      pickupX: pickA.x,
      pickupZ: pickA.z,
      dropoffLabel: pickB.name,
      dropoffX: pickB.x,
      dropoffZ: pickB.z,
      pickupTimeSec: 70,
      dropoffTimeSec: Math.max(70, Math.round(dist * 0.13) + 42),
      rewardCash: Math.max(680, Math.min(2800, baseReward + 420)),
      vehicleHint: '需駕駛四輪汽車載送乘客',
    };
  }
  return {
    id,
    title: '貨運運輸 · 漁港冷凍鮮貨',
    pickupLabel: '布袋商港貨櫃碼頭',
    pickupX: -1480,
    pickupZ: 320,
    dropoffLabel: pickB.name,
    dropoffX: pickB.x,
    dropoffZ: pickB.z,
    pickupTimeSec: 75,
    dropoffTimeSec: Math.max(80, Math.round(dist * 0.16) + 50),
    rewardCash: Math.max(920, Math.min(3400, baseReward + 680)),
    vehicleHint: '建議駕駛貨卡／休旅穩定運貨',
  };
}
