import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TimeOfDay, WeatherState } from '../../../src/types/game';

/**
 * Babylon.js adapter for src/game/skyCycle.ts.
 * Reuses the exact 12 keyframe palettes (0-24h), smoothstep interpolation, and WeatherDirector
 * state machine without importing Three.js so the scoped Babylon bundle stays pure.
 */

export interface BabylonSkyFrame {
  sunPos: Vector3;
  sunColor: Color3;
  sunIntensity: number;
  hemiSky: Color3;
  hemiGround: Color3;
  hemiIntensity: number;
  fogColor: Color3;
  fogDensity: number;
  domeTop: Color3;
  domeHorizon: Color3;
  waterBase: Color3;
  waterSun: Color3;
  waterDeep: Color3;
  waterShallow: Color3;
  lampEmissive: number;
  signEmissive: number;
  bloomWeight: number;
}

export interface WeatherLevels {
  cloud: number;
  rain: number;
  storm: number;
  haze: number;
  wetness: number;
}

interface PaletteDef {
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fog: number;
  fogDensity: number;
  domeTop: number;
  waterBase: number;
  waterSun: number;
  waterDeep: number;
  waterShallow: number;
  lamp: number;
  sign: number;
  bloom: number;
}

const KEYS_DEF: Array<{ hour: number; p: PaletteDef }> = [
  {
    hour: 0,
    p: {
      sunColor: 0x7c9ad8, sunIntensity: 0.85, sunPos: [-80, 90, -50],
      hemiSky: 0x263b68, hemiGround: 0x0f172a, hemiIntensity: 0.65,
      fog: 0x0b1529, fogDensity: 0.00102, domeTop: 0x060b18,
      waterBase: 0x062438, waterSun: 0x88b4f0, waterDeep: 0x041626, waterShallow: 0x0a3b52,
      lamp: 2.2, sign: 1.15, bloom: 0.42,
    },
  },
  {
    hour: 5,
    p: {
      sunColor: 0x7c9ad8, sunIntensity: 0.85, sunPos: [-80, 90, -50],
      hemiSky: 0x263b68, hemiGround: 0x0f172a, hemiIntensity: 0.65,
      fog: 0x0b1529, fogDensity: 0.00102, domeTop: 0x060b18,
      waterBase: 0x062438, waterSun: 0x88b4f0, waterDeep: 0x041626, waterShallow: 0x0a3b52,
      lamp: 2.2, sign: 1.15, bloom: 0.42,
    },
  },
  {
    hour: 5.8,
    p: {
      sunColor: 0xffb37a, sunIntensity: 1.25, sunPos: [155, 22, -40],
      hemiSky: 0x7691b8, hemiGround: 0x262220, hemiIntensity: 0.72,
      fog: 0x9b7970, fogDensity: 0.00095, domeTop: 0x354b6e,
      waterBase: 0x09384e, waterSun: 0xffc490, waterDeep: 0x052034, waterShallow: 0x146572,
      lamp: 1.5, sign: 0.65, bloom: 0.34,
    },
  },
  {
    hour: 6.8,
    p: {
      sunColor: 0xffcf9a, sunIntensity: 1.82, sunPos: [145, 45, -40],
      hemiSky: 0xaad0ed, hemiGround: 0x413a32, hemiIntensity: 0.82,
      fog: 0xcca894, fogDensity: 0.0008, domeTop: 0x477cb3,
      waterBase: 0x0c4f69, waterSun: 0xffd7ab, waterDeep: 0x072f46, waterShallow: 0x198591,
      lamp: 0, sign: 0.25, bloom: 0.22,
    },
  },
  {
    hour: 8.5,
    p: {
      sunColor: 0xfff1d6, sunIntensity: 2.1, sunPos: [110, 90, -30],
      hemiSky: 0x9bd2f8, hemiGround: 0x4a5248, hemiIntensity: 0.85,
      fog: 0x9fd3ef, fogDensity: 0.0006, domeTop: 0x3888cc,
      waterBase: 0x0a5e8a, waterSun: 0xfff8e6, waterDeep: 0x083e63, waterShallow: 0x16a3a8,
      lamp: 0, sign: 0.12, bloom: 0.15,
    },
  },
  {
    hour: 12.5,
    p: {
      sunColor: 0xfff6e5, sunIntensity: 2.15, sunPos: [70, 125, 60],
      hemiSky: 0x9bd2f8, hemiGround: 0x4a5248, hemiIntensity: 0.85,
      fog: 0x99cef0, fogDensity: 0.00056, domeTop: 0x2e7fc9,
      waterBase: 0x0a5e8a, waterSun: 0xfff8e6, waterDeep: 0x083e63, waterShallow: 0x16a3a8,
      lamp: 0, sign: 0.08, bloom: 0.14,
    },
  },
  {
    hour: 16,
    p: {
      sunColor: 0xffe3b8, sunIntensity: 1.9, sunPos: [-40, 110, 70],
      hemiSky: 0x9ccbe9, hemiGround: 0x4a4a3e, hemiIntensity: 0.82,
      fog: 0x9ecbe6, fogDensity: 0.00062, domeTop: 0x3f84bd,
      waterBase: 0x0a5e8a, waterSun: 0xffe2b0, waterDeep: 0x083e63, waterShallow: 0x16a3a8,
      lamp: 0, sign: 0.12, bloom: 0.15,
    },
  },
  {
    hour: 17.5,
    p: {
      sunColor: 0xffc78a, sunIntensity: 1.85, sunPos: [-110, 62, 76],
      hemiSky: 0x90b6da, hemiGround: 0x423830, hemiIntensity: 0.8,
      fog: 0xbd9478, fogDensity: 0.00074, domeTop: 0x416ea2,
      waterBase: 0x0b4c68, waterSun: 0xffd29a, waterDeep: 0x072f46, waterShallow: 0x148290,
      lamp: 0, sign: 0.22, bloom: 0.18,
    },
  },
  {
    hour: 18,
    p: {
      sunColor: 0xffb56b, sunIntensity: 2.08, sunPos: [-140, 48, 80],
      hemiSky: 0x88b0d8, hemiGround: 0x3a322c, hemiIntensity: 0.78,
      fog: 0xc98468, fogDensity: 0.00082, domeTop: 0x365585,
      waterBase: 0x0b435c, waterSun: 0xffcb8c, waterDeep: 0x072b42, waterShallow: 0x137d8c,
      lamp: 0.95, sign: 0.45, bloom: 0.25,
    },
  },
  {
    hour: 19.4,
    p: {
      sunColor: 0xd98a7a, sunIntensity: 1.1, sunPos: [-140, 30, 60],
      hemiSky: 0x6f86b0, hemiGround: 0x2f2a2a, hemiIntensity: 0.6,
      fog: 0x7d6478, fogDensity: 0.00095, domeTop: 0x1f2847,
      waterBase: 0x0a3350, waterSun: 0xe89a8a, waterDeep: 0x061a2e, waterShallow: 0x135870,
      lamp: 1.85, sign: 0.92, bloom: 0.34,
    },
  },
  {
    hour: 20.6,
    p: {
      sunColor: 0x7c9ad8, sunIntensity: 0.85, sunPos: [-80, 90, -50],
      hemiSky: 0x263b68, hemiGround: 0x0f172a, hemiIntensity: 0.65,
      fog: 0x0b1529, fogDensity: 0.00102, domeTop: 0x060b18,
      waterBase: 0x062438, waterSun: 0x88b4f0, waterDeep: 0x041626, waterShallow: 0x0a3b52,
      lamp: 2.2, sign: 1.15, bloom: 0.42,
    },
  },
  {
    hour: 24,
    p: {
      sunColor: 0x7c9ad8, sunIntensity: 0.85, sunPos: [-80, 90, -50],
      hemiSky: 0x263b68, hemiGround: 0x0f172a, hemiIntensity: 0.65,
      fog: 0x0b1529, fogDensity: 0.00102, domeTop: 0x060b18,
      waterBase: 0x062438, waterSun: 0x88b4f0, waterDeep: 0x041626, waterShallow: 0x0a3b52,
      lamp: 2.2, sign: 1.15, bloom: 0.42,
    },
  },
];

function hexToColor3(hex: number): Color3 {
  return Color3.FromHexString(`#${hex.toString(16).padStart(6, '0')}`);
}

const KEYS = KEYS_DEF.map(({ hour, p }) => ({
  hour,
  sunPos: new Vector3(...p.sunPos),
  sunColor: hexToColor3(p.sunColor),
  sunIntensity: p.sunIntensity,
  hemiSky: hexToColor3(p.hemiSky),
  hemiGround: hexToColor3(p.hemiGround),
  hemiIntensity: p.hemiIntensity,
  fog: hexToColor3(p.fog),
  fogDensity: p.fogDensity,
  domeTop: hexToColor3(p.domeTop),
  waterBase: hexToColor3(p.waterBase),
  waterSun: hexToColor3(p.waterSun),
  waterDeep: hexToColor3(p.waterDeep),
  waterShallow: hexToColor3(p.waterShallow),
  lamp: p.lamp,
  sign: p.sign,
  bloom: p.bloom,
}));

const GREY = hexToColor3(0x6b737c);
const HAZE_FOG = hexToColor3(0x9a9384);
const HAZE_SKY = hexToColor3(0xaba393);
const WHITE = new Color3(1, 1, 1);
const DARK_WATER = hexToColor3(0x0a1a24);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function createBabylonSkyFrame(): BabylonSkyFrame {
  return {
    sunPos: new Vector3(),
    sunColor: new Color3(),
    sunIntensity: 1,
    hemiSky: new Color3(),
    hemiGround: new Color3(),
    hemiIntensity: 1,
    fogColor: new Color3(),
    fogDensity: 0.0008,
    domeTop: new Color3(),
    domeHorizon: new Color3(),
    waterBase: new Color3(),
    waterSun: new Color3(),
    waterDeep: new Color3(),
    waterShallow: new Color3(),
    lampEmissive: 1,
    signEmissive: 0.5,
    bloomWeight: 0.2,
  };
}

export function sampleBabylonSky(
  out: BabylonSkyFrame,
  hourRaw: number,
  w: WeatherLevels,
  flash: number
): void {
  const hour = ((hourRaw % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && hour >= KEYS[i + 1].hour) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const span = Math.max(1e-6, b.hour - a.hour);
  const t = clamp((hour - a.hour) / span, 0, 1);
  const e = t * t * (3 - 2 * t);

  Vector3.LerpToRef(a.sunPos, b.sunPos, e, out.sunPos);
  Color3.LerpToRef(a.sunColor, b.sunColor, e, out.sunColor);
  const baseSun = lerp(a.sunIntensity, b.sunIntensity, e);
  Color3.LerpToRef(a.hemiSky, b.hemiSky, e, out.hemiSky);
  Color3.LerpToRef(a.hemiGround, b.hemiGround, e, out.hemiGround);
  const baseHemi = lerp(a.hemiIntensity, b.hemiIntensity, e);
  Color3.LerpToRef(a.fog, b.fog, e, out.fogColor);
  const baseFog = lerp(a.fogDensity, b.fogDensity, e);
  Color3.LerpToRef(a.domeTop, b.domeTop, e, out.domeTop);
  Color3.LerpToRef(a.waterBase, b.waterBase, e, out.waterBase);
  Color3.LerpToRef(a.waterSun, b.waterSun, e, out.waterSun);
  Color3.LerpToRef(a.waterDeep, b.waterDeep, e, out.waterDeep);
  Color3.LerpToRef(a.waterShallow, b.waterShallow, e, out.waterShallow);
  const baseBloom = lerp(a.bloom, b.bloom, e);
  out.lampEmissive = lerp(a.lamp, b.lamp, e);
  out.signEmissive = lerp(a.sign, b.sign, e);

  const { cloud: c, rain: r, storm: s, haze: h } = w;
  const desat = Math.min(0.76, 0.28 * c + 0.36 * r + 0.44 * s + 0.35 * h);

  out.sunIntensity = Math.max(0.22, baseSun * (1 - 0.34 * c - 0.42 * r - 0.56 * s - 0.38 * h));
  out.hemiIntensity = Math.max(0.25, baseHemi * (1 - 0.04 * c - 0.16 * r - 0.26 * s - 0.1 * h)) + flash * 1.15;
  out.fogDensity = baseFog * (1 + 0.72 * c + 1.05 * r + 1.45 * s + 3.6 * h);
  out.bloomWeight = baseBloom * (1 - 0.45 * Math.max(r, s) - 0.2 * h);

  Color3.LerpToRef(out.sunColor, GREY, desat * 0.55, out.sunColor);
  Color3.LerpToRef(out.hemiSky, GREY, desat * 0.45, out.hemiSky);
  Color3.LerpToRef(out.fogColor, GREY, Math.min(0.8, desat * 0.9), out.fogColor);
  if (h > 0.01) {
    Color3.LerpToRef(out.fogColor, HAZE_FOG, Math.min(0.72, h * 0.72), out.fogColor);
    Color3.LerpToRef(out.hemiSky, HAZE_SKY, Math.min(0.5, h * 0.5), out.hemiSky);
    Color3.LerpToRef(out.sunColor, HAZE_SKY, Math.min(0.45, h * 0.45), out.sunColor);
  }
  if (flash > 0) {
    Color3.LerpToRef(out.fogColor, WHITE, flash * 0.38, out.fogColor);
  }
  out.domeHorizon.copyFrom(out.fogColor);
  Color3.LerpToRef(out.waterBase, DARK_WATER, Math.min(0.55, 0.34 * s + 0.14 * r + 0.1 * h), out.waterBase);
  Color3.LerpToRef(out.waterSun, GREY, desat * 0.35, out.waterSun);
}

export function hourForPreset(tod: TimeOfDay): number {
  if (tod === 'noon') return 12.5;
  if (tod === 'night') return 22;
  return 18;
}

export function presetForHour(hourRaw: number): TimeOfDay {
  const h = ((hourRaw % 24) + 24) % 24;
  if (h < 5.5 || h >= 20) return 'night';
  if (h >= 8 && h < 16.5) return 'noon';
  return 'sunset';
}

export const WEATHER_LABEL: Record<WeatherState, string> = {
  clear: '晴朗',
  overcast: '多雲時陰',
  thunderstorm: '雷陣雨',
  haze: '霧霾',
};

const WEATHER_TARGET: Record<WeatherState, WeatherLevels> = {
  clear: { cloud: 0, rain: 0, storm: 0, haze: 0, wetness: 0 },
  overcast: { cloud: 0.85, rain: 0, storm: 0, haze: 0.15, wetness: 0.14 },
  thunderstorm: { cloud: 1, rain: 1, storm: 1, haze: 0.18, wetness: 1 },
  haze: { cloud: 0.35, rain: 0, storm: 0, haze: 1, wetness: 0.04 },
};

export class BabylonWeatherDirector {
  state: WeatherState = 'clear';
  readonly levels: WeatherLevels = { cloud: 0, rain: 0, storm: 0, haze: 0, wetness: 0 };
  flash = 0;
  private target: WeatherLevels = { ...WEATHER_TARGET.clear };
  private thunderTimer = 7;

  force(next: WeatherState): void {
    this.state = next;
    this.target = WEATHER_TARGET[next];
    this.levels.cloud += (this.target.cloud - this.levels.cloud) * 0.85;
    this.levels.rain += (this.target.rain - this.levels.rain) * 0.85;
    this.levels.storm += (this.target.storm - this.levels.storm) * 0.85;
    this.levels.haze += (this.target.haze - this.levels.haze) * 0.85;
    this.levels.wetness += (this.target.wetness - this.levels.wetness) * 0.85;
    if (next === 'thunderstorm') {
      this.flash = 0.85;
      this.thunderTimer = 6;
    }
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-1.2 * dt);
    const wetRate = this.target.wetness > this.levels.wetness ? 0.9 : 0.4;
    const kw = 1 - Math.exp(-wetRate * dt);
    this.levels.cloud += (this.target.cloud - this.levels.cloud) * k;
    this.levels.rain += (this.target.rain - this.levels.rain) * k;
    this.levels.storm += (this.target.storm - this.levels.storm) * k;
    this.levels.haze += (this.target.haze - this.levels.haze) * k;
    this.levels.wetness += (this.target.wetness - this.levels.wetness) * kw;

    if (this.state === 'thunderstorm' && this.levels.storm > 0.35) {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.flash = 1;
        this.thunderTimer = 6 + Math.random() * 7;
      }
    }
    this.flash = Math.max(0, this.flash - dt * 3.5);
  }
}
