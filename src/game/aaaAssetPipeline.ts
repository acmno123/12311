import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {
  AaaQualityPreset,
  AaaStreamingStats,
  LoadedCustomModelSummary,
} from '../types/game';
import { applyShadowLodVisual } from './models';
import { evaluateShadowLodTier } from './aaaShadowAndCompression';

export const AAA_CHUNK_SIZE = 240;
export const MAX_MOUNTS_PER_FRAME = 2;

export interface AaaQualityProfile {
  preset: AaaQualityPreset;
  shadowSize: number;
  shadowRange: number;
  bloomEnabled: boolean;
  fxaaEnabled: boolean;
  bloomStrengthScale: number;
  waterDetailScale: number;
  waterClearcoat: number;
  pixelRatioCap: number;
  streamRadius: number;
  toneMappingExposure: number;
}

export function getAaaQualityConfig(
  preset: AaaQualityPreset,
  isSoftwareGl: boolean
): AaaQualityProfile {
  if (isSoftwareGl) {
    return {
      preset: 'standard',
      shadowSize: 512,
      shadowRange: 32,
      bloomEnabled: false,
      fxaaEnabled: false,
      bloomStrengthScale: 0,
      waterDetailScale: 0.65,
      waterClearcoat: 0.2,
      pixelRatioCap: 1,
      streamRadius: 360,
      toneMappingExposure: 1.04,
    };
  }
  switch (preset) {
    case 'ultra':
      return {
        preset: 'ultra',
        shadowSize: 2048,
        shadowRange: 88,
        bloomEnabled: true,
        fxaaEnabled: true,
        bloomStrengthScale: 1.24,
        waterDetailScale: 1.35,
        waterClearcoat: 0.85,
        pixelRatioCap: 1.75,
        streamRadius: 960,
        toneMappingExposure: 1.07,
      };
    case 'high':
      return {
        preset: 'high',
        shadowSize: 2048,
        shadowRange: 72,
        bloomEnabled: true,
        fxaaEnabled: true,
        bloomStrengthScale: 1.0,
        waterDetailScale: 1.05,
        waterClearcoat: 0.68,
        pixelRatioCap: 1.5,
        streamRadius: 680,
        toneMappingExposure: 1.04,
      };
    case 'standard':
    default:
      return {
        preset: 'standard',
        shadowSize: 1024,
        shadowRange: 48,
        bloomEnabled: false,
        fxaaEnabled: false,
        bloomStrengthScale: 0.8,
        waterDetailScale: 0.78,
        waterClearcoat: 0.3,
        pixelRatioCap: 1.15,
        streamRadius: 420,
        toneMappingExposure: 1.03,
      };
  }
}

export function worldToChunkCoords(
  x: number,
  z: number,
  chunkSize = AAA_CHUNK_SIZE
): { cx: number; cz: number } {
  return {
    cx: Math.floor(x / chunkSize),
    cz: Math.floor(z / chunkSize),
  };
}

export function toChunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function selectChunkRadiusForPreset(
  preset: AaaQualityPreset,
  visRangeScale = 1
): number {
  const base = preset === 'ultra' ? 960 : preset === 'high' ? 680 : 420;
  return Math.max(260, Math.round(base * Math.max(0.55, Math.min(1.15, visRangeScale))));
}

export interface NormalizedTransformResult {
  scale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
}

export function computeNormalizedModelTransform(
  size: { x: number; y: number; z: number },
  min: { x: number; y: number; z: number },
  center: { x: number; y: number; z: number },
  targetFootprintMeters = 8.5
): NormalizedTransformResult {
  const maxSpan = Math.max(size.x, size.y, size.z, 0.001);
  const scale = THREE.MathUtils.clamp(targetFootprintMeters / maxSpan, 0.02, 45);
  return {
    scale,
    offsetX: -center.x * scale || 0,
    offsetY: -min.y * scale || 0,
    offsetZ: -center.z * scale || 0,
  };
}

export function countObjectTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const geo = mesh.geometry;
      if (geo.index) {
        tris += Math.floor(geo.index.count / 3);
      } else if (geo.attributes?.position) {
        tris += Math.floor(geo.attributes.position.count / 3);
      }
    }
  });
  return tris;
}

export function disposeOwnedObject3D(
  root: THREE.Object3D,
  protectedResources?: Set<unknown>
): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh && !(obj as THREE.Points).isPoints && !(obj as THREE.Line).isLine) {
      return;
    }
    if (mesh.geometry && !protectedResources?.has(mesh.geometry)) {
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat || protectedResources?.has(mat)) continue;
      const matRecord = mat as unknown as Record<string, unknown>;
      for (const val of Object.values(matRecord)) {
        if (val && (val as THREE.Texture).isTexture && !protectedResources?.has(val)) {
          (val as THREE.Texture).dispose();
        }
      }
      mat.dispose();
    }
  });
}

export interface AaaBuiltInstance {
  object: THREE.LOD;
  animate?: (dt: number, elapsed: number) => void;
}

export interface AaaPlacementDescriptor {
  uid: string;
  prefabId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  persistentSpawn?: boolean;
}

interface MountedChunkProp {
  desc: AaaPlacementDescriptor;
  lod: THREE.LOD;
  shadowCasters: THREE.Mesh[];
  contactShadow: THREE.Mesh | null;
  animate?: (dt: number, elapsed: number) => void;
}

function extractPropShadowHandles(root: THREE.Object3D): {
  shadowCasters: THREE.Mesh[];
  contactShadow: THREE.Mesh | null;
} {
  const shadowCasters: THREE.Mesh[] = [];
  let contactShadow: THREE.Mesh | null = null;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.userData?.isContactShadow) {
      contactShadow = mesh;
      return;
    }
    if (mesh.castShadow) {
      shadowCasters.push(mesh);
    }
  });
  return { shadowCasters, contactShadow };
}

export class AaaChunkStreamer {
  private scene: THREE.Scene;
  private buildFn: (desc: AaaPlacementDescriptor) => AaaBuiltInstance | null;
  private protectedResources: Set<unknown>;

  private chunks = new Map<string, AaaPlacementDescriptor[]>();
  private mounted = new Map<string, MountedChunkProp[]>();
  private mountQueue: Array<{ key: string; items: AaaPlacementDescriptor[] }> = [];
  private queuedKeys = new Set<string>();
  private desiredKeys = new Set<string>();
  private elapsed = 0;

  private lastLodHighCount = 0;
  private lastLodMidCount = 0;
  private lastTotalProps = 0;

  constructor(
    scene: THREE.Scene,
    buildFn: (desc: AaaPlacementDescriptor) => AaaBuiltInstance | null,
    protectedResources: Set<unknown>
  ) {
    this.scene = scene;
    this.buildFn = buildFn;
    this.protectedResources = protectedResources;
  }

  public registerPlacement(desc: AaaPlacementDescriptor): void {
    const { cx, cz } = worldToChunkCoords(desc.x, desc.z);
    const key = toChunkKey(cx, cz);
    let bucket = this.chunks.get(key);
    if (!bucket) {
      bucket = [];
      this.chunks.set(key, bucket);
    }
    bucket.push(desc);
    this.lastTotalProps++;
  }

  public mountImmediate(desc: AaaPlacementDescriptor): void {
    this.registerPlacement(desc);
    const { cx, cz } = worldToChunkCoords(desc.x, desc.z);
    const key = toChunkKey(cx, cz);
    const built = this.buildFn(desc);
    if (!built) return;
    built.object.position.set(desc.x, desc.y, desc.z);
    built.object.rotation.y = desc.yaw;
    built.object.scale.setScalar(desc.scale);
    this.scene.add(built.object);
    let list = this.mounted.get(key);
    if (!list) {
      list = [];
      this.mounted.set(key, list);
    }
    const handles = extractPropShadowHandles(built.object);
    list.push({
      desc,
      lod: built.object,
      shadowCasters: handles.shadowCasters,
      contactShadow: handles.contactShadow,
      animate: built.animate,
    });
  }

  public clearSpawnedProps(): number {
    let removed = 0;
    for (const [key, list] of this.chunks.entries()) {
      const kept = list.filter((d) => !d.persistentSpawn);
      removed += list.length - kept.length;
      if (kept.length > 0) this.chunks.set(key, kept);
      else this.chunks.delete(key);
    }
    for (const [key, mList] of this.mounted.entries()) {
      const kept: MountedChunkProp[] = [];
      for (const m of mList) {
        if (m.desc.persistentSpawn) {
          this.scene.remove(m.lod);
          disposeOwnedObject3D(m.lod, this.protectedResources);
        } else {
          kept.push(m);
        }
      }
      if (kept.length > 0) this.mounted.set(key, kept);
      else this.mounted.delete(key);
    }
    this.recountTotalProps();
    return removed;
  }

  private recountTotalProps(): void {
    let count = 0;
    for (const list of this.chunks.values()) count += list.length;
    this.lastTotalProps = count;
  }

  public update(
    px: number,
    pz: number,
    camera: THREE.Camera,
    dt: number,
    preset: AaaQualityPreset,
    visRangeScale: number
  ): void {
    this.elapsed += dt;
    const streamRadius = selectChunkRadiusForPreset(preset, visRangeScale);
    const unloadRadius = streamRadius + AAA_CHUNK_SIZE * 0.85;
    const chunkRadiusCells = Math.ceil(streamRadius / AAA_CHUNK_SIZE);
    const center = worldToChunkCoords(px, pz);

    this.desiredKeys.clear();
    for (let dx = -chunkRadiusCells; dx <= chunkRadiusCells; dx++) {
      for (let dz = -chunkRadiusCells; dz <= chunkRadiusCells; dz++) {
        const cx = center.cx + dx;
        const cz = center.cz + dz;
        const key = toChunkKey(cx, cz);
        const list = this.chunks.get(key);
        if (!list) continue;
        const chunkCenterX = (cx + 0.5) * AAA_CHUNK_SIZE;
        const chunkCenterZ = (cz + 0.5) * AAA_CHUNK_SIZE;
        const distSq = (chunkCenterX - px) ** 2 + (chunkCenterZ - pz) ** 2;
        if (distSq <= (streamRadius + AAA_CHUNK_SIZE * 0.72) ** 2) {
          this.desiredKeys.add(key);
          if (!this.mounted.has(key) && !this.queuedKeys.has(key)) {
            this.queuedKeys.add(key);
            this.mountQueue.push({ key, items: [...list] });
          }
        }
      }
    }

    // Time-sliced mounting: cap mounts per frame for zero stutter
    let mountsDone = 0;
    while (this.mountQueue.length > 0 && mountsDone < MAX_MOUNTS_PER_FRAME) {
      const head = this.mountQueue[0];
      if (!this.desiredKeys.has(head.key)) {
        this.queuedKeys.delete(head.key);
        this.mountQueue.shift();
        continue;
      }
      const nextDesc = head.items.shift();
      if (nextDesc) {
        const built = this.buildFn(nextDesc);
        if (built) {
          built.object.position.set(nextDesc.x, nextDesc.y, nextDesc.z);
          built.object.rotation.y = nextDesc.yaw;
          built.object.scale.setScalar(nextDesc.scale);
          this.scene.add(built.object);
          let list = this.mounted.get(head.key);
          if (!list) {
            list = [];
            this.mounted.set(head.key, list);
          }
          const handles = extractPropShadowHandles(built.object);
          list.push({
            desc: nextDesc,
            lod: built.object,
            shadowCasters: handles.shadowCasters,
            contactShadow: handles.contactShadow,
            animate: built.animate,
          });
          mountsDone++;
        }
      }
      if (head.items.length === 0) {
        this.queuedKeys.delete(head.key);
        this.mountQueue.shift();
      }
    }

    // Unmount far chunks cleanly
    const unloadDistSq = unloadRadius * unloadRadius;
    for (const [key, list] of this.mounted.entries()) {
      if (this.desiredKeys.has(key)) continue;
      const comma = key.indexOf(',');
      const cx = Number(key.slice(0, comma));
      const cz = Number(key.slice(comma + 1));
      const chunkCenterX = (cx + 0.5) * AAA_CHUNK_SIZE;
      const chunkCenterZ = (cz + 0.5) * AAA_CHUNK_SIZE;
      const distSq = (chunkCenterX - px) ** 2 + (chunkCenterZ - pz) ** 2;
      if (distSq > unloadDistSq) {
        for (const item of list) {
          this.scene.remove(item.lod);
          disposeOwnedObject3D(item.lod, this.protectedResources);
        }
        this.mounted.delete(key);
      }
    }

    // Update LOD selection & active animations
    let highCount = 0;
    let midCount = 0;
    for (const list of this.mounted.values()) {
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        item.lod.update(camera);
        const activeLevel = item.lod.getCurrentLevel();
        if (activeLevel === 0) highCount++;
        else midCount++;
        if (item.animate && activeLevel <= 1) {
          item.animate(dt, this.elapsed);
        }
      }
    }
    this.lastLodHighCount = highCount;
    this.lastLodMidCount = midCount;
  }

  public applyShadowLod(
    camX: number,
    camZ: number,
    propDynamicDist: number,
    allowDynamicShadows: boolean
  ): { dynamicCount: number; bakedCount: number } {
    let dynamicCount = 0;
    let bakedCount = 0;
    for (const list of this.mounted.values()) {
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item.shadowCasters.length === 0 && !item.contactShadow) continue;
        const dx = item.desc.x - camX;
        const dz = item.desc.z - camZ;
        const tier = allowDynamicShadows
          ? evaluateShadowLodTier(dx * dx + dz * dz, propDynamicDist)
          : 'baked';
        applyShadowLodVisual(
          item.shadowCasters,
          item.contactShadow,
          tier,
          allowDynamicShadows
        );
        if (tier === 'dynamic') dynamicCount++;
        else bakedCount++;
      }
    }
    return { dynamicCount, bakedCount };
  }

  public getStats(): {
    activeChunks: number;
    totalChunks: number;
    mountedProps: number;
    lodHighCount: number;
    lodMidCount: number;
    totalRegistered: number;
  } {
    let mountedProps = 0;
    for (const list of this.mounted.values()) mountedProps += list.length;
    return {
      activeChunks: this.mounted.size,
      totalChunks: this.chunks.size,
      mountedProps,
      lodHighCount: this.lastLodHighCount,
      lodMidCount: this.lastLodMidCount,
      totalRegistered: this.lastTotalProps,
    };
  }

  public dispose(): void {
    for (const list of this.mounted.values()) {
      for (const item of list) {
        this.scene.remove(item.lod);
        disposeOwnedObject3D(item.lod, this.protectedResources);
      }
    }
    this.mounted.clear();
    this.chunks.clear();
    this.mountQueue = [];
    this.queuedKeys.clear();
  }
}

interface CustomModelEntry {
  id: string;
  name: string;
  root: THREE.Group;
  shadowCasters: THREE.Mesh[];
  contactShadow: THREE.Mesh;
  mixer: THREE.AnimationMixer | null;
  clips: THREE.AnimationClip[];
  activeAction: THREE.AnimationAction | null;
  activeClipIdx: number;
  triangleCount: number;
  x: number;
  y: number;
  z: number;
}

const _box = new THREE.Box3();
const _boxSize = new THREE.Vector3();
const _boxCenter = new THREE.Vector3();

export class AaaAssetManager {
  private scene: THREE.Scene;
  private loader: GLTFLoader;
  private contactShadowTex: THREE.CanvasTexture;
  private customModels: CustomModelEntry[] = [];
  private nextModelSeq = 1;

  constructor(scene: THREE.Scene, contactShadowTex: THREE.CanvasTexture) {
    this.scene = scene;
    this.contactShadowTex = contactShadowTex;
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  public async loadFromFile(
    file: File,
    x: number,
    y: number,
    z: number,
    yaw: number,
    enableShadows: boolean
  ): Promise<LoadedCustomModelSummary> {
    const buffer = await file.arrayBuffer();
    return new Promise((resolve, reject) => {
      this.loader.parse(
        buffer,
        '',
        (gltf) => {
          const model = gltf.scene || gltf.scenes[0];
          if (!model) {
            reject(new Error('GLB/GLTF 檔案內沒有可用的 3D 場景節點'));
            return;
          }

          _box.setFromObject(model);
          _box.getSize(_boxSize);
          _box.getCenter(_boxCenter);

          const norm = computeNormalizedModelTransform(
            _boxSize,
            _box.min,
            _boxCenter,
            8.5
          );

          model.scale.multiplyScalar(norm.scale);
          model.position.set(norm.offsetX, norm.offsetY, norm.offsetZ);

          const shadowCasters: THREE.Mesh[] = [];
          model.traverse((node) => {
            const mesh = node as THREE.Mesh;
            if (mesh.isMesh) {
              mesh.castShadow = enableShadows;
              mesh.receiveShadow = enableShadows;
              shadowCasters.push(mesh);
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const m of mats) {
                if (m && 'envMapIntensity' in m) {
                  (m as THREE.MeshStandardMaterial).envMapIntensity = 1.28;
                }
              }
            }
          });

          const wrapper = new THREE.Group();
          wrapper.position.set(x, y, z);
          wrapper.rotation.y = yaw;
          wrapper.add(model);

          const shadowRadius = Math.max(2.2, Math.min(8, Math.max(_boxSize.x, _boxSize.z) * norm.scale * 0.65));
          const dynamicShadowMat = new THREE.MeshBasicMaterial({
            map: this.contactShadowTex,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
          });
          const bakedShadowMat = new THREE.MeshBasicMaterial({
            map: this.contactShadowTex,
            transparent: true,
            opacity: 0.56,
            depthWrite: false,
          });
          const shadowDisc = new THREE.Mesh(
            new THREE.PlaneGeometry(shadowRadius * 2, shadowRadius * 2),
            enableShadows ? dynamicShadowMat : bakedShadowMat
          );
          shadowDisc.userData.shadowMatPair = {
            dynamic: dynamicShadowMat,
            baked: bakedShadowMat,
          };
          shadowDisc.rotation.x = -Math.PI / 2;
          shadowDisc.position.y = 0.04;
          wrapper.add(shadowDisc);

          this.scene.add(wrapper);

          const clips = gltf.animations || [];
          let mixer: THREE.AnimationMixer | null = null;
          let activeAction: THREE.AnimationAction | null = null;
          if (clips.length > 0) {
            mixer = new THREE.AnimationMixer(model);
            activeAction = mixer.clipAction(clips[0]);
            activeAction.play();
          }

          const triangleCount = countObjectTriangles(model);
          const id = `glb_${this.nextModelSeq++}`;
          const entry: CustomModelEntry = {
            id,
            name: file.name.replace(/\.(glb|gltf)$/i, ''),
            root: wrapper,
            shadowCasters,
            contactShadow: shadowDisc,
            mixer,
            clips,
            activeAction,
            activeClipIdx: 0,
            triangleCount,
            x,
            y,
            z,
          };
          this.customModels.push(entry);
          resolve(this.toSummary(entry));
        },
        (err) => {
          const msg = err instanceof Error ? err.message : String(err);
          if (/DRACO/i.test(msg)) {
            reject(new Error('此 GLB 使用外部 Draco 壓縮，請匯出為標準 GLB 或 Meshopt 壓縮格式'));
          } else {
            reject(new Error(`3D 模型解析失敗：${msg}`));
          }
        }
      );
    });
  }

  public update(dt: number): void {
    for (let i = 0; i < this.customModels.length; i++) {
      const m = this.customModels[i];
      if (m.mixer) {
        m.mixer.update(dt);
      }
    }
  }

  public cycleAnimation(id: string): LoadedCustomModelSummary | null {
    const entry = this.customModels.find((m) => m.id === id);
    if (!entry || !entry.mixer || entry.clips.length <= 1) return entry ? this.toSummary(entry) : null;
    entry.activeAction?.stop();
    entry.activeClipIdx = (entry.activeClipIdx + 1) % entry.clips.length;
    entry.activeAction = entry.mixer.clipAction(entry.clips[entry.activeClipIdx]);
    entry.activeAction.play();
    return this.toSummary(entry);
  }

  public removeModel(id: string): boolean {
    const idx = this.customModels.findIndex((m) => m.id === id);
    if (idx === -1) return false;
    const [entry] = this.customModels.splice(idx, 1);
    entry.mixer?.stopAllAction();
    this.scene.remove(entry.root);
    disposeOwnedObject3D(entry.root);
    return true;
  }

  public getModelPosition(id: string): { x: number; y: number; z: number; name: string } | null {
    const m = this.customModels.find((e) => e.id === id);
    return m ? { x: m.x, y: m.y, z: m.z, name: m.name } : null;
  }

  public getSummaries(): LoadedCustomModelSummary[] {
    return this.customModels.map((m) => this.toSummary(m));
  }

  public getCount(): number {
    return this.customModels.length;
  }

  private toSummary(m: CustomModelEntry): LoadedCustomModelSummary {
    return {
      id: m.id,
      name: m.name,
      x: m.x,
      y: m.y,
      z: m.z,
      triangleCount: m.triangleCount,
      animationCount: m.clips.length,
      activeClipName: m.clips[m.activeClipIdx]?.name || (m.clips.length > 0 ? `動作 ${m.activeClipIdx + 1}` : null),
    };
  }

  public applyShadowLod(
    camX: number,
    camZ: number,
    propDynamicDist: number,
    allowDynamicShadows: boolean
  ): { dynamicCount: number; bakedCount: number } {
    let dynamicCount = 0;
    let bakedCount = 0;
    for (let i = 0; i < this.customModels.length; i++) {
      const m = this.customModels[i];
      const dx = m.x - camX;
      const dz = m.z - camZ;
      const tier = allowDynamicShadows
        ? evaluateShadowLodTier(dx * dx + dz * dz, propDynamicDist)
        : 'baked';
      applyShadowLodVisual(m.shadowCasters, m.contactShadow, tier, allowDynamicShadows);
      if (tier === 'dynamic') dynamicCount++;
      else bakedCount++;
    }
    return { dynamicCount, bakedCount };
  }

  public dispose(): void {
    for (const entry of this.customModels) {
      entry.mixer?.stopAllAction();
      this.scene.remove(entry.root);
      disposeOwnedObject3D(entry.root, new Set([this.contactShadowTex]));
      const pair = entry.contactShadow.userData?.shadowMatPair as
        | { dynamic: THREE.Material; baked: THREE.Material }
        | undefined;
      pair?.dynamic.dispose();
      pair?.baked.dispose();
    }
    this.customModels = [];
  }
}

export function buildAaaStats(
  preset: AaaQualityPreset,
  streamer: AaaChunkStreamer,
  assetManager: AaaAssetManager,
  rendererInfo: THREE.WebGLInfo,
  runtime?: {
    shadowDynamicCount?: number;
    shadowBakedCount?: number;
    ssaoTier?: 'high' | 'medium' | 'low' | 'off';
    ssaoEnabled?: boolean;
    compressedCodec?: 'astc' | 'etc2' | 's3tc' | 'none';
    compressedTexturesCount?: number;
    vramSavedMb?: number;
  }
): AaaStreamingStats {
  const s = streamer.getStats();
  return {
    preset,
    activeChunks: s.activeChunks,
    totalChunks: s.totalChunks,
    mountedProps: s.mountedProps,
    lodHighCount: s.lodHighCount,
    lodMidCount: s.lodMidCount,
    customModelsCount: assetManager.getCount(),
    gpuGeometries: rendererInfo.memory.geometries,
    gpuTextures: rendererInfo.memory.textures,
    gpuTriangles: rendererInfo.render.triangles,
    shadowDynamicCount: runtime?.shadowDynamicCount ?? 0,
    shadowBakedCount: runtime?.shadowBakedCount ?? 0,
    ssaoTier: runtime?.ssaoTier ?? 'off',
    ssaoEnabled: runtime?.ssaoEnabled ?? false,
    compressedCodec: runtime?.compressedCodec ?? 'none',
    compressedTexturesCount: runtime?.compressedTexturesCount ?? 0,
    vramSavedMb: runtime?.vramSavedMb ?? 0,
  };
}
