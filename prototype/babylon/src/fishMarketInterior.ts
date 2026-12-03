import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { Scene } from '@babylonjs/core/scene';

export interface FishMarketRefs {
  root: TransformNode;
  interiorLight: PointLight;
  signMat: StandardMaterial;
  actionZonePos: Vector3;
  isInside: (x: number, y: number, z: number) => boolean;
  update: (elapsed: number, px: number, py: number, pz: number, signEmissive: number) => void;
}

function createSignTexture(scene: Scene, title: string, sub: string, bg: string): DynamicTexture {
  const tex = new DynamicTexture('fishMarketSignTex', { width: 512, height: 128 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 62);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.fillText(sub, 256, 98);
  tex.update(true);
  return tex;
}

function createTileTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('fishFloorTileTex', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);
  ctx.strokeStyle = 'rgba(15,23,42,0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);
  tex.update(true);
  tex.wrapU = 1;
  tex.wrapV = 1;
  tex.uScale = 7;
  tex.vScale = 6;
  return tex;
}

export function buildFishMarketInterior(scene: Scene, shadowGen: ShadowGenerator): FishMarketRefs {
  const cx = -68;
  const cz = -7;
  const w = 28;
  const d = 24;
  const wallH = 6.0;
  const wallThick = 0.44;
  const doorW = 5.4;
  const doorH = 4.2;

  const root = new TransformNode('fishMarketRoot', scene);
  root.position.set(cx, 0, cz);

  const wallMat = new PBRMaterial('fmWallMat', scene);
  wallMat.albedoColor = Color3.FromHexString('#dbe2ea');
  wallMat.roughness = 0.78;
  wallMat.metallic = 0.04;

  const trimMat = new PBRMaterial('fmTrimMat', scene);
  trimMat.albedoColor = Color3.FromHexString('#334155');
  trimMat.roughness = 0.55;
  trimMat.metallic = 0.35;

  const roofMat = new PBRMaterial('fmRoofMat', scene);
  roofMat.albedoColor = Color3.FromHexString('#0f766e');
  roofMat.roughness = 0.44;
  roofMat.metallic = 0.45;

  const floorMat = new PBRMaterial('fmFloorMat', scene);
  floorMat.albedoTexture = createTileTexture(scene);
  floorMat.roughness = 0.62;
  floorMat.metallic = 0.02;

  const glassMat = new PBRMaterial('fmGlassMat', scene);
  glassMat.albedoColor = Color3.FromHexString('#7dd3fc');
  glassMat.roughness = 0.12;
  glassMat.alpha = 0.45;

  const addStaticBox = (
    name: string,
    sx: number,
    sy: number,
    sz: number,
    lx: number,
    ly: number,
    lz: number,
    mat: PBRMaterial | StandardMaterial,
    collider = true,
    castShadow = true
  ) => {
    const m = CreateBox(name, { width: sx, height: sy, depth: sz }, scene);
    m.position.set(cx + lx, ly, cz + lz);
    m.material = mat;
    m.receiveShadows = true;
    if (castShadow) shadowGen.addShadowCaster(m);
    if (collider) {
      new PhysicsAggregate(m, PhysicsShapeType.BOX, { mass: 0, friction: 0.6 }, scene);
    }
    return m;
  };

  // Tile floor
  addStaticBox('fmFloor', w - 0.1, 0.12, d - 0.1, 0, 0.06, 0, floorMat, false, false);

  // Build 4 exterior walls with South (Zhongshan Rd) & West (Harbor Pier) doorways
  const buildWall = (side: 'north' | 'south' | 'east' | 'west', hasDoor: boolean) => {
    const isEW = side === 'north' || side === 'south';
    const sign = side === 'south' || side === 'east' ? 1 : -1;
    const len = isEW ? w : d;
    const off = (isEW ? d : w) / 2 - wallThick / 2;

    if (hasDoor) {
      const sideLen = (len - doorW) / 2;
      const along = doorW / 2 + sideLen / 2;
      [-along, along].forEach((pos, idx) => {
        addStaticBox(
          `fmWall_${side}_${idx}`,
          isEW ? sideLen : wallThick,
          wallH,
          isEW ? wallThick : sideLen,
          isEW ? pos : sign * off,
          wallH / 2,
          isEW ? sign * off : pos,
          wallMat
        );
      });
      // Lintel above doorway
      const lintelH = wallH - doorH;
      addStaticBox(
        `fmLintel_${side}`,
        isEW ? doorW : wallThick,
        lintelH,
        isEW ? wallThick : doorW,
        isEW ? 0 : sign * off,
        doorH + lintelH / 2,
        isEW ? sign * off : 0,
        wallMat
      );
      // Door posts & open glass leaves
      [-doorW / 2, doorW / 2].forEach((dp, idx) => {
        addStaticBox(
          `fmPost_${side}_${idx}`,
          0.2,
          doorH,
          wallThick + 0.12,
          isEW ? dp : sign * off,
          doorH / 2,
          isEW ? sign * off : dp,
          trimMat,
          false
        );
      });
    } else {
      addStaticBox(
        `fmWall_${side}`,
        isEW ? len : wallThick,
        wallH,
        isEW ? wallThick : len,
        isEW ? 0 : sign * off,
        wallH / 2,
        isEW ? sign * off : 0,
        wallMat
      );
      // Decorative window band
      addStaticBox(
        `fmWin_${side}`,
        isEW ? len * 0.52 : wallThick + 0.08,
        1.4,
        isEW ? wallThick + 0.08 : len * 0.52,
        isEW ? 0 : sign * off,
        2.8,
        isEW ? sign * off : 0,
        glassMat,
        false,
        false
      );
    }
  };

  buildWall('north', false);
  buildWall('east', false);
  buildWall('south', true);
  buildWall('west', true);

  // Arched teal roof
  const archR = w * 0.54;
  const roof = CreateCylinder(
    'fmRoof',
    { diameter: archR * 2, height: d + 1.6, tessellation: 18, arc: 0.5 },
    scene
  );
  roof.position.set(cx, wallH - 0.1, cz);
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.scaling.set(1, 1, 0.36);
  roof.material = roofMat;
  shadowGen.addShadowCaster(roof);

  // Signboard above South entrance
  const signMat = new StandardMaterial('fmSignMat', scene);
  signMat.diffuseTexture = createSignTexture(scene, '布袋觀光魚市', 'BUDAI FISH MARKET · OPEN', '#0f172a');
  signMat.emissiveTexture = signMat.diffuseTexture;
  signMat.emissiveColor = new Color3(0.5, 0.5, 0.5);
  addStaticBox('fmSignboard', 10, 2.0, 0.32, 0, 4.9, d / 2 + 0.35, signMat, false);

  // Interior Seafood Stalls (North & South inside market)
  const counterMat = new PBRMaterial('fmCounterMat', scene);
  counterMat.albedoColor = Color3.FromHexString('#0f766e');
  counterMat.roughness = 0.58;

  const iceMat = new PBRMaterial('fmIceMat', scene);
  iceMat.albedoColor = Color3.FromHexString('#e0f2fe');
  iceMat.roughness = 0.22;

  const fishMat = new PBRMaterial('fmFishMat', scene);
  fishMat.albedoColor = Color3.FromHexString('#94a3b8');
  fishMat.metallic = 0.6;
  fishMat.roughness = 0.3;

  const basketMat = new PBRMaterial('fmBasketMat', scene);
  basketMat.albedoColor = Color3.FromHexString('#2563eb');
  basketMat.roughness = 0.72;

  const stoolMat = new PBRMaterial('fmStoolMat', scene);
  stoolMat.albedoColor = Color3.FromHexString('#dc2626');
  stoolMat.roughness = 0.65;

  const bulbMat = new StandardMaterial('fmBulbMat', scene);
  bulbMat.emissiveColor = Color3.FromHexString('#f59e0b');
  bulbMat.disableLighting = true;

  [-7.5, 7.5].forEach((dz, rowIdx) => {
    addStaticBox(`fmStall_${rowIdx}`, 16, 1.1, 2.4, 0, 0.55, dz, counterMat, true);
    addStaticBox(`fmIce_${rowIdx}`, 14.5, 0.25, 1.8, 0, 1.2, dz, iceMat, false);
    for (let dx = -5.5; dx <= 5.5; dx += 2.75) {
      addStaticBox(`fmFish_${rowIdx}_${dx}`, 1.1, 0.18, 0.45, dx, 1.38, dz - 0.2, fishMat, false, false);
      const basket = CreateCylinder(`fmBsk_${rowIdx}_${dx}`, { diameterTop: 0.9, diameterBottom: 0.72, height: 0.38, tessellation: 10 }, scene);
      basket.position.set(cx + dx + 0.65, 1.48, cz + dz + 0.28);
      basket.material = basketMat;
      const bulb = CreateSphere(`fmBulb_${rowIdx}_${dx}`, { diameter: 0.42, segments: 8 }, scene);
      bulb.position.set(cx + dx, 3.65, cz + dz);
      bulb.material = bulbMat;
    }
  });

  // Central dining tables + red plastic stools
  [-4, 4].forEach((dx, idx) => {
    const table = CreateCylinder(`fmTable_${idx}`, { diameter: 2.2, height: 0.85, tessellation: 16 }, scene);
    table.position.set(cx + dx, 0.425, cz);
    table.material = iceMat;
    new PhysicsAggregate(table, PhysicsShapeType.CYLINDER, { mass: 0, friction: 0.6 }, scene);

    [-1.5, 1.5].forEach((sz, sIdx) => {
      const stool = CreateCylinder(`fmStool_${idx}_${sIdx}`, { diameterTop: 0.56, diameterBottom: 0.68, height: 0.46, tessellation: 10 }, scene);
      stool.position.set(cx + dx, 0.23, cz + sz);
      stool.material = stoolMat;
    });
  });

  // Outdoor market umbrellas at (-78, 8.2) & (-60, 8.2)
  const umbColors = ['#dc2626', '#0284c7'];
  [-78, -60].forEach((ux, idx) => {
    const pole = CreateCylinder(`fmUmbPole_${idx}`, { diameter: 0.12, height: 2.8, tessellation: 8 }, scene);
    pole.position.set(ux, 1.4, 8.2);
    pole.material = trimMat;
    const top = CreateCylinder(`fmUmbTop_${idx}`, { diameterTop: 0.1, diameterBottom: 4.2, height: 0.75, tessellation: 8 }, scene);
    top.position.set(ux, 2.9, 8.2);
    const umbMat = new PBRMaterial(`fmUmbMat_${idx}`, scene);
    umbMat.albedoColor = Color3.FromHexString(umbColors[idx]);
    umbMat.roughness = 0.65;
    top.material = umbMat;
    shadowGen.addShadowCaster(top);
  });

  // Interactive Action Ring (East side inside market)
  const actionZonePos = new Vector3(cx + 10, 0.14, cz);
  const ringMat = new StandardMaterial('fmActionRingMat', scene);
  ringMat.emissiveColor = Color3.FromHexString('#06b6d4');
  ringMat.disableLighting = true;
  const ring = CreateDisc('fmActionRing', { radius: 1.5, tessellation: 24 }, scene);
  ring.rotation.x = Math.PI / 2;
  ring.position.copyFrom(actionZonePos);
  ring.material = ringMat;

  // Warm Indoor PointLight
  const interiorLight = new PointLight('fmInteriorLight', new Vector3(cx, 4.6, cz), scene);
  interiorLight.diffuse = Color3.FromHexString('#ffdca8');
  interiorLight.range = 28;
  interiorLight.intensity = 0.6;

  const isInside = (x: number, y: number, z: number): boolean =>
    x >= cx - w / 2 + 0.3 && x <= cx + w / 2 - 0.3 && z >= cz - d / 2 + 0.3 && z <= cz + d / 2 - 0.3 && y < wallH;

  const update = (elapsed: number, px: number, py: number, pz: number, signEmissive: number) => {
    const inside = isInside(px, py, pz);
    const targetIntensity = inside ? 2.4 : 0.75 + signEmissive * 0.6;
    interiorLight.intensity += (targetIntensity - interiorLight.intensity) * 0.12;
    signMat.emissiveColor.set(signEmissive, signEmissive, signEmissive);
    const pulse = 0.9 + Math.sin(elapsed * 3.5) * 0.14;
    ring.scaling.set(pulse, pulse, 1);
  };

  return {
    root,
    interiorLight,
    signMat,
    actionZonePos,
    isInside,
    update,
  };
}
