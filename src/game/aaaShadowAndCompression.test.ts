import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildCompressedTextureFromRgba,
  detectWebgl2CompressionSupport,
  encodeBlockRgbaToAstc4x4,
  encodeBlockRgbaToDxt5,
  encodeBlockRgbaToEtc2,
  evaluateAdaptiveSsaoTier,
  evaluateShadowLodTier,
  generateRgbaMipmaps,
  getShadowLodThresholds,
  optimizeSceneMaterials,
} from './aaaShadowAndCompression.ts';

function makeMockGl(exts: string[]): WebGL2RenderingContext {
  const set = new Set(exts);
  return {
    getExtension: (name: string) => (set.has(name) ? {} : null),
  } as unknown as WebGL2RenderingContext;
}

describe('Distance-Based Shadow LOD & Adaptive SSAO', () => {
  it('scales shadow LOD distance thresholds by quality preset and visibility scale', () => {
    const std = getShadowLodThresholds('standard', 1);
    const hi = getShadowLodThresholds('high', 1);
    const ultra = getShadowLodThresholds('ultra', 1);

    assert.ok(std.vehicleDynamicDist < hi.vehicleDynamicDist);
    assert.ok(hi.vehicleDynamicDist < ultra.vehicleDynamicDist);
    assert.ok(hi.humanDynamicDist < hi.vehicleDynamicDist);
    assert.ok(hi.vehicleDynamicDist < hi.propDynamicDist);

    const scaled = getShadowLodThresholds('high', 0.6);
    assert.ok(scaled.vehicleDynamicDist < hi.vehicleDynamicDist);
  });

  it('switches between dynamic shadows near camera and baked contact shadows when far', () => {
    assert.equal(evaluateShadowLodTier(40 * 40, 84), 'dynamic');
    assert.equal(evaluateShadowLodTier(84 * 84, 84), 'dynamic');
    assert.equal(evaluateShadowLodTier(85 * 85, 84), 'baked');
  });

  it('adapts SSAO tier smoothly across distance, speed, FPS, and software GL', () => {
    const high = evaluateAdaptiveSsaoTier('ultra', false, true, 12, 0, 60);
    assert.equal(high.tier, 'high');
    assert.equal(high.resolutionScale, 0.9);
    assert.ok(high.kernelRadius > 2.2);

    const medDist = evaluateAdaptiveSsaoTier('high', false, true, 52, 20, 60);
    assert.equal(medDist.tier, 'medium');
    assert.equal(medDist.resolutionScale, 0.56);

    const lowSpeed = evaluateAdaptiveSsaoTier('ultra', false, true, 14, 150, 60);
    assert.equal(lowSpeed.tier, 'low');
    assert.equal(lowSpeed.resolutionScale, 0.36);

    const lowFps = evaluateAdaptiveSsaoTier('high', false, true, 10, 0, 40);
    assert.equal(lowFps.tier, 'low');

    const offSw = evaluateAdaptiveSsaoTier('ultra', true, true, 10, 0, 60);
    assert.equal(offSw.tier, 'off');

    const offDisabled = evaluateAdaptiveSsaoTier('ultra', false, false, 10, 0, 60);
    assert.equal(offDisabled.tier, 'off');
  });
});

describe('WebGL2 Hardware Texture Compression (ETC2 / ASTC / S3TC)', () => {
  it('detects supported WebGL2 compression extensions and chooses optimal codec priority', () => {
    const bothEtcAstc = detectWebgl2CompressionSupport(
      makeMockGl(['WEBGL_compressed_texture_etc', 'WEBGL_compressed_texture_astc', 'WEBGL_compressed_texture_s3tc'])
    );
    assert.equal(bothEtcAstc.etc2, true);
    assert.equal(bothEtcAstc.astc, true);
    assert.equal(bothEtcAstc.s3tc, true);
    assert.equal(bothEtcAstc.recommended, 'etc2');

    const astcOnly = detectWebgl2CompressionSupport(makeMockGl(['WEBGL_compressed_texture_astc']));
    assert.equal(astcOnly.recommended, 'astc');

    const s3tcOnly = detectWebgl2CompressionSupport(makeMockGl(['WEBGL_compressed_texture_s3tc']));
    assert.equal(s3tcOnly.recommended, 's3tc');

    const none = detectWebgl2CompressionSupport(makeMockGl([]));
    assert.equal(none.recommended, 'none');
  });

  it('encodes 4:1 compressed ETC2, ASTC 4x4 (void-extent + gradient), and DXT5 blocks with exact byte sizes', () => {
    const w = 16;
    const h = 16;
    const rgba = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        // Top-left quadrant uniform (ASTC void-extent), rest gradient
        if (x < 8 && y < 8) {
          rgba[i] = 40;
          rgba[i + 1] = 160;
          rgba[i + 2] = 220;
          rgba[i + 3] = 255;
        } else {
          rgba[i] = (x * 16) & 0xff;
          rgba[i + 1] = (y * 16) & 0xff;
          rgba[i + 2] = 128;
          rgba[i + 3] = x >= 8 ? 200 : 255;
        }
      }
    }

    const expectedBytes = (w / 4) * (h / 4) * 16; // 16 * 16 = 256 bytes (vs 1024 raw RGBA8)
    const etc2 = encodeBlockRgbaToEtc2(rgba, w, h);
    const astc = encodeBlockRgbaToAstc4x4(rgba, w, h);
    const dxt5 = encodeBlockRgbaToDxt5(rgba, w, h);

    assert.equal(etc2.byteLength, expectedBytes);
    assert.equal(astc.byteLength, expectedBytes);
    assert.equal(dxt5.byteLength, expectedBytes);
    // ASTC block (0,0) should emit Void-Extent magic bytes (0xFC, 0xFD)
    assert.equal(astc[0], 0xfc);
    assert.equal(astc[1], 0xfd);
  });

  it('generates full RGBA mipmap chain with flipY row inversion and builds Three.js CompressedTexture', () => {
    const w = 16;
    const h = 16;
    const rgba = new Uint8Array(w * h * 4);
    // Row 0 red, row 15 blue
    for (let x = 0; x < w; x++) {
      rgba[x * 4] = 255;
      rgba[x * 4 + 3] = 255;
      const b = ((h - 1) * w + x) * 4;
      rgba[b + 2] = 255;
      rgba[b + 3] = 255;
    }

    const mips = generateRgbaMipmaps(rgba, w, h, true);
    assert.equal(mips.length, 5); // 16, 8, 4, 2, 1
    assert.equal(mips[0].data[2], 255); // Blue moved to top after flipY
    assert.equal(mips[4].width, 1);
    assert.equal(mips[4].height, 1);

    const built = buildCompressedTextureFromRgba(rgba, w, h, 'astc', {
      flipY: true,
      colorSpace: THREE.SRGBColorSpace,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      repeat: new THREE.Vector2(2, 3),
      offset: new THREE.Vector2(0, 0),
      anisotropy: 4,
    });

    assert.equal((built.texture as THREE.CompressedTexture).isCompressedTexture, true);
    assert.equal(built.texture.format, THREE.RGBA_ASTC_4x4_Format);
    assert.equal(built.texture.flipY, false);
    assert.equal(built.texture.generateMipmaps, false);
    assert.equal(built.texture.colorSpace, THREE.SRGBColorSpace);
    assert.equal(built.texture.mipmaps.length, 5);
    assert.ok(built.totalCompressedBytes < w * h * 4);
    built.texture.dispose();
  });

  it('optimizes scene materials in-place, deduplicates shared textures, respects skipTextures, and disposes old maps', () => {
    const scene = new THREE.Scene();
    const sharedPixels = new Uint8Array(32 * 32 * 4).fill(180);
    const sharedTex = new THREE.DataTexture(sharedPixels, 32, 32, THREE.RGBAFormat);
    sharedTex.colorSpace = THREE.SRGBColorSpace;
    sharedTex.needsUpdate = true;

    const animPixels = new Uint8Array(16 * 16 * 4).fill(128);
    const animTex = new THREE.DataTexture(animPixels, 16, 16, THREE.RGBAFormat);
    animTex.needsUpdate = true;

    let sharedDisposed = false;
    const origDispose = sharedTex.dispose.bind(sharedTex);
    sharedTex.dispose = () => {
      sharedDisposed = true;
      origDispose();
    };

    const m1 = new THREE.MeshStandardMaterial({ map: sharedTex });
    const m2 = new THREE.MeshStandardMaterial({ map: sharedTex });
    const mWater = new THREE.MeshStandardMaterial({ normalMap: animTex });

    const geo = new THREE.BoxGeometry(1, 1, 1);
    scene.add(new THREE.Mesh(geo, m1));
    scene.add(new THREE.Mesh(geo, m2));
    scene.add(new THREE.Mesh(geo, mWater));

    const gl = makeMockGl(['WEBGL_compressed_texture_etc']);
    const report = optimizeSceneMaterials(scene, gl, {
      skipTextures: new Set([animTex]),
      maxAnisotropy: 4,
    });

    assert.equal(report.codec, 'etc2');
    assert.equal(report.materialsScanned, 3);
    assert.equal(report.materialsOptimized, 2);
    assert.equal(report.texturesCompressed, 1);
    assert.ok(report.memorySavedBytes > 0);
    assert.equal(sharedDisposed, true);
    assert.equal((m1.map as THREE.CompressedTexture).isCompressedTexture, true);
    assert.equal(m1.map, m2.map);
    assert.equal(mWater.normalMap, animTex);

    (m1.map as THREE.Texture).dispose();
    m1.dispose();
    m2.dispose();
    mWater.dispose();
    animTex.dispose();
    geo.dispose();
  });
});
