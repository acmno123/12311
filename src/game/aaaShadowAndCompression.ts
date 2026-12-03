import * as THREE from 'three';
import { AaaQualityPreset } from '../types/game';

export type ShadowLodTier = 'dynamic' | 'baked';
export type SsaoQualityTier = 'high' | 'medium' | 'low' | 'off';
export type CompressedTextureCodec = 'astc' | 'etc2' | 's3tc' | 'none';

export interface ShadowLodThresholds {
  vehicleDynamicDist: number;
  humanDynamicDist: number;
  propDynamicDist: number;
}

export interface AdaptiveSsaoSettings {
  tier: SsaoQualityTier;
  resolutionScale: number;
  kernelRadius: number;
  minDistance: number;
  maxDistance: number;
}

export interface Webgl2CompressionSupport {
  astc: boolean;
  etc2: boolean;
  s3tc: boolean;
  s3tcSrgb: boolean;
  recommended: CompressedTextureCodec;
}

export interface MaterialCompressionReport {
  codec: CompressedTextureCodec;
  codecLabel: string;
  materialsScanned: number;
  materialsOptimized: number;
  texturesCompressed: number;
  rawBytesBefore: number;
  compressedBytesAfter: number;
  memorySavedBytes: number;
  memorySavedMb: number;
}

export function getShadowLodThresholds(
  preset: AaaQualityPreset,
  visRangeScale = 1
): ShadowLodThresholds {
  const scale = Math.max(0.55, Math.min(1.15, visRangeScale));
  const baseVehicle = preset === 'ultra' ? 112 : preset === 'high' ? 84 : 52;
  const baseHuman = preset === 'ultra' ? 76 : preset === 'high' ? 56 : 36;
  const baseProp = preset === 'ultra' ? 148 : preset === 'high' ? 112 : 76;
  return {
    vehicleDynamicDist: Math.round(baseVehicle * scale),
    humanDynamicDist: Math.round(baseHuman * scale),
    propDynamicDist: Math.round(baseProp * scale),
  };
}

export function evaluateShadowLodTier(
  distSq: number,
  maxDynamicDist: number
): ShadowLodTier {
  return distSq <= maxDynamicDist * maxDynamicDist ? 'dynamic' : 'baked';
}

export function evaluateAdaptiveSsaoTier(
  preset: AaaQualityPreset,
  isSoftwareGl: boolean,
  ssaoEnabled: boolean,
  nearestFocusDist: number,
  speedKmh: number,
  fps: number
): AdaptiveSsaoSettings {
  if (isSoftwareGl || !ssaoEnabled || preset === 'standard') {
    return {
      tier: 'off',
      resolutionScale: 0,
      kernelRadius: 0,
      minDistance: 0.0001,
      maxDistance: 0.0014,
    };
  }

  // Lower SSAO quality smoothly when camera/subject distance increases, speed is high, or FPS drops
  // Note: cameraNear = 0.65, cameraFar = 2800 -> 1m linear depth delta ≈ 0.000357
  if (fps < 46 || nearestFocusDist > 96 || speedKmh > 135) {
    return {
      tier: 'low',
      resolutionScale: 0.36,
      kernelRadius: 1.35,
      minDistance: 0.0001,
      maxDistance: 0.0014,
    };
  }

  if (fps < 54 || nearestFocusDist > 44 || speedKmh > 68) {
    return {
      tier: 'medium',
      resolutionScale: 0.56,
      kernelRadius: 1.85,
      minDistance: 0.00007,
      maxDistance: 0.0018,
    };
  }

  return {
    tier: 'high',
    resolutionScale: preset === 'ultra' ? 0.9 : 0.78,
    kernelRadius: preset === 'ultra' ? 2.8 : 2.3,
    minDistance: 0.00005,
    maxDistance: 0.0022,
  };
}

export function detectWebgl2CompressionSupport(
  gl: WebGL2RenderingContext | null | undefined
): Webgl2CompressionSupport {
  if (!gl || typeof gl.getExtension !== 'function') {
    return {
      astc: false,
      etc2: false,
      s3tc: false,
      s3tcSrgb: false,
      recommended: 'none',
    };
  }
  const astc = Boolean(gl.getExtension('WEBGL_compressed_texture_astc'));
  const etc2 = Boolean(gl.getExtension('WEBGL_compressed_texture_etc'));
  const s3tc = Boolean(gl.getExtension('WEBGL_compressed_texture_s3tc'));
  const s3tcSrgb = Boolean(gl.getExtension('WEBGL_compressed_texture_s3tc_srgb'));

  // Prefer ETC2 (exact 4:1 EAC alpha + crisp RGB), then ASTC 4x4, then Desktop S3TC DXT5
  const recommended: CompressedTextureCodec = etc2
    ? 'etc2'
    : astc
      ? 'astc'
      : s3tc
        ? 's3tc'
        : 'none';

  return { astc, etc2, s3tc, s3tcSrgb, recommended };
}

function rgbTo565(r: number, g: number, b: number): number {
  return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
}

function rgb565ToRgb(c: number): [number, number, number] {
  const r5 = (c >> 11) & 31;
  const g6 = (c >> 5) & 63;
  const b5 = c & 31;
  return [
    (r5 << 3) | (r5 >> 2),
    (g6 << 2) | (g6 >> 4),
    (b5 << 3) | (b5 >> 2),
  ];
}

/**
 * Pure TypeScript BC3 / S3TC DXT5 encoder (16 bytes per 4x4 RGBA block = 4:1 compression).
 */
export function encodeBlockRgbaToDxt5(
  rgba: Uint8Array,
  width: number,
  height: number
): Uint8Array {
  const bxCount = Math.max(1, Math.ceil(width / 4));
  const byCount = Math.max(1, Math.ceil(height / 4));
  const out = new Uint8Array(bxCount * byCount * 16);

  const blockR = new Uint8Array(16);
  const blockG = new Uint8Array(16);
  const blockB = new Uint8Array(16);
  const blockA = new Uint8Array(16);
  const paletteR = new Int32Array(4);
  const paletteG = new Int32Array(4);
  const paletteB = new Int32Array(4);
  const alphaTable = new Int32Array(8);

  let outOff = 0;
  for (let by = 0; by < byCount; by++) {
    for (let bx = 0; bx < bxCount; bx++) {
      let minA = 255;
      let maxA = 0;
      let minLum = 1e9;
      let maxLum = -1;
      let minIdx = 0;
      let maxIdx = 0;

      for (let py = 0; py < 4; py++) {
        const sy = Math.min(height - 1, by * 4 + py);
        for (let px = 0; px < 4; px++) {
          const sx = Math.min(width - 1, bx * 4 + px);
          const src = (sy * width + sx) * 4;
          const i = py * 4 + px;
          const r = rgba[src];
          const g = rgba[src + 1];
          const b = rgba[src + 2];
          const a = rgba[src + 3];
          blockR[i] = r;
          blockG[i] = g;
          blockB[i] = b;
          blockA[i] = a;
          if (a < minA) minA = a;
          if (a > maxA) maxA = a;
          const lum = r * 77 + g * 150 + b * 29;
          if (lum < minLum) {
            minLum = lum;
            minIdx = i;
          }
          if (lum > maxLum) {
            maxLum = lum;
            maxIdx = i;
          }
        }
      }

      // 1. Alpha block (8 bytes): alpha0 > alpha1 -> 8-step ramp
      if (maxA === minA) {
        out[outOff] = maxA;
        out[outOff + 1] = maxA;
        out[outOff + 2] = 0;
        out[outOff + 3] = 0;
        out[outOff + 4] = 0;
        out[outOff + 5] = 0;
        out[outOff + 6] = 0;
        out[outOff + 7] = 0;
      } else {
        out[outOff] = maxA;
        out[outOff + 1] = minA;
        alphaTable[0] = maxA;
        alphaTable[1] = minA;
        for (let k = 1; k <= 6; k++) {
          alphaTable[k + 1] = Math.round(((7 - k) * maxA + k * minA) / 7);
        }
        let bitsLo = 0;
        let bitsHi = 0;
        for (let i = 0; i < 16; i++) {
          const a = blockA[i];
          let bestIdx = 0;
          let bestErr = 9999;
          for (let k = 0; k < 8; k++) {
            const err = Math.abs(a - alphaTable[k]);
            if (err < bestErr) {
              bestErr = err;
              bestIdx = k;
            }
          }
          const bitPos = i * 3;
          if (bitPos < 24) {
            bitsLo |= bestIdx << bitPos;
          } else {
            bitsHi |= bestIdx << (bitPos - 24);
          }
        }
        out[outOff + 2] = bitsLo & 0xff;
        out[outOff + 3] = (bitsLo >> 8) & 0xff;
        out[outOff + 4] = (bitsLo >> 16) & 0xff;
        out[outOff + 5] = bitsHi & 0xff;
        out[outOff + 6] = (bitsHi >> 8) & 0xff;
        out[outOff + 7] = (bitsHi >> 16) & 0xff;
      }

      // 2. Color block (8 bytes): c0 > c1 4-color interpolation
      let c0 = rgbTo565(blockR[maxIdx], blockG[maxIdx], blockB[maxIdx]);
      let c1 = rgbTo565(blockR[minIdx], blockG[minIdx], blockB[minIdx]);
      if (c0 < c1) {
        const tmp = c0;
        c0 = c1;
        c1 = tmp;
      } else if (c0 === c1 && c0 > 0) {
        c1 = c0 - 1;
      }

      const [r0, g0, b0] = rgb565ToRgb(c0);
      const [r1, g1, b1] = rgb565ToRgb(c1);
      paletteR[0] = r0;
      paletteG[0] = g0;
      paletteB[0] = b0;
      paletteR[1] = r1;
      paletteG[1] = g1;
      paletteB[1] = b1;
      if (c0 > c1) {
        paletteR[2] = Math.round((2 * r0 + r1) / 3);
        paletteG[2] = Math.round((2 * g0 + g1) / 3);
        paletteB[2] = Math.round((2 * b0 + b1) / 3);
        paletteR[3] = Math.round((r0 + 2 * r1) / 3);
        paletteG[3] = Math.round((g0 + 2 * g1) / 3);
        paletteB[3] = Math.round((b0 + 2 * b1) / 3);
      } else {
        paletteR[2] = (r0 + r1) >> 1;
        paletteG[2] = (g0 + g1) >> 1;
        paletteB[2] = (b0 + b1) >> 1;
        paletteR[3] = 0;
        paletteG[3] = 0;
        paletteB[3] = 0;
      }

      out[outOff + 8] = c0 & 0xff;
      out[outOff + 9] = (c0 >> 8) & 0xff;
      out[outOff + 10] = c1 & 0xff;
      out[outOff + 11] = (c1 >> 8) & 0xff;

      let cBits = 0;
      for (let i = 0; i < 16; i++) {
        const r = blockR[i];
        const g = blockG[i];
        const b = blockB[i];
        let best = 0;
        let bestDist = 1e9;
        const limit = c0 > c1 ? 4 : 3;
        for (let k = 0; k < limit; k++) {
          const dr = r - paletteR[k];
          const dg = g - paletteG[k];
          const db = b - paletteB[k];
          const d = dr * dr + dg * dg + db * db;
          if (d < bestDist) {
            bestDist = d;
            best = k;
          }
        }
        cBits |= best << (i * 2);
      }

      out[outOff + 12] = cBits & 0xff;
      out[outOff + 13] = (cBits >> 8) & 0xff;
      out[outOff + 14] = (cBits >> 16) & 0xff;
      out[outOff + 15] = (cBits >> 24) & 0xff;

      outOff += 16;
    }
  }
  return out;
}

const ETC_MODIFIERS = [
  [2, 8, -2, -8],
  [5, 17, -5, -17],
  [9, 29, -9, -29],
  [13, 42, -13, -42],
  [18, 60, -18, -60],
  [24, 80, -24, -80],
  [33, 106, -33, -106],
  [47, 183, -47, -183],
] as const;

const EAC_TABLE_3 = [-2, -5, -8, -13, 1, 4, 7, 12] as const;

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/**
 * Pure TypeScript WebGL2 ETC2 RGBA8_EAC encoder (16 bytes per 4x4 RGBA block = 4:1 compression).
 * Conforms strictly to OpenGL ES 3.0 Appendix C.2 (EAC Alpha + ETC1 Individual 2-Subblock Mode).
 */
export function encodeBlockRgbaToEtc2(
  rgba: Uint8Array,
  width: number,
  height: number
): Uint8Array {
  const bxCount = Math.max(1, Math.ceil(width / 4));
  const byCount = Math.max(1, Math.ceil(height / 4));
  const out = new Uint8Array(bxCount * byCount * 16);

  // ETC/EAC addresses texels in column-major order: idx = px * 4 + py
  const colR = new Uint8Array(16);
  const colG = new Uint8Array(16);
  const colB = new Uint8Array(16);
  const colA = new Uint8Array(16);

  let outOff = 0;
  for (let by = 0; by < byCount; by++) {
    for (let bx = 0; bx < bxCount; bx++) {
      let minA = 255;
      let maxA = 0;
      for (let px = 0; px < 4; px++) {
        const sx = Math.min(width - 1, bx * 4 + px);
        for (let py = 0; py < 4; py++) {
          const sy = Math.min(height - 1, by * 4 + py);
          const src = (sy * width + sx) * 4;
          const idx = px * 4 + py;
          colR[idx] = rgba[src];
          colG[idx] = rgba[src + 1];
          colB[idx] = rgba[src + 2];
          const a = rgba[src + 3];
          colA[idx] = a;
          if (a < minA) minA = a;
          if (a > maxA) maxA = a;
        }
      }

      // 1. EAC Alpha block (8 bytes big-endian)
      if (maxA === minA) {
        out[outOff] = maxA;
        out[outOff + 1] = 0x0d; // multiplier 0, table 13 -> delta 0
        out[outOff + 2] = 0;
        out[outOff + 3] = 0;
        out[outOff + 4] = 0;
        out[outOff + 5] = 0;
        out[outOff + 6] = 0;
        out[outOff + 7] = 0;
      } else {
        const baseA = Math.round((minA + maxA) * 0.5);
        const mult = Math.max(1, Math.min(15, Math.ceil((maxA - minA) / 22)));
        out[outOff] = baseA;
        out[outOff + 1] = (mult << 4) | 3; // table 3
        let alphaHi = 0; // top 24 bits (indices 0..7)
        let alphaLo = 0; // bottom 24 bits (indices 8..15)
        for (let i = 0; i < 16; i++) {
          const target = colA[i];
          let bestIdx = 4;
          let bestErr = 9999;
          for (let k = 0; k < 8; k++) {
            const candidate = clampByte(baseA + EAC_TABLE_3[k] * mult);
            const err = Math.abs(target - candidate);
            if (err < bestErr) {
              bestErr = err;
              bestIdx = k;
            }
          }
          if (i < 8) {
            alphaHi = (alphaHi << 3) | bestIdx;
          } else {
            alphaLo = (alphaLo << 3) | bestIdx;
          }
        }
        out[outOff + 2] = (alphaHi >>> 16) & 0xff;
        out[outOff + 3] = (alphaHi >>> 8) & 0xff;
        out[outOff + 4] = alphaHi & 0xff;
        out[outOff + 5] = (alphaLo >>> 16) & 0xff;
        out[outOff + 6] = (alphaLo >>> 8) & 0xff;
        out[outOff + 7] = alphaLo & 0xff;
      }

      // 2. ETC2 RGB Individual Mode (flip = 1: top 4x2 subblock 0, bottom 4x2 subblock 1)
      let r1 = 0, g1 = 0, b1 = 0;
      let r2 = 0, g2 = 0, b2 = 0;
      for (let px = 0; px < 4; px++) {
        for (let py = 0; py < 2; py++) {
          const i = px * 4 + py;
          r1 += colR[i];
          g1 += colG[i];
          b1 += colB[i];
        }
        for (let py = 2; py < 4; py++) {
          const i = px * 4 + py;
          r2 += colR[i];
          g2 += colG[i];
          b2 += colB[i];
        }
      }
      const r1_4 = Math.round((r1 / 8) * (15 / 255));
      const g1_4 = Math.round((g1 / 8) * (15 / 255));
      const b1_4 = Math.round((b1 / 8) * (15 / 255));
      const r2_4 = Math.round((r2 / 8) * (15 / 255));
      const g2_4 = Math.round((g2 / 8) * (15 / 255));
      const b2_4 = Math.round((b2 / 8) * (15 / 255));

      const baseR1 = (r1_4 << 4) | r1_4;
      const baseG1 = (g1_4 << 4) | g1_4;
      const baseB1 = (b1_4 << 4) | b1_4;
      const baseR2 = (r2_4 << 4) | r2_4;
      const baseG2 = (g2_4 << 4) | g2_4;
      const baseB2 = (b2_4 << 4) | b2_4;

      const pickSubblock = (subIdx: 0 | 1, br: number, bg: number, bb: number) => {
        let bestCw = 0;
        let bestScore = 1e12;
        const bestCodes = [0, 0, 0, 0, 0, 0, 0, 0];
        const tmpCodes = [0, 0, 0, 0, 0, 0, 0, 0];

        for (let cw = 0; cw < 8; cw++) {
          const mods = ETC_MODIFIERS[cw];
          let score = 0;
          let slot = 0;
          for (let px = 0; px < 4; px++) {
            for (let py = subIdx * 2; py < subIdx * 2 + 2; py++) {
              const i = px * 4 + py;
              const tr = colR[i];
              const tg = colG[i];
              const tb = colB[i];
              let bestMod = 0;
              let bestErr = 1e12;
              for (let m = 0; m < 4; m++) {
                const delta = mods[m];
                const dr = clampByte(br + delta) - tr;
                const dg = clampByte(bg + delta) - tg;
                const db = clampByte(bb + delta) - tb;
                const err = dr * dr + dg * dg + db * db;
                if (err < bestErr) {
                  bestErr = err;
                  bestMod = m;
                }
              }
              score += bestErr;
              tmpCodes[slot++] = bestMod;
            }
          }
          if (score < bestScore) {
            bestScore = score;
            bestCw = cw;
            for (let s = 0; s < 8; s++) bestCodes[s] = tmpCodes[s];
          }
        }
        return { cw: bestCw, codes: bestCodes };
      };

      const sub1 = pickSubblock(0, baseR1, baseG1, baseB1);
      const sub2 = pickSubblock(1, baseR2, baseG2, baseB2);

      // ETC1 mod index mapping: 0:+s -> (msb=0,lsb=0), 1:+l -> (0,1), 2:-s -> (1,0), 3:-l -> (1,1)
      let msb16 = 0;
      let lsb16 = 0;
      let s1 = 0;
      let s2 = 0;
      for (let px = 0; px < 4; px++) {
        for (let py = 0; py < 4; py++) {
          const i = px * 4 + py;
          const code = py < 2 ? sub1.codes[s1++] : sub2.codes[s2++];
          const msb = (code >> 1) & 1;
          const lsb = code & 1;
          msb16 |= msb << i;
          lsb16 |= lsb << i;
        }
      }

      out[outOff + 8] = (r1_4 << 4) | r2_4;
      out[outOff + 9] = (g1_4 << 4) | g2_4;
      out[outOff + 10] = (b1_4 << 4) | b2_4;
      out[outOff + 11] = (sub1.cw << 5) | (sub2.cw << 2) | 1; // diff=0, flip=1
      out[outOff + 12] = (msb16 >> 8) & 0xff;
      out[outOff + 13] = msb16 & 0xff;
      out[outOff + 14] = (lsb16 >> 8) & 0xff;
      out[outOff + 15] = lsb16 & 0xff;

      outOff += 16;
    }
  }

  return out;
}

/**
 * Pure TypeScript WebGL2 ASTC 4x4 encoder (16 bytes per 4x4 RGBA block = 4:1 compression).
 * Uses Void-Extent encoding for uniform blocks and 1-partition 4x4 2-bit weight RGBA Direct blocks.
 */
export function encodeBlockRgbaToAstc4x4(
  rgba: Uint8Array,
  width: number,
  height: number
): Uint8Array {
  const bxCount = Math.max(1, Math.ceil(width / 4));
  const byCount = Math.max(1, Math.ceil(height / 4));
  const out = new Uint8Array(bxCount * byCount * 16);

  let outOff = 0;
  for (let by = 0; by < byCount; by++) {
    for (let bx = 0; bx < bxCount; bx++) {
      let minR = 255, maxR = 0;
      let minG = 255, maxG = 0;
      let minB = 255, maxB = 0;
      let minA = 255, maxA = 0;

      for (let py = 0; py < 4; py++) {
        const sy = Math.min(height - 1, by * 4 + py);
        for (let px = 0; px < 4; px++) {
          const sx = Math.min(width - 1, bx * 4 + px);
          const src = (sy * width + sx) * 4;
          const r = rgba[src];
          const g = rgba[src + 1];
          const b = rgba[src + 2];
          const a = rgba[src + 3];
          if (r < minR) minR = r; if (r > maxR) maxR = r;
          if (g < minG) minG = g; if (g > maxG) maxG = g;
          if (b < minB) minB = b; if (b > maxB) maxB = b;
          if (a < minA) minA = a; if (a > maxA) maxA = a;
        }
      }

      const maxSpan = Math.max(maxR - minR, maxG - minG, maxB - minB, maxA - minA);
      if (maxSpan <= 2) {
        // ASTC 2D Void-Extent LDR block: bits 0..11 = 0xDFC, bits 12..63 = all 1s, bits 64..127 = RGBA16
        out[outOff] = 0xfc;
        out[outOff + 1] = 0xfd;
        out[outOff + 2] = 0xff;
        out[outOff + 3] = 0xff;
        out[outOff + 4] = 0xff;
        out[outOff + 5] = 0xff;
        out[outOff + 6] = 0xff;
        out[outOff + 7] = 0xff;
        const r16 = ((minR + maxR) >> 1) * 257;
        const g16 = ((minG + maxG) >> 1) * 257;
        const b16 = ((minB + maxB) >> 1) * 257;
        const a16 = ((minA + maxA) >> 1) * 257;
        out[outOff + 8] = r16 & 0xff;
        out[outOff + 9] = (r16 >> 8) & 0xff;
        out[outOff + 10] = g16 & 0xff;
        out[outOff + 11] = (g16 >> 8) & 0xff;
        out[outOff + 12] = b16 & 0xff;
        out[outOff + 13] = (b16 >> 8) & 0xff;
        out[outOff + 14] = a16 & 0xff;
        out[outOff + 15] = (a16 >> 8) & 0xff;
      } else {
        // 1-partition 4x4 weight grid, 2-bit weights (range 0..3 -> blockMode = 0x0041), CEM = 12 (RGBA Direct)
        // Header bits 0..16: blockMode[10:0] = 0x041, partCount-1[12:11] = 0, CEM[16:13] = 12 (0b1100)
        // Bits 17..80 (8 bytes): R0,R1,G0,G1,B0,B1,A0,A1
        // Bits 127..96: 16 x 2-bit weights stored MSB-down in reverse bit order
        const bLo = 0x0041 | (12 << 13); // bits 0..16
        out[outOff] = bLo & 0xff;
        out[outOff + 1] = (bLo >> 8) & 0xff;
        out[outOff + 2] = ((bLo >> 16) & 1) | ((minR & 0x7f) << 1);
        out[outOff + 3] = ((minR >> 7) & 1) | ((maxR & 0x7f) << 1);
        out[outOff + 4] = ((maxR >> 7) & 1) | ((minG & 0x7f) << 1);
        out[outOff + 5] = ((minG >> 7) & 1) | ((maxG & 0x7f) << 1);
        out[outOff + 6] = ((maxG >> 7) & 1) | ((minB & 0x7f) << 1);
        out[outOff + 7] = ((minB >> 7) & 1) | ((maxB & 0x7f) << 1);
        out[outOff + 8] = ((maxB >> 7) & 1) | ((minA & 0x7f) << 1);
        out[outOff + 9] = ((minA >> 7) & 1) | ((maxA & 0x7f) << 1);
        out[outOff + 10] = (maxA >> 7) & 1;
        out[outOff + 11] = 0;

        // Compute 16 2-bit weights (0..3) and pack into bytes 12..15 (bits 127 down to 96)
        const dR = maxR - minR;
        const dG = maxG - minG;
        const dB = maxB - minB;
        const dA = maxA - minA;
        const denom = Math.max(1, dR * dR + dG * dG + dB * dB + dA * dA);
        let weightWord = 0;
        for (let py = 0; py < 4; py++) {
          const sy = Math.min(height - 1, by * 4 + py);
          for (let px = 0; px < 4; px++) {
            const sx = Math.min(width - 1, bx * 4 + px);
            const src = (sy * width + sx) * 4;
            const proj =
              ((rgba[src] - minR) * dR +
                (rgba[src + 1] - minG) * dG +
                (rgba[src + 2] - minB) * dB +
                (rgba[src + 3] - minA) * dA) /
              denom;
            const w = Math.max(0, Math.min(3, Math.round(proj * 3)));
            const idx = py * 4 + px;
            // ASTC weights stored from bit 127 downward: bit 127-(idx*2) holds bit 0, bit 127-(idx*2+1) holds bit 1
            const baseBit = 31 - idx * 2;
            weightWord |= (w & 1) << baseBit;
            weightWord |= ((w >> 1) & 1) << (baseBit - 1);
          }
        }
        out[outOff + 12] = weightWord & 0xff;
        out[outOff + 13] = (weightWord >>> 8) & 0xff;
        out[outOff + 14] = (weightWord >>> 16) & 0xff;
        out[outOff + 15] = (weightWord >>> 24) & 0xff;
      }

      outOff += 16;
    }
  }
  return out;
}

export function generateRgbaMipmaps(
  baseRgba: Uint8Array,
  width: number,
  height: number,
  flipY: boolean
): Array<{ data: Uint8Array; width: number; height: number }> {
  const level0 = new Uint8Array(width * height * 4);
  if (flipY) {
    const rowBytes = width * 4;
    for (let y = 0; y < height; y++) {
      const srcOff = (height - 1 - y) * rowBytes;
      level0.set(baseRgba.subarray(srcOff, srcOff + rowBytes), y * rowBytes);
    }
  } else {
    level0.set(baseRgba);
  }

  const levels: Array<{ data: Uint8Array; width: number; height: number }> = [
    { data: level0, width, height },
  ];

  let prev = level0;
  let pw = width;
  let ph = height;
  while (pw > 1 || ph > 1) {
    const nw = Math.max(1, pw >> 1);
    const nh = Math.max(1, ph >> 1);
    const next = new Uint8Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) {
      const sy0 = Math.min(ph - 1, y * 2);
      const sy1 = Math.min(ph - 1, y * 2 + 1);
      for (let x = 0; x < nw; x++) {
        const sx0 = Math.min(pw - 1, x * 2);
        const sx1 = Math.min(pw - 1, x * 2 + 1);
        const i00 = (sy0 * pw + sx0) * 4;
        const i10 = (sy0 * pw + sx1) * 4;
        const i01 = (sy1 * pw + sx0) * 4;
        const i11 = (sy1 * pw + sx1) * 4;
        const dst = (y * nw + x) * 4;
        next[dst] = (prev[i00] + prev[i10] + prev[i01] + prev[i11] + 2) >> 2;
        next[dst + 1] = (prev[i00 + 1] + prev[i10 + 1] + prev[i01 + 1] + prev[i11 + 1] + 2) >> 2;
        next[dst + 2] = (prev[i00 + 2] + prev[i10 + 2] + prev[i01 + 2] + prev[i11 + 2] + 2) >> 2;
        next[dst + 3] = (prev[i00 + 3] + prev[i10 + 3] + prev[i01 + 3] + prev[i11 + 3] + 2) >> 2;
      }
    }
    levels.push({ data: next, width: nw, height: nh });
    prev = next;
    pw = nw;
    ph = nh;
  }

  return levels;
}

export function buildCompressedTextureFromRgba(
  rgba: Uint8Array,
  width: number,
  height: number,
  codec: Exclude<CompressedTextureCodec, 'none'>,
  options: {
    flipY: boolean;
    colorSpace: THREE.ColorSpace;
    wrapS: THREE.Wrapping;
    wrapT: THREE.Wrapping;
    repeat: THREE.Vector2;
    offset: THREE.Vector2;
    anisotropy: number;
  }
): { texture: THREE.CompressedTexture; totalCompressedBytes: number } {
  const mips = generateRgbaMipmaps(rgba, width, height, options.flipY);
  const encoder =
    codec === 'astc'
      ? encodeBlockRgbaToAstc4x4
      : codec === 'etc2'
        ? encodeBlockRgbaToEtc2
        : encodeBlockRgbaToDxt5;
  const format =
    codec === 'astc'
      ? THREE.RGBA_ASTC_4x4_Format
      : codec === 'etc2'
        ? THREE.RGBA_ETC2_EAC_Format
        : THREE.RGBA_S3TC_DXT5_Format;

  let totalCompressedBytes = 0;
  const compressedMips = mips.map((m) => {
    const data = encoder(m.data, m.width, m.height);
    totalCompressedBytes += data.byteLength;
    return {
      data: data as unknown as Uint8ClampedArray,
      width: m.width,
      height: m.height,
    };
  });

  const cTex = new THREE.CompressedTexture(
    compressedMips as unknown as ImageData[],
    width,
    height,
    format,
    THREE.UnsignedByteType
  );
  cTex.colorSpace = options.colorSpace;
  cTex.wrapS = options.wrapS;
  cTex.wrapT = options.wrapT;
  cTex.repeat.copy(options.repeat);
  cTex.offset.copy(options.offset);
  cTex.anisotropy = options.anisotropy;
  cTex.minFilter = THREE.LinearMipmapLinearFilter;
  cTex.magFilter = THREE.LinearFilter;
  cTex.generateMipmaps = false;
  cTex.flipY = false;
  cTex.needsUpdate = true;

  return { texture: cTex, totalCompressedBytes };
}

function alignMultipleOf4(n: number): number {
  return Math.max(4, Math.min(1024, Math.round(n / 4) * 4));
}

function extractTexturePixels(
  tex: THREE.Texture
): { rgba: Uint8Array; width: number; height: number; flipY: boolean } | null {
  const img = tex.image as
    | { width?: number; height?: number; data?: ArrayBufferView }
    | HTMLCanvasElement
    | HTMLImageElement
    | ImageBitmap
    | undefined;
  if (!img) return null;

  // DataTexture with typed array buffer
  if ('data' in img && img.data && img.width && img.height) {
    const rawW = img.width;
    const rawH = img.height;
    if (rawW < 16 || rawH < 16 || rawW % 4 !== 0 || rawH % 4 !== 0) return null;
    if (img.data instanceof Uint8Array || img.data instanceof Uint8ClampedArray) {
      if (img.data.byteLength < rawW * rawH * 4) return null;
      return {
        rgba: new Uint8Array(img.data.buffer, img.data.byteOffset, rawW * rawH * 4),
        width: rawW,
        height: rawH,
        flipY: tex.flipY,
      };
    }
    return null;
  }

  // CanvasTexture or ImageBitmap / HTMLImageElement
  if (typeof document === 'undefined') return null;
  const rawW =
    (img as HTMLImageElement).naturalWidth || (img as { width?: number }).width || 0;
  const rawH =
    (img as HTMLImageElement).naturalHeight || (img as { height?: number }).height || 0;
  if (rawW < 16 || rawH < 16) return null;

  const w = alignMultipleOf4(rawW);
  const h = alignMultipleOf4(rawH);

  if (img instanceof HTMLCanvasElement && w === rawW && h === rawH) {
    const ctx = img.getContext('2d');
    if (!ctx) return null;
    const id = ctx.getImageData(0, 0, w, h);
    return {
      rgba: new Uint8Array(id.data.buffer),
      width: w,
      height: h,
      flipY: tex.flipY,
    };
  }

  const scratch = document.createElement('canvas');
  scratch.width = w;
  scratch.height = h;
  const ctx = scratch.getContext('2d');
  if (!ctx) return null;
  try {
    ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
    const id = ctx.getImageData(0, 0, w, h);
    return {
      rgba: new Uint8Array(id.data.buffer),
      width: w,
      height: h,
      flipY: tex.flipY,
    };
  } catch {
    return null;
  }
}

const MATERIAL_TEXTURE_SLOTS = [
  'map',
  'emissiveMap',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'bumpMap',
] as const;

export function optimizeSceneMaterials(
  scene: THREE.Scene,
  gl: WebGL2RenderingContext | null | undefined,
  options: {
    preferredCodec?: 'auto' | CompressedTextureCodec;
    skipTextures?: Set<THREE.Texture | null | undefined>;
    maxAnisotropy?: number;
    onCompressedTextureCreated?: (tex: THREE.CompressedTexture) => void;
  } = {}
): MaterialCompressionReport {
  const support = detectWebgl2CompressionSupport(gl);
  const chosenCodec: CompressedTextureCodec =
    options.preferredCodec && options.preferredCodec !== 'auto'
      ? options.preferredCodec
      : support.recommended;

  const codecLabelMap: Record<CompressedTextureCodec, string> = {
    etc2: 'WebGL2 ETC2 (RGBA8_EAC)',
    astc: 'WebGL2 ASTC 4×4 (KHR)',
    s3tc: 'WebGL2 S3TC DXT5 (BC3)',
    none: 'VRAM 降階優化 (軟體模式)',
  };

  const visitedMaterials = new Set<THREE.Material>();
  const compressedCache = new Map<THREE.Texture, THREE.CompressedTexture>();
  const oldToDispose = new Set<THREE.Texture>();

  let materialsOptimized = 0;
  let texturesCompressed = 0;
  let rawBytesBefore = 0;
  let compressedBytesAfter = 0;

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat || visitedMaterials.has(mat)) continue;
      visitedMaterials.add(mat);

      let matModified = false;
      const matAny = mat as unknown as Record<string, THREE.Texture | null | undefined>;

      for (const slot of MATERIAL_TEXTURE_SLOTS) {
        const tex = matAny[slot];
        if (!tex || !tex.isTexture) continue;
        if (options.skipTextures?.has(tex)) continue;
        if ((tex as THREE.CompressedTexture).isCompressedTexture) continue;
        if ((tex as THREE.VideoTexture).isVideoTexture) continue;
        if (tex.type !== THREE.UnsignedByteType || tex.format !== THREE.RGBAFormat) continue;

        const cached = compressedCache.get(tex);
        if (cached) {
          matAny[slot] = cached;
          matModified = true;
          continue;
        }

        const pixels = extractTexturePixels(tex);
        if (!pixels) continue;

        // RGBA8 uncompressed + mipmaps footprint (~1.333x base level)
        const uncompressedBytes = Math.round(pixels.width * pixels.height * 4 * 1.333);

        if (
          chosenCodec !== 'none' &&
          !(chosenCodec === 's3tc' && tex.colorSpace === THREE.SRGBColorSpace && !support.s3tcSrgb)
        ) {
          const { texture: compTex, totalCompressedBytes } = buildCompressedTextureFromRgba(
            pixels.rgba,
            pixels.width,
            pixels.height,
            chosenCodec,
            {
              flipY: pixels.flipY,
              colorSpace: tex.colorSpace as THREE.ColorSpace,
              wrapS: tex.wrapS,
              wrapT: tex.wrapT,
              repeat: tex.repeat,
              offset: tex.offset,
              anisotropy: Math.min(options.maxAnisotropy ?? 4, tex.anisotropy || 4),
            }
          );
          compressedCache.set(tex, compTex);
          options.onCompressedTextureCreated?.(compTex);
          oldToDispose.add(tex);
          matAny[slot] = compTex;
          matModified = true;
          texturesCompressed++;
          rawBytesBefore += uncompressedBytes;
          compressedBytesAfter += totalCompressedBytes;
        } else {
          // Software WebGL fallback: clamp anisotropy & skip expensive mip generation on static signs
          tex.anisotropy = 1;
          tex.needsUpdate = true;
          matModified = true;
        }
      }

      if (matModified) {
        mat.needsUpdate = true;
        materialsOptimized++;
      }
    }
  });

  for (const oldTex of oldToDispose) {
    oldTex.dispose();
  }

  const memorySavedBytes = Math.max(0, rawBytesBefore - compressedBytesAfter);
  return {
    codec: chosenCodec,
    codecLabel: codecLabelMap[chosenCodec],
    materialsScanned: visitedMaterials.size,
    materialsOptimized,
    texturesCompressed,
    rawBytesBefore,
    compressedBytesAfter,
    memorySavedBytes,
    memorySavedMb: Number((memorySavedBytes / (1024 * 1024)).toFixed(2)),
  };
}
