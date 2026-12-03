import * as THREE from 'three';
import { AaaPrefabCatalogItem } from '../types/game';
import { AaaBuiltInstance, AaaPlacementDescriptor } from './aaaAssetPipeline';
import { HWY61_X } from './worldLayout';

export const AAA_PREFAB_CATALOG: AaaPrefabCatalogItem[] = [
  {
    id: 'harbor_gantry_crane',
    name: '商港重型貨櫃龍門吊車',
    subtitle: '10 部件桁架鋼骨 · 滑車與貨櫃吊臂',
    category: 'harbor',
    showcaseX: -1465,
    showcaseZ: 380,
  },
  {
    id: 'harbor_ferris_wheel',
    name: '港灣霓虹巨型摩天輪',
    subtitle: '雙輪圈鋼索 · 12 座立體恆平座艙',
    category: 'neon',
    showcaseX: -625,
    showcaseZ: -145,
  },
  {
    id: 'neon_harbor_arch',
    name: '布袋賽博觀光牌樓',
    subtitle: '雙簷飛脊雕柱 · 霓虹光管與燈籠陣',
    category: 'neon',
    showcaseX: -128,
    showcaseZ: 44,
  },
  {
    id: 'luxury_yacht',
    name: '三層遠洋豪華海岸遊艇',
    subtitle: '擠出流線船體 · 柚木甲板與雷達拱架',
    category: 'vessel',
    showcaseX: -310,
    showcaseZ: -205,
  },
  {
    id: 'radar_beacon_tower',
    name: '海巡數位雷達燈塔',
    subtitle: '旋轉曲面塔身 · 雙拋物面雷達陣列',
    category: 'coastal',
    showcaseX: -265,
    showcaseZ: -490,
  },
  {
    id: 'coastal_patrol_drone',
    name: '多軸海巡無人偵察機',
    subtitle: '碳纖機身 · 四旋翼導風罩與掃描光束',
    category: 'aviation',
    showcaseX: -96,
    showcaseZ: -24,
  },
];

export interface SharedAaaPalette {
  protectedResources: Set<unknown>;
  concreteMat: THREE.MeshStandardMaterial;
  darkSteelMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  craneOrangeMat: THREE.MeshStandardMaterial;
  containerBlueMat: THREE.MeshStandardMaterial;
  containerRedMat: THREE.MeshStandardMaterial;
  vermilionMat: THREE.MeshStandardMaterial;
  hullWhiteMat: THREE.MeshPhysicalMaterial;
  teakDeckMat: THREE.MeshStandardMaterial;
  tintedGlassMat: THREE.MeshPhysicalMaterial;
  neonCyanMat: THREE.MeshStandardMaterial;
  neonAmberMat: THREE.MeshStandardMaterial;
  neonRoseMat: THREE.MeshStandardMaterial;
  plaqueMat: THREE.MeshStandardMaterial;
  shadowDiscMat: THREE.MeshBasicMaterial;
  shadowDiscBakedMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

function makeBrushedSteelCanvasTex(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#364152';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const shade = 48 + ((y * 19) % 24);
    ctx.fillStyle = `rgb(${shade},${shade + 8},${shade + 16})`;
    ctx.fillRect(0, y, 256, 1);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 248, 248);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeTeakDeckCanvasTex(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8b5e3c';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? '#976944' : '#7f5434';
    ctx.fillRect(0, y, 256, 14);
    ctx.fillStyle = '#241a14';
    ctx.fillRect(0, y + 14, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeHarborPlaqueCanvasTex(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 160);
  grad.addColorStop(0, '#091426');
  grad.addColorStop(0.5, '#132743');
  grad.addColorStop(1, '#091426');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 46px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('布袋海港 · BUDAI COAST', 256, 84);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 22px "Chakra Petch", sans-serif';
  ctx.fillText('CHIAYI MARITIME DISTRICT', 256, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createSharedAaaPalette(
  maxAnisotropy: number,
  contactShadowTex: THREE.CanvasTexture
): SharedAaaPalette {
  const protectedResources = new Set<unknown>();
  const reg = <T,>(res: T): T => {
    protectedResources.add(res);
    return res;
  };

  const steelTex = reg(makeBrushedSteelCanvasTex(maxAnisotropy));
  const teakTex = reg(makeTeakDeckCanvasTex(maxAnisotropy));
  const plaqueTex = reg(makeHarborPlaqueCanvasTex(maxAnisotropy));
  protectedResources.add(contactShadowTex);

  const concreteMat = reg(
    new THREE.MeshStandardMaterial({
      color: 0x6b7280,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.7,
    })
  );
  const darkSteelMat = reg(
    new THREE.MeshStandardMaterial({
      map: steelTex,
      color: 0x4b5563,
      roughness: 0.3,
      metalness: 0.86,
      envMapIntensity: 1.35,
    })
  );
  const chromeMat = reg(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.14,
      metalness: 0.96,
      envMapIntensity: 1.55,
    })
  );
  const craneOrangeMat = reg(
    new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.42,
      metalness: 0.34,
      envMapIntensity: 1.15,
    })
  );
  const containerBlueMat = reg(
    new THREE.MeshStandardMaterial({
      color: 0x0369a1,
      roughness: 0.52,
      metalness: 0.25,
      envMapIntensity: 1.0,
    })
  );
  const containerRedMat = reg(
    new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.54,
      metalness: 0.22,
      envMapIntensity: 1.0,
    })
  );
  const vermilionMat = reg(
    new THREE.MeshStandardMaterial({
      color: 0xc22727,
      roughness: 0.38,
      metalness: 0.24,
      envMapIntensity: 1.15,
    })
  );
  const hullWhiteMat = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.45,
    })
  );
  const teakDeckMat = reg(
    new THREE.MeshStandardMaterial({
      map: teakTex,
      roughness: 0.64,
      metalness: 0.04,
      envMapIntensity: 0.85,
    })
  );
  const tintedGlassMat = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0x082f49,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.86,
      envMapIntensity: 1.6,
    })
  );
  const neonCyanMat = reg(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.85,
      roughness: 0.22,
      metalness: 0.1,
    })
  );
  const neonAmberMat = reg(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.85,
      roughness: 0.22,
      metalness: 0.1,
    })
  );
  const neonRoseMat = reg(
    new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.9,
      roughness: 0.22,
      metalness: 0.1,
    })
  );
  const plaqueMat = reg(
    new THREE.MeshStandardMaterial({
      map: plaqueTex,
      emissiveMap: plaqueTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.85,
      roughness: 0.3,
      metalness: 0.2,
    })
  );
  const shadowDiscMat = reg(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const shadowDiscBakedMat = reg(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  shadowDiscMat.userData.bakedMat = shadowDiscBakedMat;
  shadowDiscMat.userData.dynamicMat = shadowDiscMat;

  return {
    protectedResources,
    concreteMat,
    darkSteelMat,
    chromeMat,
    craneOrangeMat,
    containerBlueMat,
    containerRedMat,
    vermilionMat,
    hullWhiteMat,
    teakDeckMat,
    tintedGlassMat,
    neonCyanMat,
    neonAmberMat,
    neonRoseMat,
    plaqueMat,
    shadowDiscMat,
    shadowDiscBakedMat,
    dispose: () => {
      for (const item of protectedResources) {
        if (item === contactShadowTex) continue;
        const disposable = item as { dispose?: () => void };
        disposable.dispose?.();
      }
      protectedResources.clear();
    },
  };
}

function addContactShadow(
  parent: THREE.Group,
  radius: number,
  mat: THREE.MeshBasicMaterial
): void {
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.04;
  disc.userData.isContactShadow = true;
  if (mat.userData?.dynamicMat && mat.userData?.bakedMat) {
    disc.userData.shadowMatPair = {
      dynamic: mat.userData.dynamicMat,
      baked: mat.userData.bakedMat,
    };
  }
  parent.add(disc);
}

function setShadowFlags(group: THREE.Object3D, cast: boolean): void {
  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = cast;
      o.receiveShadow = cast;
    }
  });
}

function buildHarborGantryCrane(
  pal: SharedAaaPalette,
  enableShadows: boolean
): AaaBuiltInstance {
  const lod = new THREE.LOD();
  const hi = new THREE.Group();
  const mid = new THREE.Group();

  addContactShadow(hi, 14, pal.shadowDiscMat);

  // 1. Concrete Wheel Bogies + 4 Beveled Main Portal Legs
  const legCoords: Array<[number, number]> = [
    [-7.5, -5.5],
    [7.5, -5.5],
    [-7.5, 5.5],
    [7.5, 5.5],
  ];
  const bogieGeo = new THREE.BoxGeometry(3.8, 1.4, 2.2);
  const legGeo = new THREE.BoxGeometry(1.5, 22, 1.5);
  for (const [lx, lz] of legCoords) {
    const bogie = new THREE.Mesh(bogieGeo, pal.darkSteelMat);
    bogie.position.set(lx, 0.7, lz);
    hi.add(bogie);
    const leg = new THREE.Mesh(legGeo, pal.craneOrangeMat);
    leg.position.set(lx, 11.4, lz);
    hi.add(leg);
  }

  // 2. Lower & Mid Bracing Beams
  const sillGeo = new THREE.BoxGeometry(16.5, 1.3, 1.4);
  for (const sz of [-5.5, 5.5]) {
    const sill = new THREE.Mesh(sillGeo, pal.darkSteelMat);
    sill.position.set(0, 6.2, sz);
    hi.add(sill);
  }

  // 3. Upper Extruded Main Boom Truss (cantilevering over harbor water)
  const boomShape = new THREE.Shape();
  boomShape.moveTo(-22, 0);
  boomShape.lineTo(14, 0);
  boomShape.lineTo(12, 2.6);
  boomShape.lineTo(-18, 2.6);
  boomShape.closePath();
  const boomGeo = new THREE.ExtrudeGeometry(boomShape, {
    depth: 11.6,
    bevelEnabled: true,
    bevelThickness: 0.25,
    bevelSize: 0.2,
    bevelSegments: 2,
  });
  boomGeo.translate(0, 0, -5.8);
  const boom = new THREE.Mesh(boomGeo, pal.craneOrangeMat);
  boom.position.set(0, 21.5, 0);
  hi.add(boom);

  // 4. Apex A-Frame Mast & Stay Cables (TubeGeometry)
  const apex = new THREE.Mesh(new THREE.BoxGeometry(2.2, 11, 12.2), pal.craneOrangeMat);
  apex.position.set(2, 29, 0);
  hi.add(apex);

  for (const cz of [-4.6, 4.6]) {
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2, 34.2, cz),
      new THREE.Vector3(-9, 29.2, cz),
      new THREE.Vector3(-21, 24.1, cz),
    ]);
    const cable = new THREE.Mesh(
      new THREE.TubeGeometry(cableCurve, 12, 0.14, 6, false),
      pal.chromeMat
    );
    hi.add(cable);
  }

  // 5. Sliding Trolley + Glass Operator Cabin + Container Spreader (animated)
  const trolleyGroup = new THREE.Group();
  trolleyGroup.position.set(-10, 20.6, 0);

  const trolleyFrame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.4, 8.4), pal.darkSteelMat);
  trolleyGroup.add(trolleyFrame);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.5, 3.0), pal.tintedGlassMat);
  cab.position.set(-1.6, -1.9, 3.2);
  trolleyGroup.add(cab);

  const hoistGroup = new THREE.Group();
  const ropeGeo = new THREE.CylinderGeometry(0.08, 0.08, 8.5, 6);
  for (const [rx, rz] of [
    [-2.4, -1.0],
    [2.4, -1.0],
    [-2.4, 1.0],
    [2.4, 1.0],
  ]) {
    const rope = new THREE.Mesh(ropeGeo, pal.chromeMat);
    rope.position.set(rx, -4.4, rz);
    hoistGroup.add(rope);
  }

  const spreader = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.7, 2.7), pal.neonAmberMat);
  spreader.position.set(0, -8.8, 0);
  hoistGroup.add(spreader);

  const container = new THREE.Mesh(new THREE.BoxGeometry(6.1, 2.7, 2.5), pal.containerBlueMat);
  container.position.set(0, -10.5, 0);
  hoistGroup.add(container);

  trolleyGroup.add(hoistGroup);
  hi.add(trolleyGroup);

  // 6. Twin Aviation Warning Beacons
  const beaconGeo = new THREE.SphereGeometry(0.45, 10, 8);
  const bL = new THREE.Mesh(beaconGeo, pal.neonRoseMat);
  bL.position.set(2, 35.1, -5.5);
  const bR = bL.clone();
  bR.position.z = 5.5;
  hi.add(bL, bR);

  // Mid LOD silhouette
  const midPortal = new THREE.Mesh(new THREE.BoxGeometry(16, 23, 12), pal.craneOrangeMat);
  midPortal.position.y = 11.5;
  const midBoom = new THREE.Mesh(new THREE.BoxGeometry(36, 2.8, 12), pal.craneOrangeMat);
  midBoom.position.set(-4, 22.8, 0);
  mid.add(midPortal, midBoom);

  setShadowFlags(hi, enableShadows);
  lod.addLevel(hi, 0);
  lod.addLevel(mid, 240);

  return {
    object: lod,
    animate: (_dt, elapsed) => {
      trolleyGroup.position.x = -10 + Math.sin(elapsed * 0.45) * 5.2;
      hoistGroup.position.y = Math.sin(elapsed * 0.9) * 1.4;
      hoistGroup.rotation.z = Math.sin(elapsed * 1.3) * 0.025;
    },
  };
}

function buildHarborFerrisWheel(
  pal: SharedAaaPalette,
  enableShadows: boolean
): AaaBuiltInstance {
  const lod = new THREE.LOD();
  const hi = new THREE.Group();
  const mid = new THREE.Group();

  addContactShadow(hi, 15, pal.shadowDiscMat);

  // 1. Concrete Plinth Base
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 13, 1.4, 24), pal.concreteMat);
  plinth.position.y = 0.7;
  hi.add(plinth);

  // 2. Twin A-Frame Support Legs
  const legGeo = new THREE.CylinderGeometry(0.48, 0.72, 23.5, 10);
  const legConfigs: Array<[number, number, number]> = [
    [-5.6, -4.4, 0.24],
    [5.6, -4.4, -0.24],
    [-5.6, 4.4, 0.24],
    [5.6, 4.4, -0.24],
  ];
  for (const [lx, lz, rz] of legConfigs) {
    const leg = new THREE.Mesh(legGeo, pal.darkSteelMat);
    leg.position.set(lx, 11.8, lz);
    leg.rotation.z = rz;
    hi.add(leg);
  }

  // 3. Lathe Hub Axle
  const hubPts = [
    new THREE.Vector2(0, -5.2),
    new THREE.Vector2(1.8, -4.8),
    new THREE.Vector2(2.4, -1.5),
    new THREE.Vector2(2.4, 1.5),
    new THREE.Vector2(1.8, 4.8),
    new THREE.Vector2(0, 5.2),
  ];
  const hubGeo = new THREE.LatheGeometry(hubPts, 18);
  hubGeo.rotateX(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, pal.chromeMat);
  hub.position.set(0, 21.8, 0);
  hi.add(hub);

  // 4. Rotating Wheel Assembly + 12 Upright Gondolas
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0, 21.8, 0);

  const rimGeo = new THREE.TorusGeometry(15.2, 0.38, 10, 40);
  const innerRimGeo = new THREE.TorusGeometry(11.4, 0.24, 8, 36);
  for (const rz of [-2.0, 2.0]) {
    const outerRim = new THREE.Mesh(rimGeo, pal.neonCyanMat);
    outerRim.position.z = rz;
    const innerRim = new THREE.Mesh(innerRimGeo, pal.chromeMat);
    innerRim.position.z = rz;
    wheelGroup.add(outerRim, innerRim);
  }

  const gondolas: THREE.Group[] = [];
  const spokeGeo = new THREE.CylinderGeometry(0.11, 0.11, 15.2, 6);
  const podGeo = new THREE.CylinderGeometry(1.15, 0.95, 2.1, 10);
  const podCapGeo = new THREE.SphereGeometry(1.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const podMats = [pal.neonAmberMat, pal.neonRoseMat, pal.neonCyanMat];

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, pal.chromeMat);
    spoke.position.set(Math.cos(a) * 7.6, Math.sin(a) * 7.6, 0);
    spoke.rotation.z = a - Math.PI / 2;
    wheelGroup.add(spoke);

    const gondola = new THREE.Group();
    gondola.position.set(Math.cos(a) * 15.2, Math.sin(a) * 15.2, 0);
    const cabin = new THREE.Mesh(podGeo, pal.tintedGlassMat);
    cabin.position.y = -1.3;
    const roof = new THREE.Mesh(podCapGeo, podMats[i % podMats.length]);
    roof.position.y = -0.25;
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 6), pal.chromeMat);
    hanger.position.y = -0.6;
    gondola.add(hanger, cabin, roof);
    wheelGroup.add(gondola);
    gondolas.push(gondola);
  }

  hi.add(wheelGroup);

  // Mid LOD silhouette
  const midRing = new THREE.Mesh(new THREE.TorusGeometry(15.2, 0.85, 8, 24), pal.neonCyanMat);
  midRing.position.set(0, 21.8, 0);
  const midStand = new THREE.Mesh(new THREE.BoxGeometry(10, 21, 5), pal.darkSteelMat);
  midStand.position.set(0, 10.5, 0);
  mid.add(midRing, midStand);

  setShadowFlags(hi, enableShadows);
  lod.addLevel(hi, 0);
  lod.addLevel(mid, 280);

  return {
    object: lod,
    animate: (dt) => {
      wheelGroup.rotation.z += dt * 0.24;
      for (let i = 0; i < gondolas.length; i++) {
        gondolas[i].rotation.z = -wheelGroup.rotation.z;
      }
    },
  };
}

function buildNeonHarborArch(
  pal: SharedAaaPalette,
  enableShadows: boolean
): AaaBuiltInstance {
  const lod = new THREE.LOD();
  const hi = new THREE.Group();
  const mid = new THREE.Group();

  addContactShadow(hi, 12, pal.shadowDiscMat);

  // 1. Stone Plinths + Flared Lathe Pillars
  const pillarPts = [
    new THREE.Vector2(1.25, 0),
    new THREE.Vector2(1.25, 1.2),
    new THREE.Vector2(0.85, 1.6),
    new THREE.Vector2(0.74, 8.2),
    new THREE.Vector2(1.05, 8.8),
    new THREE.Vector2(0.65, 9.2),
  ];
  const pillarGeo = new THREE.LatheGeometry(pillarPts, 14);
  for (const px of [-8.2, 8.2]) {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.2, 2.8), pal.concreteMat);
    plinth.position.set(px, 0.6, 0);
    const pillar = new THREE.Mesh(pillarGeo, pal.vermilionMat);
    pillar.position.set(px, 0.8, 0);
    hi.add(plinth, pillar);
  }

  // 2. Curved Extruded Upturned Eave Roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-11.8, 0);
  roofShape.quadraticCurveTo(0, 2.1, 11.8, 0);
  roofShape.lineTo(10.6, 1.6);
  roofShape.quadraticCurveTo(0, 3.6, -10.6, 1.6);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 3.2,
    bevelEnabled: true,
    bevelThickness: 0.22,
    bevelSize: 0.2,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 0, -1.6);
  const mainRoof = new THREE.Mesh(roofGeo, pal.darkSteelMat);
  mainRoof.position.set(0, 9.4, 0);
  hi.add(mainRoof);

  const upperRoof = new THREE.Mesh(roofGeo, pal.vermilionMat);
  upperRoof.scale.set(0.68, 0.72, 0.86);
  upperRoof.position.set(0, 12.1, 0);
  hi.add(upperRoof);

  // 3. Illuminated Digital Harbor Signboard
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(10.8, 2.9, 0.65), pal.plaqueMat);
  plaque.position.set(0, 8.1, 0);
  hi.add(plaque);

  // 4. Swept Neon Arch Tube + Hanging Lanterns
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-7.4, 6.2, 0.9),
    new THREE.Vector3(-4.2, 9.8, 1.2),
    new THREE.Vector3(0, 10.6, 1.2),
    new THREE.Vector3(4.2, 9.8, 1.2),
    new THREE.Vector3(7.4, 6.2, 0.9),
  ]);
  const neonTube = new THREE.Mesh(
    new THREE.TubeGeometry(archCurve, 24, 0.16, 8, false),
    pal.neonCyanMat
  );
  hi.add(neonTube);

  const lanternGroup = new THREE.Group();
  const lanternGeo = new THREE.SphereGeometry(0.45, 10, 8);
  lanternGeo.scale(1, 1.35, 1);
  for (const lx of [-6.0, -3.6, 3.6, 6.0]) {
    const l = new THREE.Mesh(lanternGeo, pal.neonAmberMat);
    l.position.set(lx, 7.2, 1.45);
    lanternGroup.add(l);
  }
  hi.add(lanternGroup);

  // Mid LOD
  const midCols = new THREE.Mesh(new THREE.BoxGeometry(18, 2.6, 3.0), pal.vermilionMat);
  midCols.position.set(0, 9.5, 0);
  const midL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 9.5, 1.6), pal.vermilionMat);
  midL.position.set(-8.2, 4.75, 0);
  const midR = midL.clone();
  midR.position.x = 8.2;
  mid.add(midCols, midL, midR);

  setShadowFlags(hi, enableShadows);
  lod.addLevel(hi, 0);
  lod.addLevel(mid, 220);

  return {
    object: lod,
    animate: (_dt, elapsed) => {
      lanternGroup.rotation.z = Math.sin(elapsed * 1.8) * 0.03;
    },
  };
}

function buildLuxuryYacht(
  pal: SharedAaaPalette,
  enableShadows: boolean
): AaaBuiltInstance {
  const lod = new THREE.LOD();
  const hi = new THREE.Group();
  const mid = new THREE.Group();

  // 1. Extruded Flared Yacht Hull (bottom-center pivot)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -14.5);
  hullShape.quadraticCurveTo(3.6, -7.5, 3.8, 3.5);
  hullShape.lineTo(3.2, 12.5);
  hullShape.lineTo(-3.2, 12.5);
  hullShape.lineTo(-3.8, 3.5);
  hullShape.quadraticCurveTo(-3.6, -7.5, 0, -14.5);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 3.1,
    bevelEnabled: true,
    bevelThickness: 0.45,
    bevelSize: 0.35,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.translate(0, 3.1, 0);
  const hull = new THREE.Mesh(hullGeo, pal.hullWhiteMat);
  hi.add(hull);

  // 2. Teak Foredeck & Stern Swim Platform
  const teak = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.25, 22), pal.teakDeckMat);
  teak.position.set(0, 3.22, 0.8);
  hi.add(teak);

  // 3. Lower & Upper Wrap-Around Glass Superstructure
  const mainSaloon = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.4, 12.6), pal.tintedGlassMat);
  mainSaloon.position.set(0, 4.45, 2.2);
  const saloonRoof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.45, 13.8), pal.hullWhiteMat);
  saloonRoof.position.set(0, 5.75, 2.4);
  hi.add(mainSaloon, saloonRoof);

  const flyBridge = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.5, 7.6), pal.tintedGlassMat);
  flyBridge.position.set(0, 6.5, 3.4);
  const flyRoof = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.35, 8.2), pal.hullWhiteMat);
  flyRoof.position.set(0, 7.35, 3.6);
  hi.add(flyBridge, flyRoof);

  // 4. Swept Radar Arch (TubeGeometry) + Rotating Marine Radar
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.1, 7.4, 5.2),
    new THREE.Vector3(-1.4, 9.6, 6.2),
    new THREE.Vector3(1.4, 9.6, 6.2),
    new THREE.Vector3(2.1, 7.4, 5.2),
  ]);
  const radarArch = new THREE.Mesh(
    new THREE.TubeGeometry(archCurve, 16, 0.18, 8, false),
    pal.hullWhiteMat
  );
  hi.add(radarArch);

  const radarBar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 0.4), pal.chromeMat);
  radarBar.position.set(0, 9.95, 6.2);
  hi.add(radarBar);

  // 5. Underwater Neon Wake Accent & Chrome Bow Railing
  const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.18, 22), pal.neonCyanMat);
  neonStrip.position.set(0, 0.4, 1.2);
  hi.add(neonStrip);

  // Mid LOD
  const midHull = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.2, 26), pal.hullWhiteMat);
  midHull.position.set(0, 1.6, 0);
  const midDeck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.4, 13), pal.tintedGlassMat);
  midDeck.position.set(0, 4.9, 2.4);
  mid.add(midHull, midDeck);

  setShadowFlags(hi, enableShadows);
  lod.addLevel(hi, 0);
  lod.addLevel(mid, 250);

  return {
    object: lod,
    animate: (dt, elapsed) => {
      hi.position.y = Math.sin(elapsed * 1.45) * 0.22;
      hi.rotation.z = Math.sin(elapsed * 1.1) * 0.028;
      hi.rotation.x = Math.cos(elapsed * 0.9) * 0.016;
      radarBar.rotation.y += dt * 3.1;
    },
  };
}

function buildRadarBeaconTower(
  pal: SharedAaaPalette,
  enableShadows: boolean
): AaaBuiltInstance {
  const lod = new THREE.LOD();
  const hi = new THREE.Group();
  const mid = new THREE.Group();

  addContactShadow(hi, 8.5, pal.shadowDiscMat);

  // 1. Sculpted Lighthouse Lathe Shaft
  const pts = [
    new THREE.Vector2(4.4, 0),
    new THREE.Vector2(4.1, 2.4),
    new THREE.Vector2(2.6, 16),
    new THREE.Vector2(3.6, 18),
    new THREE.Vector2(3.6, 19.2),
    new THREE.Vector2(2.1, 19.6),
    new THREE.Vector2(2.1, 23.2),
    new THREE.Vector2(2.9, 23.8),
    new THREE.Vector2(0.1, 26.5),
  ];
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), pal.hullWhiteMat);
  hi.add(shaft);

  // 2. Crimson Coastal Stripes & Glowing Lantern Glass
  const band = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.28, 3.6, 20), pal.vermilionMat);
  band.position.y = 10;
  hi.add(band);

  const lanternLens = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 2.8, 16), pal.neonAmberMat);
  lanternLens.position.y = 21.4;
  hi.add(lanternLens);

  // 3. Rotating Parabolic Radar Array
  const radarPivot = new THREE.Group();
  radarPivot.position.set(0, 26.8, 0);
  const dishPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(1.4, 0.3),
    new THREE.Vector2(2.2, 1.1),
  ];
  const dishGeo = new THREE.LatheGeometry(dishPts, 16);
  dishGeo.rotateX(Math.PI / 2);
  const dish = new THREE.Mesh(dishGeo, pal.chromeMat);
  const radarBoom = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.35, 0.45), pal.neonCyanMat);
  radarBoom.position.y = 1.6;
  radarPivot.add(dish, radarBoom);
  hi.add(radarPivot);

  // Mid LOD
  const midBody = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 4.2, 24, 12), pal.hullWhiteMat);
  midBody.position.y = 12;
  const midBeacon = new THREE.Mesh(new THREE.SphereGeometry(2.2, 10, 8), pal.neonAmberMat);
  midBeacon.position.y = 22.5;
  mid.add(midBody, midBeacon);

  setShadowFlags(hi, enableShadows);
  lod.addLevel(hi, 0);
  lod.addLevel(mid, 260);

  return {
    object: lod,
    animate: (dt) => {
      radarPivot.rotation.y += dt * 1.9;
    },
  };
}

function buildCoastalPatrolDrone(
  pal: SharedAaaPalette,
  enableShadows: boolean
): AaaBuiltInstance {
  const lod = new THREE.LOD();
  const hi = new THREE.Group();
  const mid = new THREE.Group();

  const hoverGroup = new THREE.Group();
  hoverGroup.position.y = 22;

  // 1. Sleek Carbon-Fiber Fuselage
  const pod = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 3.8), pal.darkSteelMat);
  hoverGroup.add(pod);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), pal.tintedGlassMat);
  nose.position.set(0, -0.35, 1.6);
  hoverGroup.add(nose);

  const statusStripe = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.18, 2.6), pal.neonCyanMat);
  statusStripe.position.y = 0.25;
  hoverGroup.add(statusStripe);

  // 2. 4 Swept Rotor Arms + Ducted Fans
  const rotors: THREE.Mesh[] = [];
  const ductGeo = new THREE.TorusGeometry(1.15, 0.14, 8, 18);
  ductGeo.rotateX(Math.PI / 2);
  const bladeGeo = new THREE.BoxGeometry(2.05, 0.06, 0.22);

  const armTargets: Array<[number, number]> = [
    [-2.8, -2.5],
    [2.8, -2.5],
    [-2.8, 2.5],
    [2.8, 2.5],
  ];
  for (const [ax, az] of armTargets) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ax * 0.25, 0, az * 0.25),
      new THREE.Vector3(ax, 0.35, az),
    ]);
    const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, 0.13, 6, false), pal.chromeMat);
    const duct = new THREE.Mesh(ductGeo, pal.craneOrangeMat);
    duct.position.set(ax, 0.45, az);
    const blade = new THREE.Mesh(bladeGeo, pal.chromeMat);
    blade.position.set(ax, 0.45, az);
    rotors.push(blade);
    hoverGroup.add(arm, duct, blade);
  }

  // 3. Subtle Searchlight Cone
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(5.5, 18, 16, 1, true), coneMat);
  cone.position.set(0, -9.5, 0.8);
  hoverGroup.add(cone);

  hi.add(hoverGroup);

  const midDrone = new THREE.Mesh(new THREE.BoxGeometry(6, 1.4, 6), pal.neonCyanMat);
  midDrone.position.y = 22;
  mid.add(midDrone);

  setShadowFlags(hi, enableShadows);
  lod.addLevel(hi, 0);
  lod.addLevel(mid, 210);

  return {
    object: lod,
    animate: (dt, elapsed) => {
      hoverGroup.position.x = Math.cos(elapsed * 0.55) * 9.5;
      hoverGroup.position.z = Math.sin(elapsed * 0.55) * 9.5;
      hoverGroup.position.y = 22 + Math.sin(elapsed * 2.1) * 1.25;
      hoverGroup.rotation.y = -elapsed * 0.55;
      hoverGroup.rotation.z = 0.08;
      for (let i = 0; i < rotors.length; i++) {
        rotors[i].rotation.y += dt * (i % 2 === 0 ? 22 : -22);
      }
    },
  };
}

export function buildAaaPrefabInstance(
  prefabId: string,
  pal: SharedAaaPalette,
  enableShadows: boolean
): AaaBuiltInstance | null {
  switch (prefabId) {
    case 'harbor_gantry_crane':
      return buildHarborGantryCrane(pal, enableShadows);
    case 'harbor_ferris_wheel':
      return buildHarborFerrisWheel(pal, enableShadows);
    case 'neon_harbor_arch':
      return buildNeonHarborArch(pal, enableShadows);
    case 'luxury_yacht':
      return buildLuxuryYacht(pal, enableShadows);
    case 'radar_beacon_tower':
      return buildRadarBeaconTower(pal, enableShadows);
    case 'coastal_patrol_drone':
      return buildCoastalPatrolDrone(pal, enableShadows);
    default:
      return null;
  }
}

export function createBudaiAaaPlacements(
  groundHeightAt: (x: number, z: number, currentY?: number) => number
): AaaPlacementDescriptor[] {
  const raw: Array<Omit<AaaPlacementDescriptor, 'uid' | 'y'> & { seaLevel?: boolean }> = [
    // Commercial Port Heavy Container Gantry Cranes (布袋商港碼頭區)
    { prefabId: 'harbor_gantry_crane', x: -1465, z: 365, yaw: 0, scale: 1.0 },
    { prefabId: 'harbor_gantry_crane', x: -1465, z: 455, yaw: 0, scale: 1.0 },
    { prefabId: 'harbor_gantry_crane', x: -1465, z: 545, yaw: 0, scale: 1.0 },

    // Waterfront Neon Ferris Wheels
    { prefabId: 'harbor_ferris_wheel', x: -625, z: -145, yaw: Math.PI / 2, scale: 0.95 },
    { prefabId: 'harbor_ferris_wheel', x: -162, z: 98, yaw: Math.PI / 3, scale: 0.9 },

    // Cyber Harbor Tourist Arches
    { prefabId: 'neon_harbor_arch', x: -128, z: 44, yaw: Math.PI / 2, scale: 0.95 },
    { prefabId: 'neon_harbor_arch', x: -1365, z: 9985, yaw: 0, scale: 0.92 },

    // Anchored Coastal Luxury Yachts (offshore sea level)
    { prefabId: 'luxury_yacht', x: -310, z: -205, yaw: 0.4, scale: 1.0, seaLevel: true },
    { prefabId: 'luxury_yacht', x: -385, z: 280, yaw: -0.35, scale: 1.05, seaLevel: true },
    { prefabId: 'luxury_yacht', x: -1540, z: 4880, yaw: 0.85, scale: 1.0, seaLevel: true },

    // Radar Lighthouses & Breakwater Beacons
    { prefabId: 'radar_beacon_tower', x: -265, z: -490, yaw: 0, scale: 1.0 },
    { prefabId: 'radar_beacon_tower', x: -1760, z: 4950, yaw: 0.4, scale: 1.0 },
    { prefabId: 'radar_beacon_tower', x: -1550, z: 10280, yaw: -0.3, scale: 1.0 },

    // Autonomous Coastal Patrol Drones
    { prefabId: 'coastal_patrol_drone', x: -96, z: -24, yaw: 0, scale: 1.0 },
    { prefabId: 'coastal_patrol_drone', x: -1480, z: 420, yaw: 0.5, scale: 1.0 },
    { prefabId: 'coastal_patrol_drone', x: HWY61_X, z: -45, yaw: 0, scale: 1.0 },
  ];

  return raw.map((item, idx) => ({
    uid: `world_${item.prefabId}_${idx}`,
    prefabId: item.prefabId,
    x: item.x,
    y: item.seaLevel ? -1.3 : groundHeightAt(item.x, item.z, 0),
    z: item.z,
    yaw: item.yaw,
    scale: item.scale,
  }));
}
