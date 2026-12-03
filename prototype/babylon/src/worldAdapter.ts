import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { Scene } from '@babylonjs/core/scene';

import {
  BUDAI_LANDMARKS,
  computeHwy61DeckOrRampHeight,
  evaluateTrafficSignal,
  getAllSignalIntersections,
  getFourLaneMedianSegments,
  getRoadIntersections,
  HWY61_CONNECTORS,
  HWY61_DECK_HALF_W,
  HWY61_DECK_Y,
  HWY61_RAMPS,
  HWY61_RAMP_WIDTH,
  HWY61_X,
  isWaterPure,
  MEDIAN_TIRE_HEIGHT,
  MEDIAN_WIDTH,
  ROAD_SPANS,
  RoadIntersection,
} from '../../../src/game/worldLayout';
import { BabylonSkyFrame } from './skyAdapter';

export interface SignalMeshGroup {
  inter: RoadIntersection;
  index: number;
  nsRedMat: StandardMaterial;
  nsGreenMat: StandardMaterial;
  ewRedMat: StandardMaterial;
  ewGreenMat: StandardMaterial;
}

export interface BabylonWorldRefs {
  skyDomeMat: ShaderMaterial;
  waterMat: ShaderMaterial;
  asphaltMat: PBRMaterial;
  lampBulbMat: StandardMaterial;
  sunLight: DirectionalLight;
  hemiLight: HemisphericLight;
  shadowGen: ShadowGenerator;
  rainSystem: BabylonRainSystem;
  signalGroups: SignalMeshGroup[];
  roadCount: number;
  medianCount: number;
  lampCount: number;
  update: (dt: number, elapsed: number, camPos: Vector3, sky: BabylonSkyFrame, wetness: number, rainAmount: number) => void;
  groundHeightAt: (x: number, z: number, currentY?: number) => number;
  getDistrictAt: (x: number, z: number, currentY?: number) => string;
}

/**
 * Replaces Three.js PMREMGenerator + RoomEnvironment with a lightweight procedural
 * 6-face RGBA8 RawCubeTexture (32x32 per face) so PBR clearcoat & wet asphalt reflect
 * the coastal horizon without external .env assets.
 */
function createProceduralCoastalCubeEnv(scene: Scene): RawCubeTexture {
  const size = 32;
  const faces: Uint8Array[] = [];
  for (let face = 0; face < 6; face++) {
    const buf = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = (y / (size - 1)) * 2 - 1;
      for (let x = 0; x < size; x++) {
        const u = (x / (size - 1)) * 2 - 1;
        let dx = 0;
        let dy = 0;
        let dz = 0;
        if (face === 0) { dx = 1; dy = -v; dz = -u; }
        else if (face === 1) { dx = -1; dy = -v; dz = u; }
        else if (face === 2) { dx = u; dy = 1; dz = v; }
        else if (face === 3) { dx = u; dy = -1; dz = -v; }
        else if (face === 4) { dx = u; dy = -v; dz = 1; }
        else { dx = -u; dy = -v; dz = -1; }
        const len = Math.hypot(dx, dy, dz) || 1;
        const ny = dy / len;

        let r: number;
        let g: number;
        let b: number;
        if (ny >= 0) {
          const t = Math.pow(ny, 0.55);
          r = Math.round(215 * (1 - t) + 56 * t);
          g = Math.round(165 * (1 - t) + 122 * t);
          b = Math.round(135 * (1 - t) + 195 * t);
        } else {
          const t = Math.min(1, -ny * 1.6);
          r = Math.round(48 * (1 - t) + 18 * t);
          g = Math.round(62 * (1 - t) + 28 * t);
          b = Math.round(74 * (1 - t) + 42 * t);
        }
        const idx = (y * size + x) * 4;
        buf[idx] = r;
        buf[idx + 1] = g;
        buf[idx + 2] = b;
        buf[idx + 3] = 255;
      }
    }
    faces.push(buf);
  }
  const tex = new RawCubeTexture(scene, faces, size, 5, 0, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.level = 0.85;
  return tex;
}

function createRoadTexture(scene: Scene, lanes: 2 | 4): DynamicTexture {
  const tex = new DynamicTexture(`roadTex_${lanes}`, { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = '#242933';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 1800; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Edge white lines
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(14, 0, 10, 512);
  ctx.fillRect(488, 0, 10, 512);

  if (lanes === 2) {
    // Center dashed yellow line
    ctx.fillStyle = '#facc15';
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(251, y, 10, 34);
    }
  } else {
    // Double yellow median line + dashed lane dividers
    ctx.fillStyle = '#facc15';
    ctx.fillRect(244, 0, 8, 512);
    ctx.fillRect(260, 0, 8, 512);
    ctx.fillStyle = '#e2e8f0';
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(130, y, 6, 30);
      ctx.fillRect(376, y, 6, 30);
    }
  }
  tex.update(true);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 8;
  return tex;
}

function createCrosswalkTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('crosswalkTex', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = '#242933';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#f1f5f9';
  for (let x = 22; x < 236; x += 36) {
    ctx.fillRect(x, 12, 18, 28);
    ctx.fillRect(x, 216, 18, 28);
  }
  for (let y = 22; y < 236; y += 36) {
    ctx.fillRect(12, y, 28, 18);
    ctx.fillRect(216, y, 28, 18);
  }
  tex.update(true);
  tex.anisotropicFilteringLevel = 4;
  return tex;
}

function createSidewalkUrbanTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('urbanGroundTex', { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = '#555d69';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  tex.update(true);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.uScale = 140;
  tex.vScale = 140;
  return tex;
}

/**
 * Babylon.js ThinInstance replacement for Three.js RainSystem (LineSegments + drawRange).
 * Uses a single preallocated Float32Array matrix buffer (zero per-frame GC).
 */
export class BabylonRainSystem {
  private readonly mesh: Mesh;
  private readonly count: number;
  private readonly radius = 28;
  private readonly height = 24;
  private readonly rel: Float32Array;
  private readonly speed: Float32Array;
  private readonly matrices: Float32Array;
  private readonly mat: StandardMaterial;

  constructor(scene: Scene, count = 800) {
    this.count = count;
    this.rel = new Float32Array(count * 3);
    this.speed = new Float32Array(count);
    this.matrices = new Float32Array(count * 16);

    for (let i = 0; i < count; i++) {
      this.rel[i * 3] = (Math.random() * 2 - 1) * this.radius;
      this.rel[i * 3 + 1] = Math.random() * this.height;
      this.rel[i * 3 + 2] = (Math.random() * 2 - 1) * this.radius;
      this.speed[i] = 26 + Math.random() * 12;
      Matrix.Identity().copyToArray(this.matrices, i * 16);
    }

    this.mesh = CreateBox('rainDropBase', { width: 0.03, height: 1.35, depth: 0.03 }, scene);
    this.mesh.isPickable = false;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mat = new StandardMaterial('rainMat', scene);
    this.mat.emissiveColor = Color3.FromHexString('#bae6fd');
    this.mat.disableLighting = true;
    this.mat.alpha = 0.55;
    this.mesh.material = this.mat;
    this.mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false);
    this.mesh.setEnabled(false);
  }

  update(dt: number, center: Vector3, amount: number): void {
    if (amount < 0.03) {
      this.mesh.setEnabled(false);
      return;
    }
    this.mesh.setEnabled(true);
    this.mat.alpha = 0.25 + 0.45 * amount;
    const active = Math.min(this.count, Math.floor(this.count * amount));
    this.mesh.thinInstanceCount = active;

    for (let i = 0; i < active; i++) {
      const j = i * 3;
      this.rel[j + 1] -= this.speed[i] * dt;
      if (this.rel[j + 1] < -1.5) {
        this.rel[j] = (Math.random() * 2 - 1) * this.radius;
        this.rel[j + 1] = this.height;
        this.rel[j + 2] = (Math.random() * 2 - 1) * this.radius;
      }
      const mOff = i * 16;
      this.matrices[mOff] = 1;
      this.matrices[mOff + 5] = 0.9 + amount * 0.5;
      this.matrices[mOff + 10] = 1;
      this.matrices[mOff + 12] = center.x + this.rel[j];
      this.matrices[mOff + 13] = center.y + this.rel[j + 1];
      this.matrices[mOff + 14] = center.z + this.rel[j + 2];
    }
    this.mesh.thinInstanceBufferUpdated('matrix');
  }
}

export function buildBabylonWorld(scene: Scene): BabylonWorldRefs {
  scene.environmentTexture = createProceduralCoastalCubeEnv(scene);
  scene.fogMode = Scene.FOGMODE_EXP2;

  // 1. Lights + Cascaded/PCF Shadow Generator
  const hemiLight = new HemisphericLight('hemiLight', new Vector3(0, 1, 0), scene);
  hemiLight.intensity = 0.78;

  const sunLight = new DirectionalLight('sunLight', new Vector3(0.65, -0.45, -0.42).normalize(), scene);
  sunLight.position = new Vector3(-140, 68, 80);
  sunLight.intensity = 2.05;
  sunLight.shadowMinZ = 5;
  sunLight.shadowMaxZ = 320;

  const shadowGen = new ShadowGenerator(2048, sunLight);
  shadowGen.usePercentageCloserFiltering = true;
  shadowGen.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  shadowGen.bias = 0.0006;

  // 2. Custom Sky Dome ShaderMaterial (replaces Three.js SkyDome + fog blend)
  const skyDome = CreateSphere('skyDome', { diameter: 4800, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
  skyDome.isPickable = false;
  skyDome.infiniteDistance = true;
  const skyDomeMat = new ShaderMaterial(
    'skyDomeShader',
    scene,
    {
      vertexSource: `
        precision highp float;
        attribute vec3 position;
        uniform mat4 worldViewProjection;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          gl_Position = worldViewProjection * vec4(position, 1.0);
        }
      `,
      fragmentSource: `
        precision highp float;
        varying vec3 vLocalPos;
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        void main() {
          vec3 dir = normalize(vLocalPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 sky = mix(uHorizonColor, uTopColor, pow(h, 0.52));
          float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
          sky += uSunColor * (pow(sunAmt, 24.0) * 0.35 + pow(sunAmt, 380.0) * 1.15);
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    },
    {
      attributes: ['position'],
      uniforms: ['worldViewProjection', 'uTopColor', 'uHorizonColor', 'uSunDir', 'uSunColor'],
    }
  );
  skyDomeMat.disableDepthWrite = true;
  skyDomeMat.setColor3('uTopColor', Color3.FromHexString('#365585'));
  skyDomeMat.setColor3('uHorizonColor', Color3.FromHexString('#c98468'));
  skyDomeMat.setVector3('uSunDir', new Vector3(-0.7, 0.25, 0.4).normalize());
  skyDomeMat.setColor3('uSunColor', Color3.FromHexString('#ffb56b'));
  skyDome.material = skyDomeMat;

  // 3. Land Plates & Seawalls with Static Havok Physics Colliders
  const urbanMat = new PBRMaterial('urbanLandMat', scene);
  urbanMat.albedoTexture = createSidewalkUrbanTexture(scene);
  urbanMat.roughness = 0.88;
  urbanMat.metallic = 0.0;

  const parkMat = new PBRMaterial('parkMat', scene);
  parkMat.albedoColor = Color3.FromHexString('#2f6a46');
  parkMat.roughness = 0.92;
  parkMat.metallic = 0.0;

  const quayMat = new PBRMaterial('quayMat', scene);
  quayMat.albedoColor = Color3.FromHexString('#94a3b8');
  quayMat.roughness = 0.86;
  quayMat.metallic = 0.05;

  const addLandPlate = (name: string, xMin: number, xMax: number, zMin: number, zMax: number, mat: PBRMaterial, addPhysics = true) => {
    const w = xMax - xMin;
    const d = zMax - zMin;
    const box = CreateBox(name, { width: w, height: 2.6, depth: d }, scene);
    box.position.set((xMin + xMax) / 2, -1.3, (zMin + zMax) / 2);
    box.material = mat;
    box.receiveShadows = true;
    if (addPhysics) {
      new PhysicsAggregate(box, PhysicsShapeType.BOX, { mass: 0, friction: 0.9, restitution: 0.05 }, scene);
    }
    return box;
  };

  addLandPlate('land_north', -140, 2450, -4380, -80, urbanMat, true);
  addLandPlate('land_downtown_south', -140, 2450, -20, 4200, urbanMat, true);
  addLandPlate('land_highheel', -940, -140, -340, -80, parkMat, true);
  addLandPlate('land_port', -1900, -140, 220, 580, urbanMat, true);
  addLandPlate('land_east_n', 2450, 5000, -4380, -20, parkMat, false);
  addLandPlate('land_east_s', 2450, 5000, -20, 4200, parkMat, false);

  // Seawall embankments around Longgong Creek & Fish Market Pier
  const addSeawall = (name: string, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const wall = CreateBox(name, { width: w, height: h, depth: d }, scene);
    wall.position.set(x, y, z);
    wall.material = quayMat;
    wall.receiveShadows = true;
    new PhysicsAggregate(wall, PhysicsShapeType.BOX, { mass: 0, friction: 0.7 }, scene);
  };
  addSeawall('fishQuay', -141.4, -1.0, 100, 2.8, 2.8, 240);
  addSeawall('canalBankN', 1150, -1.2, -81.3, 2600, 2.6, 2.6);
  addSeawall('canalBankS', 1150, -1.2, -18.7, 2600, 2.6, 2.6);

  // 4. Custom Water ShaderMaterial (replaces Three.js MeshPhysicalMaterial.onBeforeCompile)
  const waterMat = new ShaderMaterial(
    'budaiWaterShader',
    scene,
    {
      vertexSource: `
        precision highp float;
        attribute vec3 position;
        uniform mat4 world;
        uniform mat4 worldViewProjection;
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vCrest;
        void main() {
          vec4 wp = world * vec4(position, 1.0);
          float w1 = sin(wp.x * 0.042 + wp.z * 0.018 + uTime * 1.45) * 0.16;
          float w2 = cos(wp.z * 0.052 - wp.x * 0.021 - uTime * 1.18) * 0.12;
          float w3 = sin((wp.x + wp.z) * 0.088 + uTime * 1.95) * 0.06;
          float wave = w1 + w2 + w3;
          vec3 displaced = position + vec3(0.0, wave, 0.0);
          vCrest = smoothstep(0.10, 0.30, wave);
          vWorldPos = (world * vec4(displaced, 1.0)).xyz;
          gl_Position = worldViewProjection * vec4(displaced, 1.0);
        }
      `,
      fragmentSource: `
        precision highp float;
        varying vec3 vWorldPos;
        varying float vCrest;
        uniform float uTime;
        uniform vec3 uCameraPos;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        void main() {
          float coastProx = smoothstep(-950.0, -140.0, vWorldPos.x);
          vec3 col = mix(uDeepColor, uShallowColor, coastProx);
          float shoreDist = min(abs(vWorldPos.x - (-140.0)), abs(vWorldPos.z - (-80.0)));
          float foam = smoothstep(14.0, 0.6, shoreDist) * (0.5 + 0.5 * sin(vWorldPos.x * 0.25 - uTime * 2.4));
          col = mix(col, vec3(0.88, 0.95, 0.99), clamp(foam * 0.55 + vCrest * 0.22, 0.0, 0.72));

          float rx = cos(vWorldPos.x * 0.042 + vWorldPos.z * 0.018 + uTime * 1.45) * 0.15 + sin(vWorldPos.x * 0.36 + uTime * 2.3) * 0.07;
          float rz = cos(vWorldPos.z * 0.052 - vWorldPos.x * 0.021 - uTime * 1.18) * 0.15 + cos(vWorldPos.z * 0.38 - uTime * 2.0) * 0.07;
          vec3 n = normalize(vec3(-rx, 1.0, -rz));
          vec3 vDir = normalize(uCameraPos - vWorldPos);
          float fresnel = pow(1.0 - max(dot(vDir, n), 0.0), 4.0);
          vec3 rDir = reflect(-vDir, n);
          float glint = pow(max(dot(rDir, normalize(uSunDir)), 0.0), 96.0);
          col += uSunColor * (glint * 0.95 + fresnel * 0.2);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    },
    {
      attributes: ['position'],
      uniforms: ['world', 'worldViewProjection', 'uTime', 'uCameraPos', 'uSunDir', 'uSunColor', 'uDeepColor', 'uShallowColor'],
    }
  );
  waterMat.setFloat('uTime', 0);
  waterMat.setVector3('uCameraPos', Vector3.Zero());
  waterMat.setVector3('uSunDir', new Vector3(-0.7, 0.3, 0.4).normalize());
  waterMat.setColor3('uSunColor', Color3.FromHexString('#ffcb8c'));
  waterMat.setColor3('uDeepColor', Color3.FromHexString('#072b42'));
  waterMat.setColor3('uShallowColor', Color3.FromHexString('#137d8c'));

  const nearSea = CreateGround('nearSea', { width: 2800, height: 10000, subdivisions: 64 }, scene);
  nearSea.position.set(-1540, -1.25, 2500);
  nearSea.material = waterMat;

  const creekWater = CreateGround('longgongCreek', { width: 2590, height: 60, subdivisions: 36 }, scene);
  creekWater.position.set(1155, -1.18, -50);
  creekWater.material = waterMat;

  // 5. Full worldLayout ROAD_SPANS Road Network + Intersections
  const roadMat2 = new PBRMaterial('roadMat2', scene);
  roadMat2.albedoTexture = createRoadTexture(scene, 2);
  roadMat2.roughness = 0.88;
  roadMat2.metallic = 0.02;

  const roadMat4 = new PBRMaterial('roadMat4', scene);
  roadMat4.albedoTexture = createRoadTexture(scene, 4);
  roadMat4.roughness = 0.88;
  roadMat4.metallic = 0.02;

  const crossMat = new PBRMaterial('crosswalkMat', scene);
  crossMat.albedoTexture = createCrosswalkTexture(scene);
  crossMat.roughness = 0.86;
  crossMat.metallic = 0.02;

  let roadCount = 0;
  for (const span of ROAD_SPANS) {
    const len = span.max - span.min;
    const center = (span.min + span.max) / 2;
    const isNS = span.axis === 'ns';
    const mesh = CreateGround(
      `road_${roadCount++}`,
      { width: isNS ? span.width : len, height: isNS ? len : span.width, subdivisions: 1 },
      scene
    );
    mesh.position.set(isNS ? span.coord : center, 0.02, isNS ? center : span.coord);
    mesh.material = span.lanes === 4 ? roadMat4 : roadMat2;
    mesh.receiveShadows = true;
  }

  // Intersection crosswalk pads
  const intersections = getRoadIntersections();
  intersections.forEach((inter, idx) => {
    const pad = CreateGround(`inter_${idx}`, { width: inter.w + 1, height: inter.d + 1 }, scene);
    pad.position.set(inter.x, 0.032, inter.z);
    pad.material = crossMat;
    pad.receiveShadows = true;
  });

  // 6. Raised 4-Lane Medians via ThinInstance + Physics near Budai Core
  const medianSegs = getFourLaneMedianSegments();
  const medianBase = CreateBox('medianBase', { width: 1, height: MEDIAN_TIRE_HEIGHT, depth: 1 }, scene);
  const medianMat = new PBRMaterial('medianMat', scene);
  medianMat.albedoColor = Color3.FromHexString('#cbd5e1');
  medianMat.roughness = 0.78;
  medianBase.material = medianMat;
  medianBase.receiveShadows = true;
  for (const seg of medianSegs) {
    const len = seg.end - seg.start;
    const mid = (seg.start + seg.end) / 2;
    const sx = seg.axis === 'ns' ? MEDIAN_WIDTH : len;
    const sz = seg.axis === 'ns' ? len : MEDIAN_WIDTH;
    const px = seg.axis === 'ns' ? seg.coord : mid;
    const pz = seg.axis === 'ns' ? mid : seg.coord;
    const m = Matrix.Compose(
      new Vector3(sx, 1, sz),
      Quaternion.Identity(),
      new Vector3(px, MEDIAN_TIRE_HEIGHT / 2, pz)
    );
    medianBase.thinInstanceAdd(m);
    if (Math.abs(px) < 1800 && Math.abs(pz) < 1200) {
      const col = CreateBox(`medianCol_${px}_${pz}`, { width: sx, height: MEDIAN_TIRE_HEIGHT, depth: sz }, scene);
      col.position.set(px, MEDIAN_TIRE_HEIGHT / 2, pz);
      col.isVisible = false;
      new PhysicsAggregate(col, PhysicsShapeType.BOX, { mass: 0, friction: 0.6 }, scene);
    }
  }

  // 7. Buxin Harbor Bridge (x = -210, z = -82..-18) with Red Arch + Havok Deck Segments
  const archMat = new PBRMaterial('buxinArchMat', scene);
  archMat.albedoColor = Color3.FromHexString('#dc2626');
  archMat.roughness = 0.38;
  archMat.metallic = 0.55;
  const bridgeSegs = 12;
  for (let i = 0; i < bridgeSegs; i++) {
    const t0 = i / bridgeSegs;
    const t1 = (i + 1) / bridgeSegs;
    const z0 = -82 + t0 * 64;
    const z1 = -82 + t1 * 64;
    const y0 = Math.sin(t0 * Math.PI) * 5.6;
    const y1 = Math.sin(t1 * Math.PI) * 5.6;
    const zMid = (z0 + z1) / 2;
    const yMid = (y0 + y1) / 2;
    const dz = z1 - z0;
    const dy = y1 - y0;
    const segLen = Math.hypot(dz, dy) + 0.15;
    const pitch = Math.atan2(dy, dz);

    const deck = CreateBox(`buxinDeck_${i}`, { width: 13.8, height: 0.45, depth: segLen }, scene);
    deck.position.set(-210, yMid - 0.18, zMid);
    deck.rotation.x = -pitch;
    deck.material = roadMat2;
    deck.receiveShadows = true;
    new PhysicsAggregate(deck, PhysicsShapeType.BOX, { mass: 0, friction: 0.9 }, scene);

    // Side red steel arch ribs
    for (const sx of [-6.8, 6.8]) {
      const archRib = CreateBox(`buxinRib_${i}_${sx}`, { width: 0.55, height: 1.1, depth: segLen }, scene);
      archRib.position.set(-210 + sx, yMid + Math.sin(((t0 + t1) / 2) * Math.PI) * 5.2 + 1.1, zMid);
      archRib.rotation.x = -Math.atan2(
        Math.sin(t1 * Math.PI) * 10.8 - Math.sin(t0 * Math.PI) * 10.8,
        dz
      );
      archRib.material = archMat;
      shadowGen.addShadowCaster(archRib);
    }
  }
  // Causeway south of Buxin bridge (-18..226)
  const buxinCauseway = CreateBox('buxinCauseway', { width: 13.8, height: 0.9, depth: 244 }, scene);
  buxinCauseway.position.set(-210, 0.0, 104);
  buxinCauseway.material = roadMat2;
  new PhysicsAggregate(buxinCauseway, PhysicsShapeType.BOX, { mass: 0, friction: 0.9 }, scene);

  // 8. Hwy 61 Elevated Deck & Connectors (Budai Core Corridor)
  const hwyDeck = CreateBox('hwy61Deck', { width: HWY61_DECK_HALF_W * 2, height: 1.1, depth: 8600 }, scene);
  hwyDeck.position.set(HWY61_X, HWY61_DECK_Y - 0.55, 0);
  hwyDeck.material = roadMat4;
  hwyDeck.receiveShadows = true;
  new PhysicsAggregate(hwyDeck, PhysicsShapeType.BOX, { mass: 0, friction: 0.9 }, scene);

  HWY61_CONNECTORS.forEach((conn, idx) => {
    const len = conn.max - conn.min;
    const mid = (conn.min + conn.max) / 2;
    const isNS = conn.axis === 'ns';
    const cMesh = CreateGround(`hwyConn_${idx}`, { width: isNS ? conn.width : len, height: isNS ? len : conn.width }, scene);
    cMesh.position.set(isNS ? conn.coord : mid, 0.025, isNS ? mid : conn.coord);
    cMesh.material = roadMat2;
  });

  HWY61_RAMPS.filter((r) => Math.abs(r.zGround) < 1200).forEach((r, idx) => {
    const dz = r.zDeck - r.zGround;
    const len = Math.hypot(dz, HWY61_DECK_Y);
    const pitch = Math.atan2(HWY61_DECK_Y, Math.abs(dz)) * (dz > 0 ? -1 : 1);
    const ramp = CreateBox(`hwyRamp_${idx}`, { width: HWY61_RAMP_WIDTH, height: 0.6, depth: len }, scene);
    ramp.position.set(r.x, HWY61_DECK_Y / 2 - 0.25, (r.zGround + r.zDeck) / 2);
    ramp.rotation.x = pitch;
    ramp.material = roadMat2;
    new PhysicsAggregate(ramp, PhysicsShapeType.BOX, { mass: 0, friction: 0.9 }, scene);
  });

  // 9. Streetlights along Downtown Roads using ThinInstance
  const poleMat = new PBRMaterial('lampPoleMat', scene);
  poleMat.albedoColor = Color3.FromHexString('#475569');
  poleMat.metallic = 0.72;
  poleMat.roughness = 0.35;

  const lampBulbMat = new StandardMaterial('lampBulbMat', scene);
  lampBulbMat.emissiveColor = Color3.FromHexString('#fde68a');
  lampBulbMat.disableLighting = true;

  const poleBase = CreateCylinder('lampPoleBase', { height: 7.5, diameterTop: 0.14, diameterBottom: 0.22, tessellation: 8 }, scene);
  poleBase.material = poleMat;
  const bulbBase = CreateBox('lampBulbBase', { width: 0.9, height: 0.2, depth: 0.45 }, scene);
  bulbBase.material = lampBulbMat;

  let lampCount = 0;
  for (const span of ROAD_SPANS) {
    if (span.min > 900 || span.max < -900) continue;
    const lo = Math.max(span.min + 12, -900);
    const hi = Math.min(span.max - 12, 900);
    for (let pos = lo; pos <= hi; pos += 44) {
      const isNS = span.axis === 'ns';
      const off = span.width / 2 + 1.1;
      const lx = isNS ? span.coord + off : pos;
      const lz = isNS ? pos : span.coord + off;
      if (isWaterPure(lx, lz)) continue;
      poleBase.thinInstanceAdd(Matrix.Translation(lx, 3.75, lz));
      bulbBase.thinInstanceAdd(Matrix.Translation(lx + (isNS ? -0.5 : 0), 7.4, lz + (isNS ? 0 : -0.5)));
      lampCount++;
    }
  }

  // 10. Live Traffic Signals near Fish Market / Downtown using worldLayout.evaluateTrafficSignal
  const signalGroups: SignalMeshGroup[] = [];
  const allSignals = getAllSignalIntersections().filter(
    (s) => Math.abs(s.x) < 600 && Math.abs(s.z) < 400
  );
  allSignals.forEach((inter, idx) => {
    const post = CreateCylinder(`sigPost_${idx}`, { height: 5.4, diameter: 0.22, tessellation: 8 }, scene);
    post.position.set(inter.x + inter.w / 2 + 1.2, 2.7, inter.z + inter.d / 2 + 1.2);
    post.material = poleMat;

    const headBox = CreateBox(`sigHead_${idx}`, { width: 1.4, height: 0.55, depth: 0.55 }, scene);
    headBox.position.set(inter.x + inter.w / 2 + 1.2, 5.2, inter.z + inter.d / 2 + 1.2);
    headBox.material = poleMat;

    const nsRedMat = new StandardMaterial(`nsR_${idx}`, scene);
    const nsGreenMat = new StandardMaterial(`nsG_${idx}`, scene);
    const ewRedMat = new StandardMaterial(`ewR_${idx}`, scene);
    const ewGreenMat = new StandardMaterial(`ewG_${idx}`, scene);
    [nsRedMat, nsGreenMat, ewRedMat, ewGreenMat].forEach((m) => {
      m.disableLighting = true;
    });

    const makeLens = (name: string, ox: number, oz: number, mat: StandardMaterial) => {
      const s = CreateSphere(name, { diameter: 0.3, segments: 8 }, scene);
      s.position.set(inter.x + inter.w / 2 + 1.2 + ox, 5.2, inter.z + inter.d / 2 + 1.2 + oz);
      s.material = mat;
    };
    makeLens(`l_nsR_${idx}`, -0.35, 0.3, nsRedMat);
    makeLens(`l_nsG_${idx}`, 0.35, 0.3, nsGreenMat);
    makeLens(`l_ewR_${idx}`, -0.35, -0.3, ewRedMat);
    makeLens(`l_ewG_${idx}`, 0.35, -0.3, ewGreenMat);

    signalGroups.push({ inter, index: idx, nsRedMat, nsGreenMat, ewRedMat, ewGreenMat });
  });

  // 11. High-Heel Church Landmark Silhouette at (-790, -165) for Horizon Continuity
  const heelMat = new PBRMaterial('highHeelGlassMat', scene);
  heelMat.albedoColor = Color3.FromHexString('#38bdf8');
  heelMat.emissiveColor = Color3.FromHexString('#0284c7');
  heelMat.metallic = 0.35;
  heelMat.roughness = 0.14;
  heelMat.alpha = 0.85;
  const heelBase = CreateBox('highHeelBase', { width: 14, height: 10, depth: 22 }, scene);
  heelBase.position.set(-790, 5, -165);
  heelBase.material = heelMat;
  const heelTower = CreateBox('highHeelTower', { width: 8, height: 17, depth: 8 }, scene);
  heelTower.position.set(-790, 8.5, -173);
  heelTower.material = heelMat;

  const rainSystem = new BabylonRainSystem(scene, 750);

  const groundHeightAt = (x: number, z: number, currentY = 0): number => {
    const hwyH = computeHwy61DeckOrRampHeight(x, z, currentY);
    if (hwyH !== null) return hwyH;
    if (Math.abs(x - -210) <= 7.2 && z >= -82 && z <= -18) {
      const t = (z - -82) / 64;
      return Math.sin(t * Math.PI) * 5.6;
    }
    if (Math.abs(x - -210) <= 7.2 && z > -18 && z <= 226) return 0.45;
    if (isWaterPure(x, z)) return -1.2;
    return 0;
  };

  const getDistrictAt = (x: number, z: number, currentY = 0): string => {
    if (x >= -82 && x <= -54 && z >= -19 && z <= 5 && currentY < 6) {
      return '布袋觀光魚市（室內）';
    }
    if (currentY >= 4.2 && Math.abs(x - HWY61_X) <= 32) return '台61線西濱快速公路高架橋';
    if (x >= -940 && x <= -140 && z >= -340 && z <= -80) return '高跟鞋教堂 · 海景公園';
    if (Math.abs(x - -210) < 14 && z >= -82 && z <= -18) return '布新跨港大橋';
    if (x >= -140 && x <= 40 && z >= -20 && z <= 80) return '布袋觀光魚市 · 中山路';
    for (const lm of BUDAI_LANDMARKS) {
      if (Math.hypot(x - lm.x, z - lm.z) < 40) return lm.name;
    }
    return '嘉義縣布袋鎮';
  };

  const update = (
    dt: number,
    elapsed: number,
    camPos: Vector3,
    sky: BabylonSkyFrame,
    wetness: number,
    rainAmount: number
  ) => {
    scene.fogColor.copyFrom(sky.fogColor);
    scene.fogDensity = sky.fogDensity;

    hemiLight.diffuse.copyFrom(sky.hemiSky);
    hemiLight.groundColor.copyFrom(sky.hemiGround);
    hemiLight.intensity = sky.hemiIntensity;

    const sunDir = sky.sunPos.clone().normalize().scale(-1);
    sunLight.direction.copyFrom(sunDir);
    sunLight.position.set(camPos.x + sky.sunPos.x * 0.45, Math.max(22, sky.sunPos.y * 0.7), camPos.z + sky.sunPos.z * 0.45);
    sunLight.diffuse.copyFrom(sky.sunColor);
    sunLight.intensity = sky.sunIntensity;

    skyDomeMat.setColor3('uTopColor', sky.domeTop);
    skyDomeMat.setColor3('uHorizonColor', sky.domeHorizon);
    skyDomeMat.setVector3('uSunDir', sky.sunPos.clone().normalize());
    skyDomeMat.setColor3('uSunColor', sky.sunColor);

    waterMat.setFloat('uTime', elapsed);
    waterMat.setVector3('uCameraPos', camPos);
    waterMat.setVector3('uSunDir', sky.sunPos.clone().normalize());
    waterMat.setColor3('uSunColor', sky.waterSun);
    waterMat.setColor3('uDeepColor', sky.waterDeep);
    waterMat.setColor3('uShallowColor', sky.waterShallow);

    // Dynamic wet asphalt reflection response
    const w = Math.max(0, Math.min(1, wetness));
    const roadRough = 0.88 - w * 0.68;
    const roadMetal = w * 0.18;
    roadMat2.roughness = roadRough;
    roadMat2.metallic = roadMetal;
    roadMat4.roughness = roadRough;
    roadMat4.metallic = roadMetal;
    crossMat.roughness = roadRough;

    lampBulbMat.emissiveColor.set(
      0.99 * Math.min(1, sky.lampEmissive),
      0.88 * Math.min(1, sky.lampEmissive),
      0.52 * Math.min(1, sky.lampEmissive)
    );

    rainSystem.update(dt, camPos, rainAmount);

    // Update Taiwan 48s traffic signals
    for (const sg of signalGroups) {
      const ns = evaluateTrafficSignal(sg.index, 'ns', sg.inter.hasArrow, elapsed);
      const ew = evaluateTrafficSignal(sg.index, 'ew', sg.inter.hasArrow, elapsed);
      sg.nsRedMat.emissiveColor.set(ns.redOn ? 1 : 0.12, ns.redOn ? 0.15 : 0.02, 0.02);
      sg.nsGreenMat.emissiveColor.set(0.04, ns.greenOn ? 1 : 0.12, ns.greenOn ? 0.35 : 0.04);
      sg.ewRedMat.emissiveColor.set(ew.redOn ? 1 : 0.12, ew.redOn ? 0.15 : 0.02, 0.02);
      sg.ewGreenMat.emissiveColor.set(0.04, ew.greenOn ? 1 : 0.12, ew.greenOn ? 0.35 : 0.04);
    }
  };

  return {
    skyDomeMat,
    waterMat,
    asphaltMat: roadMat2,
    lampBulbMat,
    sunLight,
    hemiLight,
    shadowGen,
    rainSystem,
    signalGroups,
    roadCount,
    medianCount: medianSegs.length,
    lampCount,
    update,
    groundHeightAt,
    getDistrictAt,
  };
}
