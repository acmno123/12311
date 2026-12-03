import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LandmarkDef, SchoolCampusDef } from '../types/game';
import { HIGH_SPEED_SIGNAL_BREAK_KMH, STREETLAMP_HEIGHT_M } from './gtaSystems';
import {
  ActionRingBatchEntry,
  addInteriorAction,
  BoxCollider,
  BuildingBuildContext,
  buildEnterableBuilding,
  buildEnterableTownHouse,
  createTownHouseAssetCache,
  createTownHouseBatcher,
  flushActionRings,
  flushTownHouseBatcher,
  InteriorActionZone,
  InteriorCullGroup,
  InteriorZone,
  populateCottageInterior,
  populateFishMarketInterior,
  populateGarageInterior,
  populatePoliceInterior,
  populateRestaurantInterior,
  populateStore711Interior,
  populateTempleInterior,
} from './interiors';
import {
  createCasuarinaCrownGeometry,
  createFerryShipMesh,
  createFishingBoatMesh,
  createFlaredTreeTrunkGeometry,
  createPalmCrownGeometry,
  createPalmTrunkGeometry,
  createRealisticBanyanCanopyGeometry,
} from './models';
import {
  createApartmentFacadeTexture,
  createAsphaltNormalTexture,
  createAsphaltRoughnessTexture,
  createAsphaltTexture,
  createBasketballCourtTexture,
  createBoardwalkWoodTexture,
  createBridgeDeckTexture,
  createBuildingFacadeTexture,
  createCoastalTerrainTexture,
  createConcreteNormalTexture,
  createConcreteSeawallTexture,
  createCorrugatedMetalTexture,
  createCorrugatedNormalTexture,
  createCurbTexture,
  createFoliageTexture,
  createFourLaneAsphaltTexture,
  createHighwayAsphaltTexture,
  createIntersectionTexture,
  createLushGrassTexture,
  createNarrowAlleyTexture,
  createNoScooterMarkingTexture,
  createOysterShellTexture,
  createPaddyFieldTexture,
  createPaintedSteelTexture,
  createPaverNormalTexture,
  createPlazaPaverTexture,
  createRollerShutterTexture,
  createRoofTileNormalTexture,
  createSaltMoundTexture,
  createSaltPanTexture,
  createSandbarTexture,
  createSanheyuanWallTexture,
  createSidewalkTexture,
  createSignboardTexture,
  createSignalBaseReflectorTexture,
  createSignalCountdownAtlasTexture,
  createSignalRoadSignTexture,
  createSingleLaneRampTexture,
  createSolarPanelTexture,
  createStreetLampBaseReflectorTexture,
  createStreetLampGlowTexture,
  createTaiwanWallTileTexture,
  createTempleRoofTexture,
  createTileWallNormalTexture,
  createTrackTexture,
  createTrafficLeftArrowTexture,
  createTrafficSignalGlowTexture,
  createPedestrianSignalTexture,
  createTreeBarkTexture,
  createUtilityPoleBaseReflectorTexture,
  createWaterNormalTexture,
  createWoodNormalTexture,
  upgradeWorldMaterialsWithPolyHaven,
} from './textures';
import {
  BUDAI_FISHPONDS,
  BUDAI_GRASSLANDS,
  BUDAI_LANDMARKS,
  BUDAI_NARROW_ROADS,
  BUDAI_PADDY_FIELDS,
  BUDAI_SCHOOL_CAMPUSES,
  BUDAI_SMALL_STREAMS,
  computeHwy61DeckOrRampHeight,
  CrosswalkPedestrianPlacement,
  evaluatePedestrianSignal,
  evaluateTrafficSignal,
  getAllSignalIntersections,
  getFourLaneMedianSegments,
  getFourLaneNoScooterMarkings,
  getIntersectionAxisSignalMode,
  getIntersectionPedestrianSignals,
  getRoadIntersections,
  HWY61_CONNECTORS,
  HWY61_DECK_HALF_W,
  HWY61_DECK_Y,
  HWY61_INTERCHANGES,
  HWY61_RAMP_WIDTH,
  HWY61_RAMPS,
  HWY61_X,
  isWaterPure,
  MEDIAN_TIRE_HEIGHT,
  MEDIAN_WIDTH,
  resolveDenseNeighborhoodBuildings,
  resolveRoadEdgeBuildingPlacements,
  ROAD_AVENUES_X,
  ROAD_SPANS,
  ROAD_STREETS_Z,
  ROAD_WIDTH_2LANE,
  ROAD_WIDTH_4LANE,
  SignalTimingMode,
  WORLD_BOUNDS,
} from './worldLayout';

export {
  BUDAI_FISHPONDS,
  BUDAI_GRASSLANDS,
  BUDAI_LANDMARKS,
  BUDAI_PADDY_FIELDS,
  BUDAI_SCHOOL_CAMPUSES,
  BUDAI_SMALL_STREAMS,
  HWY61_CONNECTORS,
  HWY61_INTERCHANGES,
  HWY61_RAMPS,
  HWY61_X,
  ROAD_AVENUES_X,
  ROAD_SPANS,
  ROAD_STREETS_Z,
  ROAD_WIDTH_2LANE,
  ROAD_WIDTH_4LANE,
  WORLD_BOUNDS,
};
export const ROAD_WIDTH = ROAD_WIDTH_2LANE;

export type { BoxCollider, InteriorActionZone, InteriorZone };

export interface StuntRamp {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  yaw: number;
  height: number;
}

export interface CollectibleItem {
  id: number;
  x: number;
  z: number;
  y: number;
  mesh: THREE.Group;
  collected: boolean;
}

export interface BuildingFootprint {
  x: number;
  z: number;
  w: number;
  d: number;
  color: string;
}

// Shallow wading zone right along Fish Market waterfront quay (x: -165..-140, z: -18..218)
export const SHALLOW_WADING_BOUNDS = { minX: -165, maxX: -140, minZ: -18, maxZ: 218 };
export const SHALLOW_WADING_DEPTH = -0.35;

export function isShallowWadingAt(x: number, z: number): boolean {
  const b = SHALLOW_WADING_BOUNDS;
  return x >= b.minX && x < b.maxX && z >= b.minZ && z <= b.maxZ;
}

export interface CampusStudentSpawn {
  campusId: string;
  campusName: string;
  campusX: number;
  campusZ: number;
  kind: 'junior_high' | 'elementary';
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  isRunning: boolean;
  seed: number;
}

export const BUDAI_BUILDING_FOOTPRINTS: BuildingFootprint[] = [];

export interface SpeedTrapGate {
  id: string;
  name: string;
  x: number;
  z: number;
  targetKmh: number;
  cleared: boolean;
}

export interface WorldRefs {
  colliders: BoxCollider[];
  ramps: StuntRamp[];
  collectibles: CollectibleItem[];
  seaSalvageItems: CollectibleItem[];
  speedTrapGates: SpeedTrapGate[];
  boats: Array<{ mesh: THREE.Group; baseY: number; phase: number }>;
  windTurbineRotors: THREE.Group[];
  paddleWheels: THREE.Mesh[];
  interiorZones: InteriorZone[];
  interiorActions: InteriorActionZone[];
  interiorCullGroups: InteriorCullGroup[];
  buildingFootprints: BuildingFootprint[];
  schoolCampuses: SchoolCampusDef[];
  studentSpawnSpecs: CampusStudentSpawn[];
  streetLampGlowMats: THREE.MeshStandardMaterial[];
  lampHeadPositions: Array<{ x: number; y: number; z: number; off?: boolean }>;
  lampGroundGlowMat: THREE.MeshBasicMaterial;
  lampConesInst: THREE.InstancedMesh;
  signEmissiveMats: THREE.MeshStandardMaterial[];
  facadeMaterials: THREE.MeshStandardMaterial[];
  roadMaterials: THREE.MeshPhysicalMaterial[];
  waterMaterial: THREE.MeshPhysicalMaterial;
  waterNormalTex: THREE.DataTexture;
  waterUniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uDeepColor: { value: THREE.Color };
    uShallowColor: { value: THREE.Color };
    uDetailScale: { value: number };
  };
  groundHeightAt: (x: number, z: number, currentY?: number) => number;
  isWaterAt: (x: number, z: number) => boolean;
  isShallowWadingAt: (x: number, z: number) => boolean;
  updateSignals: (time: number) => void;
  updatePaddleWheels: (time: number, px: number, pz: number) => void;
  checkVehicleKnockdown: (
    x: number,
    y: number,
    z: number,
    radius: number,
    vx: number,
    vz: number
  ) => { hits: number; extinguishedLamp: boolean; highSpeedSignalBreak: boolean };
  updateKnockdowns: (dt: number, signalTime: number) => void;
  getDistrictAt: (x: number, z: number, currentY?: number) => string;
  dispose: () => void;
  sprayZone: { x: number; z: number; radius: number };
  fuelZone: { x: number; z: number; radius: number };
  missionTriggers: Array<{
    id:
      | 'oyster_express'
      | 'salt_smuggler'
      | 'high_heel_stunt'
      | 'haomeili_express'
      | 'campus_courier'
      | 'beimen_salt_run'
      | 'puppet_delivery'
      | 'sea_patrol';
    x: number;
    z: number;
    label: string;
    ringMesh: THREE.Mesh;
  }>;
  landmarks: LandmarkDef[];
  roadAvenuesX: number[];
  roadStreetsZ: number[];
  disposables: Array<{ dispose: () => void }>;
}

export function buildBudaiWorld(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  isMobileProfile: boolean
): WorldRefs {
  const initialSceneChildren = new Set(scene.children);
  const colliders: BoxCollider[] = [];
  const interiorZones: InteriorZone[] = [];
  const interiorActions: InteriorActionZone[] = [];
  const interiorCullGroups: InteriorCullGroup[] = [];
  const townHouseBatcher = createTownHouseBatcher();
  const actionRingBatch: ActionRingBatchEntry[] = [];
  const buildingFootprints: BuildingFootprint[] = [];
  const ramps: StuntRamp[] = [
    { x: -790, z: -98, halfW: 3.8, halfL: 6.5, yaw: 0, height: 3.3 },
    { x: 740, z: -610, halfW: 3.8, halfL: 6.5, yaw: Math.PI / 2, height: 3.0 },
    { x: -1950, z: 480, halfW: 3.8, halfL: 6.5, yaw: -Math.PI / 2, height: 3.2 },
  ];
  const collectibles: CollectibleItem[] = [];
  const boats: Array<{ mesh: THREE.Group; baseY: number; phase: number }> = [];
  const windTurbineRotors: THREE.Group[] = [];
  const paddleWheels: THREE.Mesh[] = [];
  const studentSpawnSpecs: CampusStudentSpawn[] = [];
  const streetLampGlowMats: THREE.MeshStandardMaterial[] = [];
  const signEmissiveMats: THREE.MeshStandardMaterial[] = [];
  const facadeMaterials: THREE.MeshStandardMaterial[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // 靜態箱體批處理收集器：將大量橋面、護欄、防波堤與水閘門合併為少數 InstancedMesh 降低 Draw Calls
  const staticBoxEntries: Array<{
    mat: THREE.Material;
    matrix: THREE.Matrix4;
    castShadow: boolean;
    receiveShadow: boolean;
  }> = [];
  const _sbPos = new THREE.Vector3();
  const _sbQuat = new THREE.Quaternion();
  const _sbEuler = new THREE.Euler();
  const _sbScale = new THREE.Vector3();
  const pushStaticBox = (
    mat: THREE.Material,
    sx: number,
    sy: number,
    sz: number,
    px: number,
    py: number,
    pz: number,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
    receiveShadow = false,
    castShadow = false
  ) => {
    const m = new THREE.Matrix4();
    _sbPos.set(px, py, pz);
    _sbEuler.set(rotX, rotY, rotZ);
    _sbQuat.setFromEuler(_sbEuler);
    _sbScale.set(sx, sy, sz);
    m.compose(_sbPos, _sbQuat, _sbScale);
    staticBoxEntries.push({ mat, matrix: m, castShadow, receiveShadow });
  };

  // Pre-allocated rigid-body knockdown system for streetlamps, road signs & traffic signals (6s restore)
  interface InstMatrixPart {
    inst: THREE.InstancedMesh;
    idx: number;
    upright: THREE.Matrix4;
  }
  interface KnockTarget {
    x: number;
    y: number;
    z: number;
    hitRadius: number;
    state: 'upright' | 'falling' | 'down';
    elapsedFall: number;
    timer: number;
    axisX: number;
    axisZ: number;
    parts: InstMatrixPart[];
    mastParts?: InstMatrixPart[];
    armParts?: InstMatrixPart[];
    armJointX?: number;
    armJointY?: number;
    armJointZ?: number;
    highSpeedBroken?: boolean;
    debrisSlotStart?: number;
    debrisHeadX?: number;
    debrisHeadY?: number;
    debrisHeadZ?: number;
    lightOffParts?: InstMatrixPart[];
    lampHeadIdx?: number;
    sigMastIdx?: number;
    pedPostIdx?: number;
    groupObj?: THREE.Group;
    groupUprightX?: number;
    groupUprightY?: number;
    groupUprightZ?: number;
    groupUprightRotY?: number;
    dirtyInsts: THREE.InstancedMesh[];
  }
  const knockTargets: KnockTarget[] = [];
  const activeKnockIndices = new Set<number>();
  const _kdAxisVec = new THREE.Vector3();
  const _kdTiltQuat = new THREE.Quaternion();
  const _kdUprightQuat = new THREE.Quaternion();
  const _kdOffsetVec = new THREE.Vector3();
  const _kdPivotMat = new THREE.Matrix4();
  const _kdInvPivotMat = new THREE.Matrix4();
  const _kdRotMat = new THREE.Matrix4();
  const _kdFinalMat = new THREE.Matrix4();
  const _kdZeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const _kdDirtyInsts = new Set<THREE.InstancedMesh>();
  const lampHeadPositions: Array<{ x: number; y: number; z: number; off?: boolean }> = [];
  const knockActions: {
    extinguishSigMast: (mastIdx: number) => void;
    restoreSigMast: (mastIdx: number) => void;
    extinguishPedPost: (pedPostIdx: number) => void;
    restorePedPost: (pedPostIdx: number) => void;
    flushSignals: (signalTime: number) => void;
  } = {
    extinguishSigMast: () => {},
    restoreSigMast: () => {},
    extinguishPedPost: () => {},
    restorePedPost: () => {},
    flushSignals: () => {},
  };

  // --- 1. REAL-WORLD BUDAI WATER, BRIDGES & 17.6KM HWY 61 TOPOLOGY ---
  const isOnSmallStreamBridge = (x: number, z: number): boolean => {
    for (const st of BUDAI_SMALL_STREAMS) {
      if (x >= st.minX - 2 && x <= st.maxX + 2 && z >= st.minZ - 2 && z <= st.maxZ + 2) {
        for (const span of ROAD_SPANS) {
          const half = span.width / 2 + 1.5;
          if (span.axis === 'ns' && st.axis === 'ew' && Math.abs(x - span.coord) <= half && z >= span.min && z <= span.max) {
            return true;
          }
          if (span.axis === 'ew' && st.axis === 'ns' && Math.abs(z - span.coord) <= half && x >= span.min && x <= span.max) {
            return true;
          }
        }
      }
    }
    return false;
  };

  const isOnBridge = (x: number, z: number): boolean => {
    if (Math.abs(x - -210) <= 7.2 && z >= -82 && z <= 226) return true;
    for (const bx of [-68, 160, 340, 560, 820, 1056, 2180, 3780]) {
      if (Math.abs(x - bx) <= 12 && z >= -82 && z <= -18) return true;
    }
    if (Math.abs(x - 1056) <= 12 && z >= 7390 && z <= 8310) return true; // Wu-Wang Estuary Bridge
    if (x >= HWY61_X - HWY61_DECK_HALF_W && x <= HWY61_X + HWY61_DECK_HALF_W && z >= -4420 && z <= 13200) {
      return true;
    }
    for (const r of HWY61_RAMPS) {
      if (Math.abs(x - r.x) <= HWY61_RAMP_WIDTH / 2 + 0.6) {
        const zLo = Math.min(r.zGround, r.zMergeEnd);
        const zHi = Math.max(r.zGround, r.zMergeEnd);
        if (z >= zLo && z <= zHi) return true;
      }
    }
    if (isOnSmallStreamBridge(x, z)) return true;
    // Haomeiliao Wetland Wooden Boardwalk
    if (Math.abs(x - -1480) <= 8 && z >= 4640 && z <= 5260) return true;
    if (Math.abs(x - -1480) <= 120 && z >= 5100 && z <= 5140) return true;
    return false;
  };

  const isWaterAt = (x: number, z: number): boolean => {
    if (isOnBridge(x, z)) return false;
    return isWaterPure(x, z);
  };

  const groundHeightAt = (x: number, z: number, currentY = 0): number => {
    const hwyH = computeHwy61DeckOrRampHeight(x, z, currentY);
    if (hwyH !== null) return hwyH;

    // 布新跨港大橋 arched deck at x = -210 (z: -82..-18 arch + -18..226 causeway)
    if (Math.abs(x - -210) <= 7.2 && z >= -82 && z <= -18) {
      const t = (z - -82) / 64;
      return Math.sin(t * Math.PI) * 5.6;
    }
    if (Math.abs(x - -210) <= 7.2 && z > -18 && z <= 226) {
      return 0.45;
    }
    // 台17線五王跨海大橋 (Budai -> Tainan Beimen, x = 1056, z: 7390..8310)
    if (Math.abs(x - 1056) <= 12 && z >= 7390 && z <= 8310) {
      const t = (z - 7390) / 920;
      return Math.sin(t * Math.PI) * 7.2;
    }
    // Canal bridges across Longgong Creek
    for (const bx of [-68, 160, 340, 560, 820, 1056, 2180, 3780]) {
      const halfW = bx === 1056 ? 12 : 6.8;
      if (Math.abs(x - bx) <= halfW && z >= -82 && z <= -18) {
        const t = (z - -82) / 64;
        return Math.sin(t * Math.PI) * 2.6;
      }
    }
    if (isOnSmallStreamBridge(x, z)) return 0.36;

    // Haomeiliao Wetland Wooden Boardwalk
    if (
      (Math.abs(x - -1480) <= 8 && z >= 4640 && z <= 5260) ||
      (Math.abs(x - -1480) <= 120 && z >= 5100 && z <= 5140)
    ) {
      return 0.75;
    }

    // Stunt ramps
    for (const r of ramps) {
      const dx = x - r.x;
      const dz = z - r.z;
      const cos = Math.cos(-r.yaw);
      const sin = Math.sin(-r.yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= r.halfW && Math.abs(lz) <= r.halfL) {
        const progress = (lz + r.halfL) / (r.halfL * 2);
        return progress * r.height;
      }
    }

    if (isWaterAt(x, z)) return isShallowWadingAt(x, z) ? SHALLOW_WADING_DEPTH : -1.2;
    return 0;
  };

  const deckHeightAt = (x: number, z: number): number => {
    if (x >= HWY61_X - HWY61_DECK_HALF_W && x <= HWY61_X + HWY61_DECK_HALF_W && z >= -4420 && z <= 13200) {
      return HWY61_DECK_Y;
    }
    return groundHeightAt(x, z, HWY61_DECK_Y);
  };

  const getDistrictAt = (x: number, z: number, currentY = 0): string => {
    for (const iz of interiorZones) {
      if (x >= iz.minX && x <= iz.maxX && z >= iz.minZ && z <= iz.maxZ && currentY < iz.ceilingY) {
        return `${iz.name}（室內）`;
      }
    }
    for (const sc of BUDAI_SCHOOL_CAMPUSES) {
      if (Math.abs(x - sc.x) <= sc.w / 2 + 4 && Math.abs(z - sc.z) <= sc.d / 2 + 4) {
        return `${sc.name} · 校園`;
      }
    }
    if (currentY >= 4.2 && Math.abs(x - HWY61_X) <= 32) return '台61線西濱快速公路高架橋';
    if (z > 8300) {
      if (Math.hypot(x - -1375, z - 10105) < 160) return '臺南市北門區 · 南鯤鯓代天府';
      if (Math.hypot(x - -1720, z - 13000) < 180) return '臺南市北門區 · 井仔腳瓦盤鹽田';
      if (Math.hypot(x - -1680, z - 12120) < 120) return '臺南市北門區 · 北門水晶教堂';
      if (Math.hypot(x - -1520, z - 11885) < 120) return '臺南市北門區 · 北門遊客中心';
      return '臺南市北門區 · 西濱海風特區';
    }
    if (z >= 7390 && z <= 8310) return '八掌溪 / 急水溪出海口 · 五王跨海大橋';
    if (x >= -2480 && x <= -140 && z >= 220 && z <= 580) return '布袋商港 · 貨櫃與澎湖客輪碼頭';
    if (x >= -940 && x <= -140 && z >= -340 && z <= -80) return '高跟鞋教堂 · 海景公園';
    if (Math.abs(x - -210) < 14 && z >= -82 && z <= -18) return '布新跨港大橋';
    if (x >= -140 && x <= 40 && z >= -20 && z <= 80) return '布袋觀光魚市 · 中山路';
    if (z < -3600) return '北布袋過溝村 · 建德宮 / 國中小校區';
    if (z < -1050 && z >= -3600) return '布袋北段漁電共生魚塭區';
    if (z < -350 && x >= 450 && x <= 980) return '洲南鹽場 · 布袋鹽田濕地';
    if (x > 1680) return '大寮 / 振寮 / 貴林 · 景山農漁聚落 (縣道172)';
    if (z > 4640 && z < 5400 && x < -1150) return '好美寮自然保護區 · 蚵架木棧道';
    if (z > 4150 && z <= 4640 && x < -1150) return '好美里 3D 彩繪村 · 太聖宮 / 好美國小';
    if (z > 2200) return '新岑 / 新塭沿岸養殖帶';
    if (z > 550) return '龍江 / 永安沿岸漁村';
    if (x >= -140 && x <= 1150 && z >= -20 && z <= 550) return '布袋鎮市區 · 嘉應廟 / 鎮公所 / 學校';
    return '嘉義縣布袋鎮';
  };

  // --- 2. REAL-SCALE SEAMLESS TERRAIN & TAIWAN STRAIT OCEAN ---
  const coastalGrassTex = track(createCoastalTerrainTexture(maxAnisotropy, 140, 140, false));
  const parkGrassTex = track(createCoastalTerrainTexture(maxAnisotropy, 24, 18, true));
  const seawallTex = track(createConcreteSeawallTexture(maxAnisotropy, 40, 1));
  const concreteNormalTex = track(createConcreteNormalTexture(maxAnisotropy, 28, 1));
  const plazaTex = track(createPlazaPaverTexture(maxAnisotropy, 14, 14));
  const paverNormalTex = track(createPaverNormalTexture(maxAnisotropy, 14, 14));
  const urbanPaverNormalTex = track(createPaverNormalTexture(maxAnisotropy, 48, 48));
  const tileWallNormalTex = track(createTileWallNormalTexture(maxAnisotropy, 3, 2));
  const roofTileNormalTex = track(createRoofTileNormalTexture(maxAnisotropy));
  const corrugatedNormalTex = track(createCorrugatedNormalTexture(maxAnisotropy, 8, 4));
  const woodNormalTex = track(createWoodNormalTexture(maxAnisotropy, 2, 24));

  const plainMat = track(
    new THREE.MeshStandardMaterial({
      map: coastalGrassTex,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.16,
    })
  );

  const sidewalkTex = track(createSidewalkTexture(maxAnisotropy));
  sidewalkTex.repeat.set(220, 260);
  const urbanMat = track(
    new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      normalMap: urbanPaverNormalTex,
      normalScale: new THREE.Vector2(0.28, 0.28),
      color: 0xa7adb7,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.22,
    })
  );

  const addLandPlate = (
    xMin: number,
    xMax: number,
    zMin: number,
    zMax: number,
    mat: THREE.Material
  ) => {
    const w = xMax - xMin;
    const d = zMax - zMin;
    const plate = new THREE.Mesh(track(new THREE.BoxGeometry(w, 2.6, d)), mat);
    plate.position.set((xMin + xMax) / 2, -1.3, (zMin + zMax) / 2);
    plate.receiveShadow = true;
    scene.add(plate);
    return plate;
  };

  // East Plain split cleanly around Longgong Creek (x: 2450..8500)
  addLandPlate(2450, 8500, -4380, -80, plainMat);
  addLandPlate(2450, 8500, -20, 7400, plainMat);
  addLandPlate(2450, 8500, -80, -20, plainMat);
  // Budai North (x: -140..2450, z: -4380..-80)
  addLandPlate(-140, 2450, -4380, -80, urbanMat);
  // Budai Downtown + South Corridor (x: -140..2450, z: -20..4200)
  addLandPlate(-140, 2450, -20, 4200, urbanMat);
  // Haomeili Peninsula & Village (x: -1760..2450, z: 4200..4640)
  addLandPlate(-1760, 2450, 4200, 4640, urbanMat);
  // Haomeiliao East of Lagoon (x: -1180..2450, z: 4640..5360)
  addLandPlate(-1180, 2450, 4640, 5360, plainMat);
  // South Budai Corridor down to Bazhang Estuary (x: -140..2450, z: 5360..7400)
  addLandPlate(-140, 2450, 5360, 7400, plainMat);
  // Tainan Beimen Coastal Plates (z: 8300..13350)
  addLandPlate(-1840, 2450, 8300, 13350, urbanMat);
  addLandPlate(2450, 8500, 8300, 13350, plainMat);

  // High-Heel Ocean View Park Peninsula (x: -940..-140, z: -340..-80)
  const parkGrassMat = track(
    new THREE.MeshStandardMaterial({ map: parkGrassTex, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.16 })
  );
  addLandPlate(-940, -140, -340, -80, parkGrassMat);

  // Commercial Port 1760m Reclaimed Pier (x: -1900..-140, z: 220..580)
  addLandPlate(-1900, -140, 220, 580, urbanMat);

  const quayMat = track(
    new THREE.MeshStandardMaterial({
      map: seawallTex,
      normalMap: concreteNormalTex,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.24,
    })
  );
  [
    [640, 3.6, 30, -2160, -0.8, 235],
    [640, 3.6, 30, -2160, -0.8, 505],
    [2.8, 2.8, 240, -141.4, -1.1, 100],
    [4.0, 2.8, 3620, -142, -1.1, 2390],
    [4.0, 2.8, 5050, -1842, -1.1, 10825],
    [2600, 2.6, 3.5, 1160, -1.3, 7400],
    [4300, 2.6, 3.5, 310, -1.3, 8300],
    [2600, 2.8, 4.0, 1160, -1.1, -4380],
    [2600, 2.6, 2.6, 1150, -1.3, -81.3],
    [2600, 2.6, 2.6, 1150, -1.3, -18.7],
  ].forEach(([sx, sy, sz, px, py, pz]) => {
    pushStaticBox(quayMat, sx, sy, sz, px, py, pz);
  });

  // Outer Sandbar (外傘頂洲南端沙洲)
  const sandbarTex = track(createSandbarTexture(maxAnisotropy));
  const sandbarMat = track(
    new THREE.MeshStandardMaterial({ map: sandbarTex, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.14 })
  );
  const outerSandbar = new THREE.Mesh(track(new THREE.BoxGeometry(260, 2.8, 1200)), sandbarMat);
  outerSandbar.position.set(-2250, -1.0, -2100);
  outerSandbar.receiveShadow = true;
  scene.add(outerSandbar);

  // Paddy Fields across Daliao / Zhenliao eastern plains (1 InstancedMesh)
  const paddyTex = track(createPaddyFieldTexture(maxAnisotropy));
  const paddyMat = track(
    new THREE.MeshStandardMaterial({
      map: paddyTex,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.18,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const paddyUnitGeo = track(new THREE.PlaneGeometry(1, 1));
  paddyUnitGeo.rotateX(-Math.PI / 2);
  const pDummy = new THREE.Object3D();
  if (BUDAI_PADDY_FIELDS.length > 0) {
    const paddyInst = new THREE.InstancedMesh(paddyUnitGeo, paddyMat, BUDAI_PADDY_FIELDS.length);
    paddyInst.receiveShadow = true;
    BUDAI_PADDY_FIELDS.forEach(([px, pz, pw, pd], idx) => {
      pDummy.position.set(px, 0.015, pz);
      pDummy.rotation.set(0, 0, 0);
      pDummy.scale.set(pw, 1, pd);
      pDummy.updateMatrix();
      paddyInst.setMatrixAt(idx, pDummy.matrix);
    });
    paddyInst.instanceMatrix.needsUpdate = true;
    paddyInst.computeBoundingSphere();
    scene.add(paddyInst);
  }

  // Lush Grasslands (草地) & Wild Grass Tufts in Sparse Countryside Zones (1 InstancedMesh)
  const lushGrassTex = track(createLushGrassTexture(maxAnisotropy));
  const lushGrassMat = track(
    new THREE.MeshStandardMaterial({
      map: lushGrassTex,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const grassTuftCoords: Array<[number, number]> = [];
  if (BUDAI_GRASSLANDS.length > 0) {
    const meadowInst = new THREE.InstancedMesh(paddyUnitGeo, lushGrassMat, BUDAI_GRASSLANDS.length);
    meadowInst.receiveShadow = true;
    BUDAI_GRASSLANDS.forEach((gr, gIdx) => {
      pDummy.position.set(gr.cx, 0.016, gr.cz);
      pDummy.rotation.set(0, 0, 0);
      pDummy.scale.set(gr.w, 1, gr.d);
      pDummy.updateMatrix();
      meadowInst.setMatrixAt(gIdx, pDummy.matrix);

      const stepX = Math.max(24, gr.w / 8);
      const stepZ = Math.max(24, gr.d / 7);
      for (let x = gr.cx - gr.w * 0.44; x <= gr.cx + gr.w * 0.44; x += stepX) {
        for (let z = gr.cz - gr.d * 0.44; z <= gr.cz + gr.d * 0.44; z += stepZ) {
          const jx = x + (((gIdx * 17 + x) % 11) - 5);
          const jz = z + (((gIdx * 23 + z) % 11) - 5);
          if (!isWaterPure(jx, jz)) grassTuftCoords.push([jx, jz]);
        }
      }
    });
    meadowInst.instanceMatrix.needsUpdate = true;
    meadowInst.computeBoundingSphere();
    scene.add(meadowInst);
  }
  if (grassTuftCoords.length > 0) {
    const tuftGeo = track(new THREE.ConeGeometry(0.45, 0.95, 5));
    tuftGeo.translate(0, 0.42, 0);
    const tuftMat = track(new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.9 }));
    const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, grassTuftCoords.length);
    const tuftDummy = new THREE.Object3D();
    const tuftColor = new THREE.Color();
    grassTuftCoords.forEach(([gx, gz], idx) => {
      tuftDummy.position.set(gx, 0.02, gz);
      tuftDummy.rotation.set(0, idx * 0.9, 0);
      const s = 0.75 + (idx % 4) * 0.25;
      tuftDummy.scale.set(s, s, s);
      tuftDummy.updateMatrix();
      tuftInst.setMatrixAt(idx, tuftDummy.matrix);
      tuftColor.setHSL(0.26 + (idx % 5) * 0.015, 0.52, 0.32 + (idx % 3) * 0.05);
      tuftInst.setColorAt(idx, tuftColor);
    });
    tuftInst.instanceMatrix.needsUpdate = true;
    if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
    tuftInst.computeBoundingSphere();
    scene.add(tuftInst);
  }

  // Instanced Concrete Tetrapods (消波塊)
  const tetrapodPositions: Array<[number, number]> = [];
  for (let x = -2460; x <= -1860; x += 22) tetrapodPositions.push([x, 218], [x, 522]);
  for (let z = -335; z <= -85; z += 18) tetrapodPositions.push([-944, z]);
  for (let z = 620; z <= 4160; z += 75) tetrapodPositions.push([-147, z]);
  for (let z = 8350; z <= 13300; z += 90) tetrapodPositions.push([-1848, z]);
  const tetraGeo = track(new THREE.TetrahedronGeometry(2.3, 0));
  const tetraMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      normalMap: concreteNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.92,
      envMapIntensity: 0.18,
    })
  );
  const tetraInst = new THREE.InstancedMesh(tetraGeo, tetraMat, tetrapodPositions.length);
  const dummy = new THREE.Object3D();
  const tetraColor = new THREE.Color();
  tetrapodPositions.forEach(([tx, tz], idx) => {
    dummy.position.set(tx, -0.1, tz);
    dummy.rotation.set(idx * 0.6, idx * 1.1, idx * 0.4);
    dummy.scale.setScalar(0.9 + (idx % 3) * 0.15);
    dummy.updateMatrix();
    tetraInst.setMatrixAt(idx, dummy.matrix);
    tetraColor.setHSL(0.58, 0.06, 0.48 + (idx % 4) * 0.04);
    tetraInst.setColorAt(idx, tetraColor);
  });
  tetraInst.instanceMatrix.needsUpdate = true;
  if (tetraInst.instanceColor) tetraInst.instanceColor.needsUpdate = true;
  tetraInst.computeBoundingSphere();
  scene.add(tetraInst);

  // Real-Scale Taiwan Strait Ocean Shader
  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.82, 0.28, 0.48).normalize() },
    uSunColor: { value: new THREE.Color(0xffc98b) },
    uDeepColor: { value: new THREE.Color(0x072b42) },
    uShallowColor: { value: new THREE.Color(0x137d8c) },
    uDetailScale: { value: 1.0 },
  };
  const waterNormalTex = track(createWaterNormalTexture(maxAnisotropy));
  waterNormalTex.repeat.set(160, 240);

  const waterMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b435c,
      roughness: 0.09,
      metalness: 0.06,
      clearcoat: isMobileProfile ? 0 : isSoftwareGl ? 0.2 : 0.65,
      clearcoatRoughness: 0.1,
      normalMap: waterNormalTex,
      normalScale: new THREE.Vector2(0.48, 0.48),
      envMapIntensity: 1.1,
    })
  );

  waterMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uSunDir = waterUniforms.uSunDir;
    shader.uniforms.uSunColor = waterUniforms.uSunColor;
    shader.uniforms.uDeepColor = waterUniforms.uDeepColor;
    shader.uniforms.uShallowColor = waterUniforms.uShallowColor;
    shader.uniforms.uDetailScale = waterUniforms.uDetailScale;

    shader.vertexShader =
      `uniform float uTime;\nvarying vec3 vWaterWorldPos;\nvarying float vWaveCrest;\n` +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `
      #include <beginnormal_vertex>
      vec4 wPosN = modelMatrix * vec4(position, 1.0);
      float ph1 = wPosN.x * 0.042 + wPosN.z * 0.018 + uTime * 1.45;
      float ph2 = wPosN.z * 0.052 - wPosN.x * 0.021 - uTime * 1.18;
      float ph3 = (wPosN.x + wPosN.z) * 0.088 + uTime * 1.95;
      float ph4 = (wPosN.x * 0.65 - wPosN.z) * 0.135 - uTime * 2.35;
      float dhdx = cos(ph1) * 0.042 * 0.18 + sin(ph2) * 0.021 * 0.14 + cos(ph3) * 0.088 * 0.075 + cos(ph4) * 0.0877 * 0.045;
      float dhdz = cos(ph1) * 0.018 * 0.18 - sin(ph2) * 0.052 * 0.14 + cos(ph3) * 0.088 * 0.075 - cos(ph4) * 0.135 * 0.045;
      objectNormal = normalize(vec3(-dhdx * 2.2, 1.0, -dhdz * 2.2));
      `
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec4 wPosPre = modelMatrix * vec4(transformed, 1.0);
      float w1 = sin(wPosPre.x * 0.042 + wPosPre.z * 0.018 + uTime * 1.45) * 0.18;
      float w2 = cos(wPosPre.z * 0.052 - wPosPre.x * 0.021 - uTime * 1.18) * 0.14;
      float w3 = sin((wPosPre.x + wPosPre.z) * 0.088 + uTime * 1.95) * 0.075;
      float w4 = sin((wPosPre.x * 0.65 - wPosPre.z) * 0.135 - uTime * 2.35) * 0.045;
      float waveH = w1 + w2 + w3 + w4;
      transformed.y += waveH;
      vWaveCrest = smoothstep(0.14, 0.38, waveH);
      vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `
    );

    shader.fragmentShader =
      `uniform float uTime;\nuniform float uDetailScale;\nuniform vec3 uSunDir;\nuniform vec3 uSunColor;\nuniform vec3 uDeepColor;\nuniform vec3 uShallowColor;\nvarying vec3 vWaterWorldPos;\nvarying float vWaveCrest;\n` +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float coastProximity = smoothstep(-950.0, -140.0, vWaterWorldPos.x);
      float lagoonProx = smoothstep(-1760.0, -1180.0, vWaterWorldPos.x) * smoothstep(4600.0, 4800.0, vWaterWorldPos.z);
      float estuaryProx = smoothstep(7360.0, 7500.0, vWaterWorldPos.z) * (1.0 - smoothstep(8220.0, 8360.0, vWaterWorldPos.z));
      float shallowFactor = clamp(max(coastProximity, max(estuaryProx * 0.85, lagoonProx)), 0.0, 1.0);
      vec3 waterTint = mix(uDeepColor, uShallowColor, shallowFactor);
      float swell = sin(vWaterWorldPos.x * 0.045 + vWaterWorldPos.z * 0.032 + uTime * 1.45) * 0.5 + 0.5;
      waterTint *= (0.9 + 0.16 * swell);

      float shoreLineD = min(
        abs(vWaterWorldPos.x - (-140.0)),
        min(abs(vWaterWorldPos.x - (-940.0)), abs(vWaterWorldPos.z - (-80.0)))
      );
      float estBankD = min(abs(vWaterWorldPos.z - 7400.0), abs(vWaterWorldPos.z - 8300.0));
      shoreLineD = min(shoreLineD, estBankD + step(vWaterWorldPos.x, -160.0) * 60.0);
      float nearShore = smoothstep(18.0, 0.8, shoreLineD);
      float surfWave = sin(vWaterWorldPos.x * 0.16 - uTime * 2.4 + sin(vWaterWorldPos.z * 0.08) * 1.6);
      float foamNoise = sin(vWaterWorldPos.z * 0.35 + uTime * 2.2) * cos(vWaterWorldPos.x * 0.32 - uTime * 1.7);
      float foamBand = nearShore * smoothstep(-0.1, 0.72, 0.38 + 0.35 * surfWave + 0.35 * foamNoise);
      float crestWhitecap = vWaveCrest * 0.28 * smoothstep(0.0, 0.7, foamNoise + 0.4);

      diffuseColor.rgb = mix(waterTint, vec3(0.88, 0.95, 0.99), clamp(foamBand * 0.72 + crestWhitecap, 0.0, 0.78));
      `
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      vec3 viewDirW = normalize(cameraPosition - vWaterWorldPos);
      float rippleX = cos(vWaterWorldPos.x * 0.042 + vWaterWorldPos.z * 0.018 + uTime * 1.45) * 0.14 +
                      sin(vWaterWorldPos.x * 0.38 + uTime * 2.5) * 0.09 * uDetailScale;
      float rippleZ = cos(vWaterWorldPos.z * 0.052 - vWaterWorldPos.x * 0.021 - uTime * 1.18) * 0.14 +
                      cos(vWaterWorldPos.z * 0.42 - uTime * 2.1) * 0.09 * uDetailScale;
      vec3 waveN = normalize(vec3(-rippleX, 1.0, -rippleZ));
      float fresnelW = pow(1.0 - max(dot(viewDirW, waveN), 0.0), 4.0);
      vec3 reflDir = reflect(-viewDirW, waveN);
      float sunGlint = pow(max(dot(reflDir, normalize(uSunDir)), 0.0), 120.0);
      gl_FragColor.rgb += uSunColor * (sunGlint * 1.05 * uDetailScale + fresnelW * 0.18 * uDetailScale);
      #include <dithering_fragment>
      `
    );
  };

  const makeOceanPatch = (w: number, d: number, segW: number, segD: number, wx: number, wz: number, receiveShadows = false) => {
    const geo = track(new THREE.PlaneGeometry(w, d, segW, segD));
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, waterMaterial);
    mesh.position.set(wx, -1.28, wz);
    mesh.receiveShadow = receiveShadows;
    scene.add(mesh);
    return mesh;
  };

  // Near-Coast Sea, Far Deep Strait, Longgong Creek, Haomeiliao Lagoon, North Sea, Bazhang Estuary, South Beimen Sea
  makeOceanPatch(2600, 19000, isMobileProfile ? 28 : 56, isMobileProfile ? 80 : 140, -1440, 4500, true);
  makeOceanPatch(7500, 22000, 8, 12, -6490, 4500, false);
  makeOceanPatch(2590, 60, 48, 8, 1155, -50, false); // Longgong Creek
  makeOceanPatch(580, 720, 18, 22, -1470, 5000, false); // Haomeiliao Lagoon
  makeOceanPatch(8600, 2600, 20, 10, 4160, -5680, false); // North Sea
  makeOceanPatch(8600, 900, 28, 12, 4160, 7850, false); // Bazhang/Jishui Estuary
  makeOceanPatch(8600, 2500, 18, 10, 4160, 14600, false); // South Beimen Sea

  // Small Rural Streams (小河流) + Stone Embankments + Road Crossing Bridges
  BUDAI_SMALL_STREAMS.forEach((st) => {
    const sw = st.maxX - st.minX;
    const sd = st.maxZ - st.minZ;
    const scx = (st.minX + st.maxX) / 2;
    const scz = (st.minZ + st.maxZ) / 2;
    const streamSurface = new THREE.Mesh(
      track(new THREE.PlaneGeometry(sw, sd, st.axis === 'ew' ? 24 : 4, st.axis === 'ns' ? 24 : 4)),
      waterMaterial
    );
    streamSurface.rotation.x = -Math.PI / 2;
    streamSurface.position.set(scx, -0.58, scz);
    scene.add(streamSurface);

    if (st.axis === 'ew') {
      pushStaticBox(quayMat, sw, 0.85, 1.4, scx, -0.35, st.minZ - 0.7);
      pushStaticBox(quayMat, sw, 0.85, 1.4, scx, -0.35, st.maxZ + 0.7);
    } else {
      pushStaticBox(quayMat, 1.4, 0.85, sd, st.minX - 0.7, -0.35, scz);
      pushStaticBox(quayMat, 1.4, 0.85, sd, st.maxX + 0.7, -0.35, scz);
    }
  });

  // --- 3. 2-LANE & 4-LANE DIVIDED ASPHALT ROADS + CENTRAL MEDIANS ---
  const asphaltTex = track(createAsphaltTexture(maxAnisotropy));
  const road4LaneTex = track(createFourLaneAsphaltTexture(maxAnisotropy));
  const rampLaneTex = track(createSingleLaneRampTexture(maxAnisotropy));
  const narrowAlleyTex = track(createNarrowAlleyTexture(maxAnisotropy));
  const noScooterTex = track(createNoScooterMarkingTexture(maxAnisotropy));
  const asphaltNormalTex = track(createAsphaltNormalTexture(maxAnisotropy));
  const asphaltRoughTex = track(createAsphaltRoughnessTexture(maxAnisotropy));
  const interTex = track(createIntersectionTexture(maxAnisotropy));

  const interMat = track(
    new THREE.MeshPhysicalMaterial({
      map: interTex,
      normalMap: asphaltNormalTex,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: asphaltRoughTex,
      roughness: 0.88,
      metalness: 0.0,
      clearcoat: 0,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.28,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const sharedRoadMat = track(
    new THREE.MeshPhysicalMaterial({
      map: asphaltTex,
      normalMap: asphaltNormalTex,
      normalScale: new THREE.Vector2(0.34, 0.34),
      roughnessMap: asphaltRoughTex,
      roughness: 0.9,
      metalness: 0.0,
      clearcoat: 0,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.28,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const road4LaneMat = track(
    new THREE.MeshPhysicalMaterial({
      map: road4LaneTex,
      normalMap: asphaltNormalTex,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: asphaltRoughTex,
      roughness: 0.88,
      metalness: 0.0,
      clearcoat: 0,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.28,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const rampLaneMat = track(
    new THREE.MeshPhysicalMaterial({
      map: rampLaneTex,
      normalMap: asphaltNormalTex,
      normalScale: new THREE.Vector2(0.3, 0.3),
      roughnessMap: asphaltRoughTex,
      roughness: 0.86,
      metalness: 0.0,
      clearcoat: 0,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.26,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const narrowAlleyMat = track(
    new THREE.MeshPhysicalMaterial({
      map: narrowAlleyTex,
      normalMap: asphaltNormalTex,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: asphaltRoughTex,
      roughness: 0.9,
      metalness: 0.0,
      clearcoat: 0,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.24,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const makeUvScaledPlane = (w: number, len: number, repY: number, isTracked = true) => {
    const rawGeo = new THREE.PlaneGeometry(w, len);
    const geo = isTracked ? track(rawGeo) : rawGeo;
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setY(i, uv.getY(i) * repY);
    }
    uv.needsUpdate = true;
    return geo;
  };

  const _planeDummy = new THREE.Object3D();
  const collectTransformedRoadPlane = (
    bucket: THREE.BufferGeometry[],
    w: number,
    len: number,
    repY: number,
    px: number,
    py: number,
    pz: number,
    rotX: number,
    rotZ: number
  ) => {
    const g = makeUvScaledPlane(w, len, repY, false);
    _planeDummy.position.set(px, py, pz);
    _planeDummy.rotation.set(rotX, 0, rotZ);
    _planeDummy.scale.set(1, 1, 1);
    _planeDummy.updateMatrix();
    g.applyMatrix4(_planeDummy.matrix);
    bucket.push(g);
  };

  const flushMergedPlanes = (bucket: THREE.BufferGeometry[], mat: THREE.Material) => {
    if (bucket.length === 0) return;
    const merged = mergeGeometries(bucket, false);
    bucket.forEach((g) => g.dispose());
    if (!merged) return;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(track(merged), mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };

  const road2LaneGeos: THREE.BufferGeometry[] = [];
  const road4LaneGeos: THREE.BufferGeometry[] = [];
  const narrowAlleyGeos: THREE.BufferGeometry[] = [];
  const rampPlaneGeos: THREE.BufferGeometry[] = [];

  for (const span of ROAD_SPANS) {
    const len = span.max - span.min;
    const bucket = span.lanes === 4 ? road4LaneGeos : road2LaneGeos;
    if (span.axis === 'ew') {
      collectTransformedRoadPlane(
        bucket,
        span.width,
        len,
        Math.max(1, Math.round(len / 18)),
        (span.min + span.max) / 2,
        0.055,
        span.coord,
        -Math.PI / 2,
        Math.PI / 2
      );
    } else {
      collectTransformedRoadPlane(
        bucket,
        span.width,
        len,
        Math.max(1, Math.round(len / 18)),
        span.coord,
        0.045,
        (span.min + span.max) / 2,
        -Math.PI / 2,
        0
      );
    }
  }
  flushMergedPlanes(road2LaneGeos, sharedRoadMat);
  flushMergedPlanes(road4LaneGeos, road4LaneMat);

  // Sparse narrow single-lane alleys (~4.8m wide: fits 1 car + 2 scooters)
  for (const nr of BUDAI_NARROW_ROADS) {
    const len = nr.max - nr.min;
    if (nr.axis === 'ew') {
      collectTransformedRoadPlane(
        narrowAlleyGeos,
        nr.width,
        len,
        Math.max(1, Math.round(len / 12)),
        (nr.min + nr.max) / 2,
        0.036,
        nr.coord,
        -Math.PI / 2,
        Math.PI / 2
      );
    } else {
      collectTransformedRoadPlane(
        narrowAlleyGeos,
        nr.width,
        len,
        Math.max(1, Math.round(len / 12)),
        nr.coord,
        0.036,
        (nr.min + nr.max) / 2,
        -Math.PI / 2,
        0
      );
    }
  }
  flushMergedPlanes(narrowAlleyGeos, narrowAlleyMat);

  // Hwy 61 Ground Single-Line Connector Roads ("一條線道路連接幹道") - merged with ramp surfaces later
  for (const conn of HWY61_CONNECTORS) {
    const len = conn.max - conn.min;
    if (conn.axis === 'ew') {
      collectTransformedRoadPlane(
        rampPlaneGeos,
        conn.width,
        len,
        Math.max(1, Math.round(len / 14)),
        (conn.min + conn.max) / 2,
        0.064,
        conn.coord,
        -Math.PI / 2,
        Math.PI / 2
      );
    } else {
      collectTransformedRoadPlane(
        rampPlaneGeos,
        conn.width,
        len,
        Math.max(1, Math.round(len / 14)),
        conn.coord,
        0.064,
        (conn.min + conn.max) / 2,
        -Math.PI / 2,
        0
      );
    }
  }

  // Intersections dynamically matching 2-lane, 4-lane, and Hwy 61 interchange junctions (1 InstancedMesh!)
  const validIntersections = getAllSignalIntersections();
  if (validIntersections.length > 0) {
    const patchUnitGeo = track(new THREE.PlaneGeometry(1, 1));
    patchUnitGeo.rotateX(-Math.PI / 2);
    const patchInst = new THREE.InstancedMesh(patchUnitGeo, interMat, validIntersections.length);
    patchInst.receiveShadow = true;
    validIntersections.forEach((inter, idx) => {
      _planeDummy.position.set(inter.x, 0.072, inter.z);
      _planeDummy.rotation.set(0, 0, 0);
      _planeDummy.scale.set(inter.w + 0.6, 1, inter.d + 0.6);
      _planeDummy.updateMatrix();
      patchInst.setMatrixAt(idx, _planeDummy.matrix);
    });
    patchInst.instanceMatrix.needsUpdate = true;
    patchInst.computeBoundingSphere();
    scene.add(patchInst);
  }

  // Divided 4-lane inner-lane yellow '禁行機車' pavement markings right after intersections (路口後面)
  const noScooterMarkings = getFourLaneNoScooterMarkings();
  if (noScooterMarkings.length > 0) {
    const noScooterGeo = track(new THREE.PlaneGeometry(1.45, 5.2));
    noScooterGeo.rotateX(-Math.PI / 2);
    const noScooterMat = track(
      new THREE.MeshStandardMaterial({
        map: noScooterTex,
        transparent: true,
        alphaTest: 0.12,
        roughness: 0.62,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      })
    );
    const noScooterInst = new THREE.InstancedMesh(noScooterGeo, noScooterMat, noScooterMarkings.length);
    const mDummy = new THREE.Object3D();
    noScooterMarkings.forEach((m, idx) => {
      mDummy.position.set(m.x, 0.068, m.z);
      mDummy.rotation.set(0, m.rotY, 0);
      mDummy.scale.set(1, 1, 1);
      mDummy.updateMatrix();
      noScooterInst.setMatrixAt(idx, mDummy.matrix);
    });
    noScooterInst.instanceMatrix.needsUpdate = true;
    noScooterInst.computeBoundingSphere();
    noScooterInst.receiveShadow = true;
    scene.add(noScooterInst);
  }

  const sharedUnitBoxGeo = track(new THREE.BoxGeometry(1, 1, 1));

  // Small Rural Stream Road Crossing Bridges (batched via StaticBoxBatcher)
  for (const st of BUDAI_SMALL_STREAMS) {
    for (const span of ROAD_SPANS) {
      if (span.axis === 'ns' && st.axis === 'ew' && span.min <= st.minZ && span.max >= st.maxZ && span.coord >= st.minX && span.coord <= st.maxX) {
        const brLen = st.maxZ - st.minZ + 6;
        const cz = (st.minZ + st.maxZ) / 2;
        pushStaticBox(quayMat, span.width + 1.0, 0.42, brLen, span.coord, 0.15, cz);
        pushStaticBox(quayMat, 0.48, 0.92, brLen, span.coord - span.width / 2 - 0.35, 0.56, cz);
        pushStaticBox(quayMat, 0.48, 0.92, brLen, span.coord + span.width / 2 + 0.35, 0.56, cz);
      } else if (span.axis === 'ew' && st.axis === 'ns' && span.min <= st.minX && span.max >= st.maxX && span.coord >= st.minZ && span.coord <= st.maxZ) {
        const brLen = st.maxX - st.minX + 6;
        const cx = (st.minX + st.maxX) / 2;
        pushStaticBox(quayMat, brLen, 0.42, span.width + 1.0, cx, 0.15, span.coord);
        pushStaticBox(quayMat, brLen, 0.92, 0.48, cx, 0.56, span.coord - span.width / 2 - 0.35);
        pushStaticBox(quayMat, brLen, 0.92, 0.48, cx, 0.56, span.coord + span.width / 2 + 0.35);
      }
    }
  }

  // Instanced Raised Central Median Dividers (分隔島高度 = 輪胎高度 MEDIAN_TIRE_HEIGHT) + Green Planter + Bollards
  const medianSegments = getFourLaneMedianSegments();
  const medianCurbMat = track(
    new THREE.MeshStandardMaterial({
      map: track(createCurbTexture(maxAnisotropy, '#facc15')),
      normalMap: concreteNormalTex,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.82,
    })
  );
  const medianTurfMat = track(
    new THREE.MeshStandardMaterial({
      map: parkGrassTex,
      roughness: 0.9,
      envMapIntensity: 0.16,
    })
  );
  const medianShrubMat = track(
    new THREE.MeshStandardMaterial({
      map: track(createFoliageTexture(maxAnisotropy)),
      color: 0x2e7d32,
      roughness: 0.84,
    })
  );
  const bollardReflectMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      roughness: 0.4,
    })
  );
  signEmissiveMats.push(bollardReflectMat);

  const unitMedianGeo = track(new THREE.BoxGeometry(1, MEDIAN_TIRE_HEIGHT, 1));
  const unitTurfGeo = track(new THREE.BoxGeometry(1, 0.06, 1));
  const medianCurbInst = new THREE.InstancedMesh(unitMedianGeo, medianCurbMat, medianSegments.length);
  const medianTurfInst = new THREE.InstancedMesh(unitTurfGeo, medianTurfMat, medianSegments.length);

  const medianShrubPositions: Array<[number, number]> = [];
  const medianBollardPositions: Array<[number, number]> = [];

  medianSegments.forEach((seg, idx) => {
    const len = seg.end - seg.start;
    const mid = (seg.start + seg.end) / 2;
    if (seg.axis === 'ns') {
      dummy.position.set(seg.coord, MEDIAN_TIRE_HEIGHT * 0.5, mid);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(MEDIAN_WIDTH, 1, len);
      dummy.updateMatrix();
      medianCurbInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(seg.coord, MEDIAN_TIRE_HEIGHT + 0.03, mid);
      dummy.scale.set(MEDIAN_WIDTH - 0.55, 1, Math.max(2, len - 0.8));
      dummy.updateMatrix();
      medianTurfInst.setMatrixAt(idx, dummy.matrix);

      medianBollardPositions.push([seg.coord, seg.start + 0.6], [seg.coord, seg.end - 0.6]);
      for (let z = seg.start + 6; z <= seg.end - 6; z += 18) {
        medianShrubPositions.push([seg.coord, z]);
      }
      colliders.push({
        minX: seg.coord - MEDIAN_WIDTH / 2,
        maxX: seg.coord + MEDIAN_WIDTH / 2,
        minZ: seg.start,
        maxZ: seg.end,
        maxY: MEDIAN_TIRE_HEIGHT + 0.06,
      });
    } else {
      dummy.position.set(mid, MEDIAN_TIRE_HEIGHT * 0.5, seg.coord);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(len, 1, MEDIAN_WIDTH);
      dummy.updateMatrix();
      medianCurbInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(mid, MEDIAN_TIRE_HEIGHT + 0.03, seg.coord);
      dummy.scale.set(Math.max(2, len - 0.8), 1, MEDIAN_WIDTH - 0.55);
      dummy.updateMatrix();
      medianTurfInst.setMatrixAt(idx, dummy.matrix);

      medianBollardPositions.push([seg.start + 0.6, seg.coord], [seg.end - 0.6, seg.coord]);
      for (let x = seg.start + 6; x <= seg.end - 6; x += 18) {
        medianShrubPositions.push([x, seg.coord]);
      }
      colliders.push({
        minX: seg.start,
        maxX: seg.end,
        minZ: seg.coord - MEDIAN_WIDTH / 2,
        maxZ: seg.coord + MEDIAN_WIDTH / 2,
        maxY: MEDIAN_TIRE_HEIGHT + 0.06,
      });
    }
  });
  [medianCurbInst, medianTurfInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  });

  if (medianShrubPositions.length > 0) {
    const shrubGeo = track(new THREE.DodecahedronGeometry(0.66, 0));
    const shrubInst = new THREE.InstancedMesh(shrubGeo, medianShrubMat, medianShrubPositions.length);
    medianShrubPositions.forEach(([sx, sz], i) => {
      dummy.position.set(sx, MEDIAN_TIRE_HEIGHT + 0.34, sz);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(1.0, 0.85, 1.0);
      dummy.updateMatrix();
      shrubInst.setMatrixAt(i, dummy.matrix);
    });
    shrubInst.instanceMatrix.needsUpdate = true;
    shrubInst.computeBoundingSphere();
    scene.add(shrubInst);
  }

  if (medianBollardPositions.length > 0) {
    const bGeo = track(new THREE.CylinderGeometry(0.11, 0.13, 0.82, 8));
    const bInst = new THREE.InstancedMesh(bGeo, bollardReflectMat, medianBollardPositions.length);
    medianBollardPositions.forEach(([bx, bz], i) => {
      dummy.position.set(bx, MEDIAN_TIRE_HEIGHT + 0.4, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bInst.setMatrixAt(i, dummy.matrix);
    });
    bInst.instanceMatrix.needsUpdate = true;
    bInst.computeBoundingSphere();
    scene.add(bInst);
  }

  // --- 3B. TAIWAN TRAFFIC SIGNALS: WHITE-GRAY POLES, BLACK-YELLOW REFLECTORS, T-SHAPED MEDIAN POLES, 4-LIGHT [RED|YELLOW|LEFT-ARROW|GREEN] & 48s CYCLE ---
  const steelSlateTex = track(createPaintedSteelTexture(0x334155, maxAnisotropy));
  const steelWhiteTex = track(createPaintedSteelTexture(0xe2e8f0, maxAnisotropy));
  const steelRedTex = track(createPaintedSteelTexture(0xdc2626, maxAnisotropy));
  const steelOrangeTex = track(createPaintedSteelTexture(0xea580c, maxAnisotropy));
  const steelSilverTex = track(createPaintedSteelTexture(0xcbd5e1, maxAnisotropy));
  const baseReflectTex = track(createSignalBaseReflectorTexture(maxAnisotropy));
  const lampBaseReflectTex = track(createStreetLampBaseReflectorTexture(maxAnisotropy));

  // White-gray Taiwan signal pole material (白灰色號誌燈桿) + black-yellow reflective base collar (黑黃反光條)
  const signalPoleMat = track(
    new THREE.MeshStandardMaterial({ map: steelWhiteTex, color: 0xe5e7eb, metalness: 0.45, roughness: 0.38 })
  );
  const signalBaseReflectMat = track(
    new THREE.MeshStandardMaterial({ map: baseReflectTex, roughness: 0.42, metalness: 0.15 })
  );
  const lampBaseReflectMat = track(
    new THREE.MeshStandardMaterial({ map: lampBaseReflectTex, roughness: 0.36, metalness: 0.15 })
  );
  const signalHousingMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b4758, metalness: 0.35, roughness: 0.44 })
  );
  const signalTrimMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.2, roughness: 0.38 })
  );
  const signalFaceMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0b1120, roughness: 0.6, metalness: 0.1 })
  );
  const redLightMat = track(new THREE.MeshBasicMaterial({ color: 0xff2b2b, toneMapped: false }));
  const yellowLightMat = track(new THREE.MeshBasicMaterial({ color: 0xffd000, toneMapped: false }));
  const greenLightMat = track(new THREE.MeshBasicMaterial({ color: 0x1aff66, toneMapped: false }));
  const signalGlowTex = track(createTrafficSignalGlowTexture());
  const redGlowMat = track(
    new THREE.MeshBasicMaterial({
      map: signalGlowTex,
      color: 0xff3b3b,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
      toneMapped: false,
    })
  );
  const yellowGlowMat = track(
    new THREE.MeshBasicMaterial({
      map: signalGlowTex,
      color: 0xffcc00,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
      toneMapped: false,
    })
  );
  const greenGlowMat = track(
    new THREE.MeshBasicMaterial({
      map: signalGlowTex,
      color: 0x22ff66,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
      toneMapped: false,
    })
  );
  const yellowDimMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2606, emissive: 0x78350f, emissiveIntensity: 0.12, roughness: 0.5 }));
  const dimSocketMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 }));
  const pedBoxMat = signalHousingMat;

  const isOnMedianSeg = (x: number, z: number): boolean => {
    const halfW = MEDIAN_WIDTH / 2;
    for (const seg of medianSegments) {
      if (seg.axis === 'ns') {
        if (Math.abs(x - seg.coord) <= halfW && z >= seg.start && z <= seg.end) return true;
      } else {
        if (Math.abs(z - seg.coord) <= halfW && x >= seg.start && x <= seg.end) return true;
      }
    }
    return false;
  };

  const leftArrowMat = track(
    new THREE.MeshBasicMaterial({
      map: track(createTrafficLeftArrowTexture(maxAnisotropy)),
      toneMapped: false,
    })
  );
  const pedRedLightMat = track(
    new THREE.MeshBasicMaterial({
      map: track(createPedestrianSignalTexture('red', maxAnisotropy)),
      toneMapped: false,
    })
  );
  const pedGreenLightMat = track(
    new THREE.MeshBasicMaterial({
      map: track(createPedestrianSignalTexture('green', maxAnisotropy)),
      toneMapped: false,
    })
  );

  interface SignalArmPlacement {
    interIdx: number;
    axis: 'ns' | 'ew';
    mode: SignalTimingMode;
    x: number;
    z: number;
    armRotY: number;
    armScaleX: number;
    headX: number;
    headZ: number;
    headRotY: number;
    signX: number;
    signZ: number;
    signScale: number;
    roadLabel: string;
    crossLabel: string;
    hasMast: boolean;
    mastYOffset: number;
  }
  const signalArms: SignalArmPlacement[] = [];
  const pushSignalArm = (
    interIdx: number,
    axis: 'ns' | 'ew',
    mode: SignalTimingMode,
    mastX: number,
    mastZ: number,
    armRotY: number,
    armScaleX: number,
    headDist: number,
    headRotY: number,
    hasMast: boolean,
    mastYOffset: number,
    roadLabel: string,
    crossLabel: string
  ) => {
    // sigArmGeo extends along local -X: world dir = (-cos(armRotY), sin(armRotY))
    const armDirX = -Math.cos(armRotY);
    const armDirZ = Math.sin(armRotY);
    const signDist = headDist >= 4.0 ? 2.0 : 1.4;
    signalArms.push({
      interIdx,
      axis,
      mode,
      x: mastX,
      z: mastZ,
      armRotY,
      armScaleX,
      headX: mastX + armDirX * headDist,
      headZ: mastZ + armDirZ * headDist,
      headRotY,
      signX: mastX + armDirX * signDist,
      signZ: mastZ + armDirZ * signDist,
      signScale: headDist >= 4.0 ? 1.0 : 0.72,
      roadLabel,
      crossLabel,
      hasMast,
      mastYOffset,
    });
  };

  validIntersections.forEach((inter, interIdx) => {
    const offX = inter.w / 2 + 1.5;
    const offZ = inter.d / 2 + 1.5;
    const nsMode = getIntersectionAxisSignalMode(inter, 'ns');
    const ewMode = getIntersectionAxisSignalMode(inter, 'ew');

    if (inter.isInterchange) {
      // Hwy 61 interchange ramp junctions: place 4 directional signals right at the intersection corners
      // N-S ramp arms
      pushSignalArm(interIdx, 'ns', nsMode, inter.x + offX, inter.z - offZ, 0, 0.72, 3.2, 0, true, 0, inter.nsName, `× ${inter.ewName}`);
      pushSignalArm(interIdx, 'ns', nsMode, inter.x - offX, inter.z + offZ, Math.PI, 0.72, 3.2, Math.PI, true, 0, inter.nsName, `× ${inter.ewName}`);

      // E-W crossroad arms
      const ewArmScale = inter.ewLanes === 4 ? 1.15 : 1.0;
      const ewHeadDist = inter.ewLanes === 4 ? 5.8 : 4.15;
      pushSignalArm(interIdx, 'ew', ewMode, inter.x - offX, inter.z - offZ, Math.PI / 2, ewArmScale, ewHeadDist, Math.PI / 2, true, 0, inter.ewName, `× ${inter.nsName}`);
      pushSignalArm(interIdx, 'ew', ewMode, inter.x + offX, inter.z + offZ, -Math.PI / 2, ewArmScale, ewHeadDist, -Math.PI / 2, true, 0, inter.ewName, `× ${inter.nsName}`);
      return;
    }

    // 1. N-S Road Signals (Right-hand drive: +X Northbound faces +Z (0); -X Southbound faces -Z (PI))
    if (inter.nsLanes === 4) {
      const mzNorth = inter.z - (inter.d / 2 + 7.2);
      const mzSouth = inter.z + (inter.d / 2 + 7.2);
      // North median T-pole (or NE corner fallback when bridge/2-lane meets intersection)
      if (isOnMedianSeg(inter.x, mzNorth)) {
        pushSignalArm(interIdx, 'ns', nsMode, inter.x, mzNorth, Math.PI, 1.05, 5.6, 0, true, MEDIAN_TIRE_HEIGHT, inter.nsName, `× ${inter.ewName}`);
        pushSignalArm(interIdx, 'ns', nsMode, inter.x, mzNorth, 0, 1.05, 5.6, Math.PI, false, MEDIAN_TIRE_HEIGHT, inter.nsName, `× ${inter.ewName}`);
      } else {
        pushSignalArm(interIdx, 'ns', nsMode, inter.x + offX, inter.z - offZ, 0, 1.1, 5.6, 0, true, 0, inter.nsName, `× ${inter.ewName}`);
      }
      // South median T-pole (or SW corner fallback)
      if (isOnMedianSeg(inter.x, mzSouth)) {
        pushSignalArm(interIdx, 'ns', nsMode, inter.x, mzSouth, Math.PI, 1.05, 5.6, 0, true, MEDIAN_TIRE_HEIGHT, inter.nsName, `× ${inter.ewName}`);
        pushSignalArm(interIdx, 'ns', nsMode, inter.x, mzSouth, 0, 1.05, 5.6, Math.PI, false, MEDIAN_TIRE_HEIGHT, inter.nsName, `× ${inter.ewName}`);
      } else {
        pushSignalArm(interIdx, 'ns', nsMode, inter.x - offX, inter.z + offZ, Math.PI, 1.1, 5.6, Math.PI, true, 0, inter.nsName, `× ${inter.ewName}`);
      }
    } else {
      pushSignalArm(interIdx, 'ns', nsMode, inter.x + offX, inter.z - offZ, 0, 1.0, 4.15, 0, true, 0, inter.nsName, `× ${inter.ewName}`);
      pushSignalArm(interIdx, 'ns', nsMode, inter.x - offX, inter.z + offZ, Math.PI, 1.0, 4.15, Math.PI, true, 0, inter.nsName, `× ${inter.ewName}`);
    }

    // 2. E-W Road Signals (Right-hand drive: +Z Eastbound faces -X (-PI/2); -Z Westbound faces +X (+PI/2))
    if (inter.ewLanes === 4) {
      const mxWest = inter.x - (inter.w / 2 + 7.2);
      const mxEast = inter.x + (inter.w / 2 + 7.2);
      // West median T-pole (or NW corner fallback)
      if (isOnMedianSeg(mxWest, inter.z)) {
        pushSignalArm(interIdx, 'ew', ewMode, mxWest, inter.z, Math.PI / 2, 1.05, 5.6, -Math.PI / 2, true, MEDIAN_TIRE_HEIGHT, inter.ewName, `× ${inter.nsName}`);
        pushSignalArm(interIdx, 'ew', ewMode, mxWest, inter.z, -Math.PI / 2, 1.05, 5.6, Math.PI / 2, false, MEDIAN_TIRE_HEIGHT, inter.ewName, `× ${inter.nsName}`);
      } else {
        pushSignalArm(interIdx, 'ew', ewMode, inter.x - offX, inter.z - offZ, Math.PI / 2, 1.1, 5.6, Math.PI / 2, true, 0, inter.ewName, `× ${inter.nsName}`);
      }
      // East median T-pole (or SE corner fallback)
      if (isOnMedianSeg(mxEast, inter.z)) {
        pushSignalArm(interIdx, 'ew', ewMode, mxEast, inter.z, Math.PI / 2, 1.05, 5.6, -Math.PI / 2, true, MEDIAN_TIRE_HEIGHT, inter.ewName, `× ${inter.nsName}`);
        pushSignalArm(interIdx, 'ew', ewMode, mxEast, inter.z, -Math.PI / 2, 1.05, 5.6, Math.PI / 2, false, MEDIAN_TIRE_HEIGHT, inter.ewName, `× ${inter.nsName}`);
      } else {
        pushSignalArm(interIdx, 'ew', ewMode, inter.x + offX, inter.z + offZ, -Math.PI / 2, 1.1, 5.6, -Math.PI / 2, true, 0, inter.ewName, `× ${inter.nsName}`);
      }
    } else {
      pushSignalArm(interIdx, 'ew', ewMode, inter.x - offX, inter.z - offZ, Math.PI / 2, 1.0, 4.15, Math.PI / 2, true, 0, inter.ewName, `× ${inter.nsName}`);
      pushSignalArm(interIdx, 'ew', ewMode, inter.x + offX, inter.z + offZ, -Math.PI / 2, 1.0, 4.15, -Math.PI / 2, true, 0, inter.ewName, `× ${inter.nsName}`);
    }
  });

  // Collect crosswalk-oriented pedestrian signals at every valid intersection corner (朝向斑馬線)
  const mastCornerSet = new Set<string>();
  signalArms.forEach((sa) => {
    if (sa.hasMast) {
      mastCornerSet.add(`${Math.round(sa.x * 10)},${Math.round(sa.z * 10)}`);
    }
  });

  const pedPlacements: CrosswalkPedestrianPlacement[] = [];
  const pedDedicatedPosts = new Map<string, { x: number; z: number }>();
  validIntersections.forEach((inter, interIdx) => {
    const corners = getIntersectionPedestrianSignals(inter, interIdx);
    for (const p of corners) {
      if (isWaterAt(p.x, p.z)) continue;
      pedPlacements.push(p);
      const key = `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`;
      if (!mastCornerSet.has(key) && !pedDedicatedPosts.has(key)) {
        pedDedicatedPosts.set(key, { x: p.x, z: p.z });
      }
    }
  });
  const pedPostCoords = Array.from(pedDedicatedPosts.values());

  const sigMastGeo = track(new THREE.CylinderGeometry(0.14, 0.2, 6.45, 8));
  sigMastGeo.translate(0, 3.225, 0);
  const sigCollarGeo = track(new THREE.CylinderGeometry(0.215, 0.235, 1.45, 10));
  sigCollarGeo.translate(0, 0.725, 0);
  const sigArmGeo = track(new THREE.CylinderGeometry(0.095, 0.125, 6.6, 8));
  sigArmGeo.rotateZ(Math.PI / 2);
  sigArmGeo.translate(-3.2, 6.15, 0);

  const pedPostGeo = track(new THREE.CylinderGeometry(0.075, 0.095, 3.45, 8));
  pedPostGeo.translate(0, 1.725, 0);
  const pedCollarGeo = track(new THREE.CylinderGeometry(0.105, 0.115, 1.05, 8));
  pedCollarGeo.translate(0, 0.525, 0);

  const mergeBoxParts = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    if (!merged) {
      const fallback = new THREE.BoxGeometry(0.5, 0.5, 0.5);
      fallback.computeBoundingBox();
      fallback.computeBoundingSphere();
      return track(fallback);
    }
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return track(merged);
  };

  // Dual-window Pedestrian Signal Housing mounted at crosswalk corners facing zebra stripes (小紅人 / 小綠人)
  const pedParts: THREE.BufferGeometry[] = [
    new THREE.BoxGeometry(0.40, 0.86, 0.28).translate(0, 2.85, 0.34),
    new THREE.BoxGeometry(0.14, 0.14, 0.22).translate(0, 2.85, 0.14),
  ];
  for (const vy of [3.24, 2.81]) {
    pedParts.push(new THREE.BoxGeometry(0.34, 0.045, 0.18).translate(0, vy, 0.54));
    for (const sx of [-0.165, 0.165]) {
      pedParts.push(new THREE.BoxGeometry(0.035, 0.22, 0.16).translate(sx, vy - 0.13, 0.52));
    }
  }
  const pedBoxGeo = mergeBoxParts(pedParts);
  const pedFaceGeo = track(new THREE.BoxGeometry(0.35, 0.78, 0.02));
  pedFaceGeo.translate(0, 2.85, 0.478);

  const pedSocketGeoTop = track(new THREE.PlaneGeometry(0.30, 0.30));
  pedSocketGeoTop.translate(0, 3.07, 0.492);
  const pedSocketGeoBot = track(new THREE.PlaneGeometry(0.30, 0.30));
  pedSocketGeoBot.translate(0, 2.63, 0.492);
  const litPedRedGeo = track(new THREE.PlaneGeometry(0.31, 0.31));
  litPedRedGeo.translate(0, 3.07, 0.504);
  const litPedGreenGeo = track(new THREE.PlaneGeometry(0.31, 0.31));
  litPedGreenGeo.translate(0, 2.63, 0.504);
  const litPedRedGlowGeo = track(new THREE.PlaneGeometry(0.52, 0.52));
  litPedRedGlowGeo.translate(0, 3.07, 0.52);
  const litPedGreenGlowGeo = track(new THREE.PlaneGeometry(0.52, 0.52));
  litPedGreenGlowGeo.translate(0, 2.63, 0.52);

  // Single-sided 3-light housing [Red (-0.60), Yellow (0), Green (+0.60)] facing +Z with visors & backplate trim
  const box3Parts: THREE.BufferGeometry[] = [
    new THREE.BoxGeometry(2.20, 0.78, 0.54).translate(0, 6.15, 0),
    new THREE.BoxGeometry(0.42, 0.42, 0.24).translate(0, 6.15, -0.34),
  ];
  for (const lx of [-0.6, 0, 0.6]) {
    box3Parts.push(new THREE.BoxGeometry(0.40, 0.055, 0.28).translate(lx, 6.41, 0.38));
    for (const sx of [-0.19, 0.19]) {
      box3Parts.push(new THREE.BoxGeometry(0.04, 0.26, 0.22).translate(lx + sx, 6.26, 0.36));
    }
  }
  const sigBox3Geo = mergeBoxParts(box3Parts);
  const sigTrim3Geo = track(new THREE.BoxGeometry(2.34, 0.90, 0.05));
  sigTrim3Geo.translate(0, 6.15, -0.18);
  const sigFace3Geo = track(new THREE.BoxGeometry(2.02, 0.56, 0.04));
  sigFace3Geo.translate(0, 6.15, 0.265);

  // Single-sided 4-light housing [Red (-0.84), Yellow (-0.28), LeftArrow (+0.28), Green (+0.84)] facing +Z
  const box4Parts: THREE.BufferGeometry[] = [
    new THREE.BoxGeometry(2.82, 0.78, 0.54).translate(0, 6.15, 0),
    new THREE.BoxGeometry(0.46, 0.42, 0.24).translate(0, 6.15, -0.34),
  ];
  for (const lx of [-0.84, -0.28, 0.28, 0.84]) {
    box4Parts.push(new THREE.BoxGeometry(0.40, 0.055, 0.28).translate(lx, 6.41, 0.38));
    for (const sx of [-0.19, 0.19]) {
      box4Parts.push(new THREE.BoxGeometry(0.04, 0.26, 0.22).translate(lx + sx, 6.26, 0.36));
    }
  }
  const sigBox4Geo = mergeBoxParts(box4Parts);
  const sigTrim4Geo = track(new THREE.BoxGeometry(2.96, 0.90, 0.05));
  sigTrim4Geo.translate(0, 6.15, -0.18);
  const sigFace4Geo = track(new THREE.BoxGeometry(2.64, 0.56, 0.04));
  sigFace4Geo.translate(0, 6.15, 0.265);

  const makeFrontLensGeo = (radius: number, wSegs: number, hSegs: number, lx: number, zOffset: number) => {
    const g = track(new THREE.SphereGeometry(radius, wSegs, hSegs));
    g.translate(lx, 6.15, zOffset);
    return g;
  };
  const makeFrontGlowGeo = (lx: number, zOffset: number) => {
    const g = track(new THREE.PlaneGeometry(0.62, 0.62));
    g.translate(lx, 6.15, zOffset);
    return g;
  };

  // 3-light lenses
  const dim3RedGeo = makeFrontLensGeo(0.145, 10, 8, -0.6, 0.285);
  const dim3YellowGeo = makeFrontLensGeo(0.145, 10, 8, 0, 0.285);
  const dim3GreenGeo = makeFrontLensGeo(0.145, 10, 8, 0.6, 0.285);
  const lit3RedGeo = makeFrontLensGeo(0.175, 12, 10, -0.6, 0.315);
  const lit3YellowGeo = makeFrontLensGeo(0.175, 12, 10, 0, 0.315);
  const lit3GreenGeo = makeFrontLensGeo(0.175, 12, 10, 0.6, 0.315);
  const lit3RedGlowGeo = makeFrontGlowGeo(-0.6, 0.39);
  const lit3YellowGlowGeo = makeFrontGlowGeo(0, 0.39);
  const lit3GreenGlowGeo = makeFrontGlowGeo(0.6, 0.39);

  // 4-light lenses: [Red (-0.84), Yellow (-0.28), LeftArrow (+0.28), Green (+0.84)]
  const dim4RedGeo = makeFrontLensGeo(0.145, 10, 8, -0.84, 0.285);
  const dim4YellowGeo = makeFrontLensGeo(0.145, 10, 8, -0.28, 0.285);
  const dim4ArrowGeo = makeFrontLensGeo(0.145, 10, 8, 0.28, 0.285);
  const dim4GreenGeo = makeFrontLensGeo(0.145, 10, 8, 0.84, 0.285);
  const lit4RedGeo = makeFrontLensGeo(0.175, 12, 10, -0.84, 0.315);
  const lit4YellowGeo = makeFrontLensGeo(0.175, 12, 10, -0.28, 0.315);
  const lit4ArrowGeo = track(new THREE.CircleGeometry(0.18, 16));
  lit4ArrowGeo.translate(0.28, 6.15, 0.335);
  const lit4GreenGeo = makeFrontLensGeo(0.175, 12, 10, 0.84, 0.315);
  const lit4RedGlowGeo = makeFrontGlowGeo(-0.84, 0.39);
  const lit4YellowGlowGeo = makeFrontGlowGeo(-0.28, 0.39);
  const lit4ArrowGlowGeo = makeFrontGlowGeo(0.28, 0.39);
  const lit4GreenGlowGeo = makeFrontGlowGeo(0.84, 0.39);

  const arms3 = signalArms.filter((sa) => sa.mode !== 'arrow_4_primary');
  const arms4 = signalArms.filter((sa) => sa.mode === 'arrow_4_primary');
  const totalArms = signalArms.length;
  const count3 = Math.max(1, arms3.length);
  const count4 = Math.max(1, arms4.length);

  // Front-facing LED Countdown Plane Geometries (tileIdx 1..28 during Red)
  const countdown3Geo = track(new THREE.PlaneGeometry(0.36, 0.36));
  countdown3Geo.translate(0, 6.15, 0.345);
  const countdown3TileAttr = new THREE.InstancedBufferAttribute(new Float32Array(count3), 1);
  countdown3TileAttr.setUsage(THREE.DynamicDrawUsage);
  countdown3Geo.setAttribute('aTileIdx', countdown3TileAttr);

  const countdown4Geo = track(new THREE.PlaneGeometry(0.36, 0.36));
  countdown4Geo.translate(-0.28, 6.15, 0.345);
  const countdown4TileAttr = new THREE.InstancedBufferAttribute(new Float32Array(count4), 1);
  countdown4TileAttr.setUsage(THREE.DynamicDrawUsage);
  countdown4Geo.setAttribute('aTileIdx', countdown4TileAttr);

  const countdownAtlasTex = track(createSignalCountdownAtlasTexture(maxAnisotropy));
  const countdownMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: countdownAtlasTex },
      },
      vertexShader: `
        attribute float aTileIdx;
        varying vec2 vAtlasUv;
        void main() {
          float col = mod(aTileIdx, 8.0);
          float row = floor(aTileIdx / 8.0);
          vAtlasUv = vec2((col + uv.x) / 8.0, (3.0 - row + uv.y) / 4.0);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec2 vAtlasUv;
        void main() {
          vec2 local = fract(vec2(vAtlasUv.x * 8.0, vAtlasUv.y * 4.0)) - 0.5;
          if (length(local) > 0.45) discard;
          vec4 c = texture2D(uMap, vAtlasUv);
          gl_FragColor = vec4(c.rgb * 1.45, 1.0);
          #include <colorspace_fragment>
        }
      `,
    })
  );

  const mastArmIndices = signalArms.map((sa, idx) => (sa.hasMast ? idx : -1)).filter((i) => i >= 0);
  const mastCount = Math.max(1, mastArmIndices.length);
  const armCount = Math.max(1, totalArms);
  const pedCount = Math.max(1, pedPlacements.length);
  const pedPostCount = Math.max(1, pedPostCoords.length);

  const sigMastInst = new THREE.InstancedMesh(sigMastGeo, signalPoleMat, mastCount);
  const sigCollarInst = new THREE.InstancedMesh(sigCollarGeo, signalBaseReflectMat, mastCount);
  const sigArmInst = new THREE.InstancedMesh(sigArmGeo, signalPoleMat, armCount);

  const pedPostInst = new THREE.InstancedMesh(pedPostGeo, signalPoleMat, pedPostCount);
  const pedCollarInst = new THREE.InstancedMesh(pedCollarGeo, signalBaseReflectMat, pedPostCount);
  const pedBoxInst = new THREE.InstancedMesh(pedBoxGeo, pedBoxMat, pedCount);
  const pedFaceInst = new THREE.InstancedMesh(pedFaceGeo, signalFaceMat, pedCount);
  const pedRedSocketInst = new THREE.InstancedMesh(pedSocketGeoTop, dimSocketMat, pedCount);
  const pedGreenSocketInst = new THREE.InstancedMesh(pedSocketGeoBot, dimSocketMat, pedCount);
  const litPedRedInst = new THREE.InstancedMesh(litPedRedGeo, pedRedLightMat, pedCount);
  const litPedGreenInst = new THREE.InstancedMesh(litPedGreenGeo, pedGreenLightMat, pedCount);
  const litPedRedGlowInst = new THREE.InstancedMesh(litPedRedGlowGeo, redGlowMat, pedCount);
  const litPedGreenGlowInst = new THREE.InstancedMesh(litPedGreenGlowGeo, greenGlowMat, pedCount);

  // 3-light InstancedMeshes
  const sigBox3Inst = new THREE.InstancedMesh(sigBox3Geo, signalHousingMat, count3);
  const sigTrim3Inst = new THREE.InstancedMesh(sigTrim3Geo, signalTrimMat, count3);
  const sigFace3Inst = new THREE.InstancedMesh(sigFace3Geo, signalFaceMat, count3);
  const dim3RedSocketInst = new THREE.InstancedMesh(dim3RedGeo, dimSocketMat, count3);
  const dim3YellowSocketInst = new THREE.InstancedMesh(dim3YellowGeo, yellowDimMat, count3);
  const dim3GreenSocketInst = new THREE.InstancedMesh(dim3GreenGeo, dimSocketMat, count3);
  const lit3RedInst = new THREE.InstancedMesh(lit3RedGeo, redLightMat, count3);
  const lit3YellowInst = new THREE.InstancedMesh(lit3YellowGeo, yellowLightMat, count3);
  const lit3GreenInst = new THREE.InstancedMesh(lit3GreenGeo, greenLightMat, count3);
  const lit3RedGlowInst = new THREE.InstancedMesh(lit3RedGlowGeo, redGlowMat, count3);
  const lit3YellowGlowInst = new THREE.InstancedMesh(lit3YellowGlowGeo, yellowGlowMat, count3);
  const lit3GreenGlowInst = new THREE.InstancedMesh(lit3GreenGlowGeo, greenGlowMat, count3);
  const countdown3Inst = new THREE.InstancedMesh(countdown3Geo, countdownMat, count3);

  // 4-light InstancedMeshes
  const sigBox4Inst = new THREE.InstancedMesh(sigBox4Geo, signalHousingMat, count4);
  const sigTrim4Inst = new THREE.InstancedMesh(sigTrim4Geo, signalTrimMat, count4);
  const sigFace4Inst = new THREE.InstancedMesh(sigFace4Geo, signalFaceMat, count4);
  const dim4RedSocketInst = new THREE.InstancedMesh(dim4RedGeo, dimSocketMat, count4);
  const dim4YellowSocketInst = new THREE.InstancedMesh(dim4YellowGeo, yellowDimMat, count4);
  const dim4ArrowSocketInst = new THREE.InstancedMesh(dim4ArrowGeo, dimSocketMat, count4);
  const dim4GreenSocketInst = new THREE.InstancedMesh(dim4GreenGeo, dimSocketMat, count4);
  const lit4RedInst = new THREE.InstancedMesh(lit4RedGeo, redLightMat, count4);
  const lit4YellowInst = new THREE.InstancedMesh(lit4YellowGeo, yellowLightMat, count4);
  const lit4ArrowInst = new THREE.InstancedMesh(lit4ArrowGeo, leftArrowMat, count4);
  const lit4GreenInst = new THREE.InstancedMesh(lit4GreenGeo, greenLightMat, count4);
  const lit4RedGlowInst = new THREE.InstancedMesh(lit4RedGlowGeo, redGlowMat, count4);
  const lit4YellowGlowInst = new THREE.InstancedMesh(lit4YellowGlowGeo, yellowGlowMat, count4);
  const lit4ArrowGlowInst = new THREE.InstancedMesh(lit4ArrowGlowGeo, greenGlowMat, count4);
  const lit4GreenGlowInst = new THREE.InstancedMesh(lit4GreenGlowGeo, greenGlowMat, count4);
  const countdown4Inst = new THREE.InstancedMesh(countdown4Geo, countdownMat, count4);

  // Dark-green Taiwanese road-name plates mounted directly beside signal heads (merged into 1 InstancedMesh via dynamic atlas)
  const signalRoadSignGeo = track(new THREE.BoxGeometry(2.15, 0.62, 0.12));
  const uniqueSignKeyIndex = new Map<string, number>();
  const uniqueSignEntries: Array<{ roadLabel: string; crossLabel: string }> = [];
  signalArms.forEach((sa) => {
    const key = `${sa.roadLabel}|${sa.crossLabel}`;
    if (!uniqueSignKeyIndex.has(key)) {
      uniqueSignKeyIndex.set(key, uniqueSignEntries.length);
      uniqueSignEntries.push({ roadLabel: sa.roadLabel, crossLabel: sa.crossLabel });
    }
  });

  const rsAtlasCols = 8;
  const rsAtlasRows = Math.max(1, Math.ceil(Math.max(1, uniqueSignEntries.length) / rsAtlasCols));
  const rsCellW = 256;
  const rsCellH = 72;
  const rsAtlasCanvas = document.createElement('canvas');
  rsAtlasCanvas.width = rsAtlasCols * rsCellW;
  rsAtlasCanvas.height = rsAtlasRows * rsCellH;
  const rsCtx = rsAtlasCanvas.getContext('2d')!;
  rsCtx.fillStyle = '#065f46';
  rsCtx.fillRect(0, 0, rsAtlasCanvas.width, rsAtlasCanvas.height);

  uniqueSignEntries.forEach((entry, tileIdx) => {
    const col = tileIdx % rsAtlasCols;
    const row = Math.floor(tileIdx / rsAtlasCols);
    const ox = col * rsCellW;
    const oy = row * rsCellH;

    rsCtx.fillStyle = '#065f46';
    rsCtx.fillRect(ox, oy, rsCellW, rsCellH);
    rsCtx.strokeStyle = '#ecfdf5';
    rsCtx.lineWidth = 3;
    rsCtx.strokeRect(ox + 4, oy + 4, rsCellW - 8, rsCellH - 8);

    const label = entry.roadLabel.trim() || '布袋鎮街道';
    const fontSize = label.length > 9 ? 20 : label.length > 7 ? 23 : 27;
    rsCtx.fillStyle = '#ffffff';
    rsCtx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
    rsCtx.textAlign = 'center';
    rsCtx.textBaseline = 'middle';
    rsCtx.fillText(label, ox + rsCellW * 0.5, oy + 28, rsCellW - 22);

    rsCtx.fillStyle = '#d1fae5';
    rsCtx.font = 'bold 11px "Chakra Petch", "Noto Sans TC", sans-serif';
    rsCtx.fillText(entry.crossLabel, ox + rsCellW * 0.5, oy + 54, rsCellW - 26);
  });

  const roadSignAtlasTex = track(new THREE.CanvasTexture(rsAtlasCanvas));
  roadSignAtlasTex.colorSpace = THREE.SRGBColorSpace;
  roadSignAtlasTex.anisotropy = Math.min(4, maxAnisotropy);
  roadSignAtlasTex.needsUpdate = true;

  const roadSignTileArr = new Float32Array(Math.max(1, signalArms.length));
  const roadSignTileAttr = new THREE.InstancedBufferAttribute(roadSignTileArr, 1);
  signalRoadSignGeo.setAttribute('aTileIdx', roadSignTileAttr);

  const roadSignMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: roadSignAtlasTex },
        uCols: { value: rsAtlasCols },
        uRows: { value: rsAtlasRows },
      },
      vertexShader: `
        attribute float aTileIdx;
        uniform float uCols;
        uniform float uRows;
        varying vec2 vAtlasUv;
        void main() {
          float col = mod(aTileIdx, uCols);
          float row = floor(aTileIdx / uCols);
          vAtlasUv = vec2((col + uv.x) / uCols, (uRows - 1.0 - row + uv.y) / uRows);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec2 vAtlasUv;
        void main() {
          vec4 c = texture2D(uMap, vAtlasUv);
          gl_FragColor = vec4(c.rgb * 1.08, 1.0);
          #include <colorspace_fragment>
        }
      `,
    })
  );

  const mastIndexByKey = new Map<string, number>();
  const mastCoords: Array<{ x: number; y: number; z: number; headX: number; headZ: number }> = [];
  const arm3IndicesByMast: number[][] = [];
  const arm4IndicesByMast: number[][] = [];
  const pedIndicesByMast: number[][] = [];
  const armRoadSignRefs: Array<{ mastIdx: number; instIdx: number; upright: THREE.Matrix4 }> = [];

  const roadSignInst = new THREE.InstancedMesh(signalRoadSignGeo, roadSignMat, Math.max(1, signalArms.length));

  let mastCounter = 0;
  let arm3Counter = 0;
  let arm4Counter = 0;
  signalArms.forEach((sa, idx) => {
    const mastKey = `${Math.round(sa.x * 10)},${Math.round(sa.z * 10)},${Math.round(sa.mastYOffset * 10)}`;
    if (sa.hasMast) {
      mastIndexByKey.set(mastKey, mastCounter);
      mastCoords.push({ x: sa.x, y: sa.mastYOffset, z: sa.z, headX: sa.headX, headZ: sa.headZ });
      arm3IndicesByMast.push([]);
      arm4IndicesByMast.push([]);
      pedIndicesByMast.push([]);
      dummy.position.set(sa.x, sa.mastYOffset, sa.z);
      dummy.rotation.set(0, sa.headRotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sigMastInst.setMatrixAt(mastCounter, dummy.matrix);
      sigCollarInst.setMatrixAt(mastCounter, dummy.matrix);
      mastCounter++;
    }
    const ownerMastIdx = mastIndexByKey.get(mastKey) ?? 0;

    dummy.position.set(sa.x, sa.mastYOffset, sa.z);
    dummy.rotation.set(0, sa.armRotY, 0);
    dummy.scale.set(sa.armScaleX, 1, 1);
    dummy.updateMatrix();
    sigArmInst.setMatrixAt(idx, dummy.matrix);

    if (sa.mode === 'arrow_4_primary') {
      arm4IndicesByMast[ownerMastIdx]?.push(arm4Counter++);
    } else {
      arm3IndicesByMast[ownerMastIdx]?.push(arm3Counter++);
    }

    // Mount dark-green road sign facing oncoming drivers beside the signal housing
    const signKey = `${sa.roadLabel}|${sa.crossLabel}`;
    const tileIdx = uniqueSignKeyIndex.get(signKey) ?? 0;
    roadSignTileAttr.setX(idx, tileIdx);
    dummy.position.set(sa.signX, sa.mastYOffset + 6.15, sa.signZ);
    dummy.rotation.set(0, sa.headRotY, 0);
    dummy.scale.set(sa.signScale, sa.signScale, 1);
    dummy.updateMatrix();
    const uprightSignMat = dummy.matrix.clone();
    roadSignInst.setMatrixAt(idx, uprightSignMat);
    armRoadSignRefs.push({ mastIdx: ownerMastIdx, instIdx: idx, upright: uprightSignMat });
  });

  pedPostCoords.forEach((pt, idx) => {
    dummy.position.set(pt.x, 0, pt.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pedPostInst.setMatrixAt(idx, dummy.matrix);
    pedCollarInst.setMatrixAt(idx, dummy.matrix);
  });

  const pedPostKeyToIdx = new Map<string, number>();
  pedPostCoords.forEach((pt, idx) => {
    pedPostKeyToIdx.set(`${Math.round(pt.x * 10)},${Math.round(pt.z * 10)}`, idx);
  });
  const mastXZToIdx = new Map<string, number>();
  mastCoords.forEach((mc, idx) => {
    mastXZToIdx.set(`${Math.round(mc.x * 10)},${Math.round(mc.z * 10)}`, idx);
  });
  const pedIndicesByPost: number[][] = Array.from({ length: pedPostCount }, () => []);

  pedPlacements.forEach((p, idx) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pedBoxInst.setMatrixAt(idx, dummy.matrix);
    pedFaceInst.setMatrixAt(idx, dummy.matrix);
    pedRedSocketInst.setMatrixAt(idx, dummy.matrix);
    pedGreenSocketInst.setMatrixAt(idx, dummy.matrix);

    const key = `${Math.round(p.x * 10)},${Math.round(p.z * 10)}`;
    const mIdx = mastXZToIdx.get(key);
    if (mIdx !== undefined) {
      pedIndicesByMast[mIdx].push(idx);
    } else {
      const ppIdx = pedPostKeyToIdx.get(key);
      if (ppIdx !== undefined) {
        pedIndicesByPost[ppIdx].push(idx);
      }
    }
  });

  arms3.forEach((sa, i3) => {
    dummy.position.set(sa.headX, sa.mastYOffset, sa.headZ);
    dummy.rotation.set(0, sa.headRotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sigBox3Inst.setMatrixAt(i3, dummy.matrix);
    sigTrim3Inst.setMatrixAt(i3, dummy.matrix);
    sigFace3Inst.setMatrixAt(i3, dummy.matrix);
    dim3RedSocketInst.setMatrixAt(i3, dummy.matrix);
    dim3YellowSocketInst.setMatrixAt(i3, dummy.matrix);
    dim3GreenSocketInst.setMatrixAt(i3, dummy.matrix);
  });

  arms4.forEach((sa, i4) => {
    dummy.position.set(sa.headX, sa.mastYOffset, sa.headZ);
    dummy.rotation.set(0, sa.headRotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sigBox4Inst.setMatrixAt(i4, dummy.matrix);
    sigTrim4Inst.setMatrixAt(i4, dummy.matrix);
    sigFace4Inst.setMatrixAt(i4, dummy.matrix);
    dim4RedSocketInst.setMatrixAt(i4, dummy.matrix);
    dim4YellowSocketInst.setMatrixAt(i4, dummy.matrix);
    dim4ArrowSocketInst.setMatrixAt(i4, dummy.matrix);
    dim4GreenSocketInst.setMatrixAt(i4, dummy.matrix);
  });

  roadSignInst.frustumCulled = false;
  roadSignInst.instanceMatrix.needsUpdate = true;
  roadSignTileAttr.needsUpdate = true;
  roadSignInst.computeBoundingSphere();
  scene.add(roadSignInst);

  const knockedArm3 = new Uint8Array(arms3.length);
  const knockedArm4 = new Uint8Array(arms4.length);
  const knockedPed = new Uint8Array(pedPlacements.length);
  const lampState3: number[] = new Array(arms3.length).fill(-1);
  const lampState4: number[] = new Array(arms4.length).fill(-1);
  const lampStatePed: number[] = new Array(pedPlacements.length).fill(-1);
  const writeLamp = (inst: THREE.InstancedMesh, matrixIdx: number, sa: SignalArmPlacement, on: boolean) => {
    dummy.position.set(sa.headX, sa.mastYOffset, sa.headZ);
    dummy.rotation.set(0, sa.headRotY, 0);
    dummy.scale.setScalar(on ? 1 : 0);
    dummy.updateMatrix();
    inst.setMatrixAt(matrixIdx, dummy.matrix);
  };
  const writePedLamp = (inst: THREE.InstancedMesh, matrixIdx: number, p: CrosswalkPedestrianPlacement, on: boolean) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.setScalar(on ? 1 : 0);
    dummy.updateMatrix();
    inst.setMatrixAt(matrixIdx, dummy.matrix);
  };

  const applyLamps = (t: number): { changed3: boolean; changed4: boolean; changedPed: boolean } => {
    let changed3 = false;
    for (let i3 = 0; i3 < arms3.length; i3++) {
      const sa = arms3[i3];
      if (knockedArm3[i3]) {
        if (lampState3[i3] !== -2) {
          lampState3[i3] = -2;
          writeLamp(lit3RedInst, i3, sa, false);
          writeLamp(lit3RedGlowInst, i3, sa, false);
          writeLamp(lit3YellowInst, i3, sa, false);
          writeLamp(lit3YellowGlowInst, i3, sa, false);
          writeLamp(lit3GreenInst, i3, sa, false);
          writeLamp(lit3GreenGlowInst, i3, sa, false);
          writeLamp(countdown3Inst, i3, sa, false);
          countdown3TileAttr.setX(i3, 0);
          changed3 = true;
        }
        continue;
      }
      const st = evaluateTrafficSignal(sa.interIdx, sa.axis, sa.mode, t);
      const modeBits =
        (st.greenOn ? 1 : 0) |
        (st.yellowOn ? 2 : 0) |
        (st.redOn ? 4 : 0);
      const packed = (modeBits << 6) | st.tileIdx;
      if (packed === lampState3[i3]) continue;
      lampState3[i3] = packed;

      writeLamp(lit3RedInst, i3, sa, st.redOn);
      writeLamp(lit3RedGlowInst, i3, sa, st.redOn);
      writeLamp(lit3YellowInst, i3, sa, st.yellowOn);
      writeLamp(lit3YellowGlowInst, i3, sa, st.yellowOn);
      writeLamp(lit3GreenInst, i3, sa, st.greenOn);
      writeLamp(lit3GreenGlowInst, i3, sa, st.greenOn);
      writeLamp(countdown3Inst, i3, sa, st.tileIdx > 0);
      countdown3TileAttr.setX(i3, st.tileIdx);
      changed3 = true;
    }

    let changed4 = false;
    for (let i4 = 0; i4 < arms4.length; i4++) {
      const sa = arms4[i4];
      if (knockedArm4[i4]) {
        if (lampState4[i4] !== -2) {
          lampState4[i4] = -2;
          writeLamp(lit4RedInst, i4, sa, false);
          writeLamp(lit4RedGlowInst, i4, sa, false);
          writeLamp(lit4YellowInst, i4, sa, false);
          writeLamp(lit4YellowGlowInst, i4, sa, false);
          writeLamp(lit4ArrowInst, i4, sa, false);
          writeLamp(lit4ArrowGlowInst, i4, sa, false);
          writeLamp(lit4GreenInst, i4, sa, false);
          writeLamp(lit4GreenGlowInst, i4, sa, false);
          writeLamp(countdown4Inst, i4, sa, false);
          countdown4TileAttr.setX(i4, 0);
          changed4 = true;
        }
        continue;
      }
      const st = evaluateTrafficSignal(sa.interIdx, sa.axis, sa.mode, t);
      const modeBits =
        (st.greenOn ? 1 : 0) |
        (st.yellowOn ? 2 : 0) |
        (st.redOn ? 4 : 0) |
        (st.leftArrowOn ? 8 : 0);
      const packed = (modeBits << 6) | st.tileIdx;
      if (packed === lampState4[i4]) continue;
      lampState4[i4] = packed;

      writeLamp(lit4RedInst, i4, sa, st.redOn);
      writeLamp(lit4RedGlowInst, i4, sa, st.redOn);
      writeLamp(lit4YellowInst, i4, sa, st.yellowOn);
      writeLamp(lit4YellowGlowInst, i4, sa, st.yellowOn);
      writeLamp(lit4ArrowInst, i4, sa, st.leftArrowOn);
      writeLamp(lit4ArrowGlowInst, i4, sa, st.leftArrowOn);
      writeLamp(lit4GreenInst, i4, sa, st.greenOn);
      writeLamp(lit4GreenGlowInst, i4, sa, st.greenOn);
      writeLamp(countdown4Inst, i4, sa, st.tileIdx > 0);
      countdown4TileAttr.setX(i4, st.tileIdx);
      changed4 = true;
    }

    let changedPed = false;
    for (let ip = 0; ip < pedPlacements.length; ip++) {
      const p = pedPlacements[ip];
      if (knockedPed[ip]) {
        if (lampStatePed[ip] !== -2) {
          lampStatePed[ip] = -2;
          writePedLamp(litPedRedInst, ip, p, false);
          writePedLamp(litPedRedGlowInst, ip, p, false);
          writePedLamp(litPedGreenInst, ip, p, false);
          writePedLamp(litPedGreenGlowInst, ip, p, false);
          changedPed = true;
        }
        continue;
      }
      const st = evaluateTrafficSignal(p.interIdx, p.axis, p.mode, t);
      const ped = evaluatePedestrianSignal(st, t);
      const pedBits = (ped.redOn ? 1 : 0) | (ped.greenOn ? 2 : 0);
      if (pedBits === lampStatePed[ip]) continue;
      lampStatePed[ip] = pedBits;

      writePedLamp(litPedRedInst, ip, p, ped.redOn);
      writePedLamp(litPedRedGlowInst, ip, p, ped.redOn);
      writePedLamp(litPedGreenInst, ip, p, ped.greenOn);
      writePedLamp(litPedGreenGlowInst, ip, p, ped.greenOn);
      changedPed = true;
    }
    return { changed3, changed4, changedPed };
  };
  applyLamps(0);

  let lastSignalTime = 0;
  const updateSignals = (time: number) => {
    lastSignalTime = time;
    const { changed3, changed4, changedPed } = applyLamps(time);
    if (changed3) {
      lit3RedInst.instanceMatrix.needsUpdate = true;
      lit3RedGlowInst.instanceMatrix.needsUpdate = true;
      lit3YellowInst.instanceMatrix.needsUpdate = true;
      lit3YellowGlowInst.instanceMatrix.needsUpdate = true;
      lit3GreenInst.instanceMatrix.needsUpdate = true;
      lit3GreenGlowInst.instanceMatrix.needsUpdate = true;
      countdown3Inst.instanceMatrix.needsUpdate = true;
      countdown3TileAttr.needsUpdate = true;
    }
    if (changed4) {
      lit4RedInst.instanceMatrix.needsUpdate = true;
      lit4RedGlowInst.instanceMatrix.needsUpdate = true;
      lit4YellowInst.instanceMatrix.needsUpdate = true;
      lit4YellowGlowInst.instanceMatrix.needsUpdate = true;
      lit4ArrowInst.instanceMatrix.needsUpdate = true;
      lit4ArrowGlowInst.instanceMatrix.needsUpdate = true;
      lit4GreenInst.instanceMatrix.needsUpdate = true;
      lit4GreenGlowInst.instanceMatrix.needsUpdate = true;
      countdown4Inst.instanceMatrix.needsUpdate = true;
      countdown4TileAttr.needsUpdate = true;
    }
    if (changedPed) {
      litPedRedInst.instanceMatrix.needsUpdate = true;
      litPedRedGlowInst.instanceMatrix.needsUpdate = true;
      litPedGreenInst.instanceMatrix.needsUpdate = true;
      litPedGreenGlowInst.instanceMatrix.needsUpdate = true;
    }
  };

  knockActions.extinguishSigMast = (mastIdx: number) => {
    for (const i3 of arm3IndicesByMast[mastIdx] ?? []) knockedArm3[i3] = 1;
    for (const i4 of arm4IndicesByMast[mastIdx] ?? []) knockedArm4[i4] = 1;
    for (const ip of pedIndicesByMast[mastIdx] ?? []) knockedPed[ip] = 1;
    updateSignals(lastSignalTime);
  };
  knockActions.restoreSigMast = (mastIdx: number) => {
    for (const i3 of arm3IndicesByMast[mastIdx] ?? []) {
      knockedArm3[i3] = 0;
      lampState3[i3] = -1;
    }
    for (const i4 of arm4IndicesByMast[mastIdx] ?? []) {
      knockedArm4[i4] = 0;
      lampState4[i4] = -1;
    }
    for (const ip of pedIndicesByMast[mastIdx] ?? []) {
      knockedPed[ip] = 0;
      lampStatePed[ip] = -1;
    }
  };
  knockActions.extinguishPedPost = (pedPostIdx: number) => {
    for (const ip of pedIndicesByPost[pedPostIdx] ?? []) knockedPed[ip] = 1;
    updateSignals(lastSignalTime);
  };
  knockActions.restorePedPost = (pedPostIdx: number) => {
    for (const ip of pedIndicesByPost[pedPostIdx] ?? []) {
      knockedPed[ip] = 0;
      lampStatePed[ip] = -1;
    }
  };
  knockActions.flushSignals = updateSignals;

  const dynamicSignalInsts = [
    lit3RedInst,
    lit3YellowInst,
    lit3GreenInst,
    lit3RedGlowInst,
    lit3YellowGlowInst,
    lit3GreenGlowInst,
    countdown3Inst,
    lit4RedInst,
    lit4YellowInst,
    lit4ArrowInst,
    lit4GreenInst,
    lit4RedGlowInst,
    lit4YellowGlowInst,
    lit4ArrowGlowInst,
    lit4GreenGlowInst,
    countdown4Inst,
    litPedRedInst,
    litPedRedGlowInst,
    litPedGreenInst,
    litPedGreenGlowInst,
  ];
  dynamicSignalInsts.forEach((inst) => {
    inst.frustumCulled = false;
  });

  const staticSignalInsts = [
    sigMastInst,
    sigCollarInst,
    sigArmInst,
    pedBoxInst,
    pedFaceInst,
    pedRedSocketInst,
    pedGreenSocketInst,
    sigBox3Inst,
    sigTrim3Inst,
    sigFace3Inst,
    dim3RedSocketInst,
    dim3YellowSocketInst,
    dim3GreenSocketInst,
    sigBox4Inst,
    sigTrim4Inst,
    sigFace4Inst,
    dim4RedSocketInst,
    dim4YellowSocketInst,
    dim4ArrowSocketInst,
    dim4GreenSocketInst,
  ];
  if (pedPostCoords.length > 0) {
    staticSignalInsts.push(pedPostInst, pedCollarInst);
  }
  staticSignalInsts.forEach((inst) => {
    inst.frustumCulled = false;
  });
  [...staticSignalInsts, ...dynamicSignalInsts].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  });

  // Register every traffic signal mast (+ attached arms, heads, road signs, crosswalk ped heads) as knockable
  const readInstMat = (inst: THREE.InstancedMesh, idx: number): THREE.Matrix4 => {
    const m = new THREE.Matrix4();
    inst.getMatrixAt(idx, m);
    return m;
  };
  const armIndicesByMast: number[][] = Array.from({ length: mastCoords.length }, () => []);
  signalArms.forEach((sa, idx) => {
    const mastKey = `${Math.round(sa.x * 10)},${Math.round(sa.z * 10)},${Math.round(sa.mastYOffset * 10)}`;
    const mIdx = mastIndexByKey.get(mastKey) ?? 0;
    armIndicesByMast[mIdx]?.push(idx);
  });
  const signRefsByMast: typeof armRoadSignRefs[] = Array.from({ length: mastCoords.length }, () => []);
  armRoadSignRefs.forEach((sr) => {
    signRefsByMast[sr.mastIdx]?.push(sr);
  });

  mastCoords.forEach((mc, mIdx) => {
    const mastParts: InstMatrixPart[] = [
      { inst: sigMastInst, idx: mIdx, upright: readInstMat(sigMastInst, mIdx) },
      { inst: sigCollarInst, idx: mIdx, upright: readInstMat(sigCollarInst, mIdx) },
    ];
    const armParts: InstMatrixPart[] = [];
    const dirtySet = new Set<THREE.InstancedMesh>([sigMastInst, sigCollarInst, roadSignInst]);

    for (const armIdx of armIndicesByMast[mIdx] ?? []) {
      armParts.push({ inst: sigArmInst, idx: armIdx, upright: readInstMat(sigArmInst, armIdx) });
      dirtySet.add(sigArmInst);
    }
    for (const i3 of arm3IndicesByMast[mIdx] ?? []) {
      for (const inst of [sigBox3Inst, sigTrim3Inst, sigFace3Inst, dim3RedSocketInst, dim3YellowSocketInst, dim3GreenSocketInst]) {
        armParts.push({ inst, idx: i3, upright: readInstMat(inst, i3) });
        dirtySet.add(inst);
      }
    }
    for (const i4 of arm4IndicesByMast[mIdx] ?? []) {
      for (const inst of [
        sigBox4Inst,
        sigTrim4Inst,
        sigFace4Inst,
        dim4RedSocketInst,
        dim4YellowSocketInst,
        dim4ArrowSocketInst,
        dim4GreenSocketInst,
      ]) {
        armParts.push({ inst, idx: i4, upright: readInstMat(inst, i4) });
        dirtySet.add(inst);
      }
    }
    for (const sr of signRefsByMast[mIdx] ?? []) {
      armParts.push({ inst: roadSignInst, idx: sr.instIdx, upright: sr.upright });
    }
    for (const ip of pedIndicesByMast[mIdx] ?? []) {
      for (const inst of [pedBoxInst, pedFaceInst, pedRedSocketInst, pedGreenSocketInst]) {
        mastParts.push({ inst, idx: ip, upright: readInstMat(inst, ip) });
        dirtySet.add(inst);
      }
    }

    knockTargets.push({
      x: mc.x,
      y: mc.y,
      z: mc.z,
      hitRadius: 0.44,
      state: 'upright',
      elapsedFall: 0,
      timer: 0,
      axisX: 1,
      axisZ: 0,
      parts: [...mastParts, ...armParts],
      mastParts,
      armParts,
      armJointX: mc.x,
      armJointY: mc.y + 6.15,
      armJointZ: mc.z,
      debrisHeadX: mc.headX,
      debrisHeadY: mc.y,
      debrisHeadZ: mc.headZ,
      sigMastIdx: mIdx,
      dirtyInsts: Array.from(dirtySet),
    });
  });

  // Register dedicated crosswalk pedestrian signal posts as knockable
  pedPostCoords.forEach((pt, ppIdx) => {
    const parts: InstMatrixPart[] = [
      { inst: pedPostInst, idx: ppIdx, upright: readInstMat(pedPostInst, ppIdx) },
      { inst: pedCollarInst, idx: ppIdx, upright: readInstMat(pedCollarInst, ppIdx) },
    ];
    const dirtySet = new Set<THREE.InstancedMesh>([pedPostInst, pedCollarInst]);
    for (const ip of pedIndicesByPost[ppIdx] ?? []) {
      for (const inst of [pedBoxInst, pedFaceInst, pedRedSocketInst, pedGreenSocketInst]) {
        parts.push({ inst, idx: ip, upright: readInstMat(inst, ip) });
        dirtySet.add(inst);
      }
    }
    knockTargets.push({
      x: pt.x,
      y: 0,
      z: pt.z,
      hitRadius: 0.38,
      state: 'upright',
      elapsedFall: 0,
      timer: 0,
      axisX: 1,
      axisZ: 0,
      parts,
      pedPostIdx: ppIdx,
      dirtyInsts: Array.from(dirtySet),
    });
  });

  // Roadside Steel Signal Controller Cabinets
  const cabinetGeo = track(new THREE.BoxGeometry(0.75, 1.35, 0.55));
  cabinetGeo.translate(0, 0.675, 0);
  const cabinetMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.45, roughness: 0.48 }));
  const cabinetInst = new THREE.InstancedMesh(cabinetGeo, cabinetMat, validIntersections.length);
  validIntersections.forEach((inter, idx) => {
    dummy.position.set(inter.x + inter.w / 2 + 2.4, 0, inter.z - inter.d / 2 - 2.4);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cabinetInst.setMatrixAt(idx, dummy.matrix);
  });
  cabinetInst.instanceMatrix.needsUpdate = true;
  cabinetInst.computeBoundingSphere();
  scene.add(cabinetInst);

  // Tall Cantilever Signal-Style Roadside Name Signs (高於貨車淨空 > 5.8m)
  const tallSignPlaques: Array<{ x: number; z: number; rotY: number; name: string; sub: string }> = [
    { x: -24, z: 26, rotY: 0, name: '中山路魚市段', sub: 'ZHONGSHAN RD. · FISH MARKET' },
    { x: 540, z: 30, rotY: 0, name: '中山路 / 縣道172線', sub: 'COUNTY 172 · DOWNTOWN' },
    { x: -620, z: 334, rotY: 0, name: '布袋商港大道', sub: 'COMMERCIAL PORT BLVD.' },
    { x: 1072, z: 220, rotY: Math.PI / 2, name: '台17線濱海公路', sub: 'PROV. HWY 17 · 4-LANE' },
    { x: 1260, z: -4006, rotY: 0, name: '過溝交流道聯絡道', sub: 'GUOGOU INTERCHANGE' },
    { x: -1460, z: 4394, rotY: 0, name: '好美里交流道聯外道', sub: 'HAOMEILI · 3D VILLAGE' },
    { x: -1450, z: 10210, rotY: 0, name: '南鯤鯓廟前大道', sub: 'BEIMEN · NANKUNSHEN' },
    { x: -1620, z: 13030, rotY: 0, name: '井仔腳瓦盤鹽田大道', sub: 'JINGZIJIAO SALT AVE.' },
    { x: -60, z: 65, rotY: Math.PI / 2, name: '延平路魚市口', sub: 'YANPING RD. · PIER' },
    { x: 350, z: 80, rotY: Math.PI / 2, name: '新興路', sub: 'XINXING RD. · BUDAI' },
    { x: 570, z: -200, rotY: Math.PI / 2, name: '太平北路', sub: 'TAIPING N. RD.' },
    { x: -200, z: -180, rotY: 0, name: '龍宮北岸街', sub: 'LONGGONG N. ST.' },
    { x: -1420, z: 326, rotY: 0, name: '布袋商港北段', sub: 'PORT N. ACCESS' },
    { x: -1580, z: 4394, rotY: 0, name: '好美里海岸道', sub: 'HAOMEILI COASTAL RD.' },
    { x: 340, z: 2480, rotY: 0, name: '新塭大街', sub: 'XINWEN MAIN ST.' },
    { x: -1470, z: 11200, rotY: Math.PI / 2, name: '北門濱海路', sub: 'BEIMEN COASTAL RD.' },
    { x: -1580, z: 12140, rotY: 0, name: '北門水晶教堂路', sub: 'CRYSTAL CHURCH RD.' },
    { x: 1120, z: -4240, rotY: Math.PI / 2, name: '過溝北街', sub: 'GUOGOU N. ST.' },
  ];
  tallSignPlaques.forEach((sp) => {
    const tex = track(createSignalRoadSignTexture(sp.name, sp.sub, maxAnisotropy));
    const sMat = track(
      new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.28 })
    );
    signEmissiveMats.push(sMat);
    const gantry = new THREE.Group();
    gantry.position.set(sp.x, 0, sp.z);
    gantry.rotation.y = sp.rotY;

    // 7.6m mast + 5.8m cantilever arm placing signboard bottom at ~6.05m (well above trucks!)
    const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.22, 7.6, 8)), signalPoleMat);
    mast.position.set(0, 3.8, 0);
    const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.14, 5.8, 8)), signalPoleMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(-2.75, 7.35, 0);
    const hangerL = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.6, 0.1)), signalPoleMat);
    hangerL.position.set(-4.3, 7.0, 0);
    const hangerR = hangerL.clone();
    hangerR.position.set(-2.2, 7.0, 0);
    const board = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 1.24, 0.16)), sMat);
    board.position.set(-3.25, 6.65, 0);

    gantry.add(mast, arm, hangerL, hangerR, board);
    scene.add(gantry);

    knockTargets.push({
      x: sp.x,
      y: 0,
      z: sp.z,
      hitRadius: 0.45,
      state: 'upright',
      elapsedFall: 0,
      timer: 0,
      axisX: 1,
      axisZ: 0,
      parts: [],
      groupObj: gantry,
      groupUprightX: sp.x,
      groupUprightY: 0,
      groupUprightZ: sp.z,
      groupUprightRotY: sp.rotY,
      dirtyInsts: [],
    });
  });

  const highwaySigns: Array<{ x: number; z: number; rotY: number; top: string; sub: string }> = [
    { x: 1056, z: -240, rotY: 0, top: '↑ 洲南鹽場 · 過溝 | 東石 ↗', sub: '台17線 4線分隔道 NORTHBOUND' },
    { x: 1056, z: 420, rotY: Math.PI, top: '↑ 好美里 · 台南北門 | 布袋市區 ↓', sub: '台17線 南下 SOUTHBOUND' },
    { x: 1380, z: 16, rotY: Math.PI / 2, top: '↑ 台61線 雙向匝道 | 義竹 · 新營 →', sub: '縣道172線 4-LANE EASTBOUND' },
    { x: 1056, z: 7340, rotY: Math.PI, top: '五王跨海大橋 → 臺南市北門區 · 南鯤鯓', sub: '台17線 跨溪進入台南北門' },
    { x: HWY61_X, z: 9700, rotY: Math.PI, top: '台61線 南下 臺南市北門雙向交流道 →', sub: 'Tainan Beimen · Crystal Church · Salt Field' },
  ];
  highwaySigns.forEach((hs) => {
    const tex = track(createSignboardTexture(hs.top, hs.sub, '#065f46', '#ffffff', '#fde047', maxAnisotropy));
    const sMat = track(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.35 }));
    signEmissiveMats.push(sMat);
    const gantry = new THREE.Group();
    gantry.position.set(hs.x, 0, hs.z);
    gantry.rotation.y = hs.rotY;
    const pL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.22, 6.8, 8)), signalPoleMat);
    pL.position.set(-10.5, 3.4, 0);
    const pR = pL.clone();
    pR.position.set(10.5, 3.4, 0);
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(21.6, 0.35, 0.35)), signalPoleMat);
    beam.position.set(0, 6.6, 0);
    const board = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 2.3, 0.35)), sMat);
    board.position.set(0, 6.6, 0.25);
    gantry.add(pL, pR, beam, board);
    scene.add(gantry);

    const cosR = Math.cos(hs.rotY);
    const sinR = Math.sin(hs.rotY);
    for (const side of [-10.5, 10.5]) {
      knockTargets.push({
        x: hs.x + cosR * side,
        y: 0,
        z: hs.z - sinR * side,
        hitRadius: 0.5,
        state: 'upright',
        elapsedFall: 0,
        timer: 0,
        axisX: 1,
        axisZ: 0,
        parts: [],
        groupObj: gantry,
        groupUprightX: hs.x,
        groupUprightY: 0,
        groupUprightZ: hs.z,
        groupUprightRotY: hs.rotY,
        dirtyInsts: [],
      });
    }
  });

  // --- 4. 布新跨港大橋, LONGGONG BRIDGES & 五王跨海大橋 ---
  const bridgeDeckTex = track(createBridgeDeckTexture(maxAnisotropy));
  const bridgeDeckMat = track(
    new THREE.MeshPhysicalMaterial({
      map: bridgeDeckTex,
      normalMap: asphaltNormalTex,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.85,
      metalness: 0.05,
      clearcoat: 0,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.25,
    })
  );
  const bridgeArchMat = track(
    new THREE.MeshStandardMaterial({
      map: steelRedTex,
      roughness: 0.38,
      metalness: 0.48,
      envMapIntensity: 0.6,
    })
  );

  // Buxin Bridge at x = -210, z: -82..-18 + Causeway z: -18..226 (with continuous concrete barriers 水泥柵欄)
  for (let i = 0; i < 20; i++) {
    const t0 = i / 20;
    const t1 = (i + 1) / 20;
    const z0 = -82 + t0 * 64;
    const z1 = -82 + t1 * 64;
    const y0 = Math.sin(t0 * Math.PI) * 5.6;
    const y1 = Math.sin(t1 * Math.PI) * 5.6;
    const segLen = Math.hypot(z1 - z0, y1 - y0);
    const angle = Math.atan2(y1 - y0, z1 - z0);
    const midY = (y0 + y1) / 2;
    const midZ = (z0 + z1) / 2;

    pushStaticBox(bridgeDeckMat, 14.0, 0.55, segLen + 0.16, -210, midY - 0.27, midZ, -angle, 0, 0, true, false);
    [-6.78, 6.78].forEach((bx) => {
      pushStaticBox(quayMat, 0.44, 1.05, segLen + 0.18, -210 + bx, midY + 0.52, midZ, -angle);
    });
  }
  [-6.88, 6.88].forEach((bx) => {
    colliders.push({ minX: -210 + bx - 0.25, maxX: -210 + bx + 0.25, minZ: -82, maxZ: 226, minY: 0, maxY: 7.2 });
    pushStaticBox(quayMat, 0.44, 0.96, 244, -210 + bx, 0.92, 104);
  });
  pushStaticBox(bridgeDeckMat, 14.2, 2.2, 244, -210, -0.65, 104, 0, 0, 0, true, false);

  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.5, -28),
    new THREE.Vector3(0, 13.5, -14),
    new THREE.Vector3(0, 17.5, 0),
    new THREE.Vector3(0, 13.5, 14),
    new THREE.Vector3(0, 1.5, 28),
  ]);
  const archGeo = track(new THREE.TubeGeometry(archCurve, 28, 0.56, 10, false));
  const archL = new THREE.Mesh(archGeo, bridgeArchMat);
  archL.position.set(-217.0, 0, -50);
  archL.castShadow = true;
  const archR = archL.clone();
  archR.position.x = -203.0;
  scene.add(archL, archR);

  // Canal bridges across Longgong Creek (with continuous concrete barriers 水泥柵欄)
  [-68, 160, 340, 560, 820, 1056, 2180, 3780].forEach((bx) => {
    const bw = bx === 1056 ? 23.0 : 12.8;
    for (let i = 0; i < 14; i++) {
      const t0 = i / 14;
      const t1 = (i + 1) / 14;
      const z0 = -82 + t0 * 64;
      const z1 = -82 + t1 * 64;
      const y0 = Math.sin(t0 * Math.PI) * 2.6;
      const y1 = Math.sin(t1 * Math.PI) * 2.6;
      const segLen = Math.hypot(z1 - z0, y1 - y0);
      const angle = Math.atan2(y1 - y0, z1 - z0);
      const midY = (y0 + y1) / 2;
      const midZ = (z0 + z1) / 2;

      pushStaticBox(bridgeDeckMat, bw, 0.45, segLen + 0.16, bx, midY - 0.22, midZ, -angle, 0, 0, true, false);
      [-(bw / 2 - 0.22), bw / 2 - 0.22].forEach((edgeX) => {
        pushStaticBox(quayMat, 0.42, 0.96, segLen + 0.18, bx + edgeX, midY + 0.48, midZ, -angle);
      });
    }
    [-(bw / 2 - 0.22), bw / 2 - 0.22].forEach((edgeX) => {
      colliders.push({ minX: bx + edgeX - 0.24, maxX: bx + edgeX + 0.24, minZ: -82, maxZ: -18, minY: 0, maxY: 4.2 });
    });
  });

  // 台17線五王跨海大橋 (Budai -> Tainan Beimen, x = 1056, z: 7390..8310) with concrete barriers 水泥柵欄
  for (let i = 0; i < 28; i++) {
    const t0 = i / 28;
    const t1 = (i + 1) / 28;
    const z0 = 7390 + t0 * 920;
    const z1 = 7390 + t1 * 920;
    const y0 = Math.sin(t0 * Math.PI) * 7.2;
    const y1 = Math.sin(t1 * Math.PI) * 7.2;
    const segLen = Math.hypot(z1 - z0, y1 - y0);
    const angle = Math.atan2(y1 - y0, z1 - z0);
    const midY = (y0 + y1) / 2;
    const midZ = (z0 + z1) / 2;

    pushStaticBox(bridgeDeckMat, 23.0, 0.78, segLen + 0.3, 1056, midY - 0.34, midZ, -angle, 0, 0, true, false);
    [-11.25, 11.25].forEach((edgeX) => {
      pushStaticBox(quayMat, 0.5, 1.1, segLen + 0.32, 1056 + edgeX, midY + 0.55, midZ, -angle);
    });
  }
  [-11.25, 11.25].forEach((edgeX) => {
    colliders.push({ minX: 1056 + edgeX - 0.28, maxX: 1056 + edgeX + 0.28, minZ: 7390, maxZ: 8310, minY: 0, maxY: 8.8 });
  });
  for (let pz = 7460; pz <= 8240; pz += 78) {
    pushStaticBox(quayMat, 8.5, 7.6, 2.6, 1056, 1.8, pz);
  }

  // --- 5. REAL-SCALE 17.6KM 台61線西濱快速公路 + SINGLE-LANE BOTH-SIDE N/S RAMPS ---
  const hwyLen = 17620; // z: -4420..13200
  const hwyMidZ = (-4420 + 13200) / 2; // 4390
  const hwy61DeckMat = track(
    new THREE.MeshStandardMaterial({ map: seawallTex, roughness: 0.88, envMapIntensity: 0.22 })
  );
  const hwyTex = track(createHighwayAsphaltTexture(maxAnisotropy));
  hwyTex.repeat.set(1, 960);
  const hwyRoadMat = track(
    new THREE.MeshPhysicalMaterial({
      map: hwyTex,
      normalMap: asphaltNormalTex,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughness: 0.86,
      metalness: 0.0,
      clearcoat: 0,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.24,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const hwy61Deck = new THREE.Mesh(track(new THREE.BoxGeometry(30, 1.35, hwyLen)), hwy61DeckMat);
  hwy61Deck.position.set(HWY61_X, 10.82, hwyMidZ);
  hwy61Deck.receiveShadow = true;
  scene.add(hwy61Deck);

  const hwy61Spine = new THREE.Mesh(track(new THREE.BoxGeometry(16, 1.25, hwyLen)), hwy61DeckMat);
  hwy61Spine.position.set(HWY61_X, 9.6, hwyMidZ);
  scene.add(hwy61Spine);

  const hwy61Surface = new THREE.Mesh(track(new THREE.PlaneGeometry(28, hwyLen - 4)), hwyRoadMat);
  hwy61Surface.rotation.x = -Math.PI / 2;
  hwy61Surface.position.set(HWY61_X, 11.53, hwyMidZ);
  hwy61Surface.receiveShadow = true;
  scene.add(hwy61Surface);

  const railMat = track(
    new THREE.MeshStandardMaterial({
      map: steelSilverTex,
      normalMap: concreteNormalTex,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughness: 0.65,
      metalness: 0.25,
    })
  );
  const medianBarrier = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 0.92, hwyLen)), railMat);
  medianBarrier.position.set(HWY61_X, 11.98, hwyMidZ);
  scene.add(medianBarrier);
  colliders.push({
    minX: HWY61_X - 0.45,
    maxX: HWY61_X + 0.45,
    minZ: -4420,
    maxZ: 13200,
    minY: 11.4,
    maxY: 13.0,
  });

  // Guardrails on BOTH West & East parapets with clean openings at every single-lane ramp merge zone!
  const buildSplitGuardrail = (side: 'west' | 'east', railX: number) => {
    const mergeZones = HWY61_RAMPS.filter((r) => r.side === side)
      .map((r) => [Math.min(r.zDeck, r.zMergeEnd) - 2, Math.max(r.zDeck, r.zMergeEnd) + 2] as [number, number])
      .sort((a, b) => a[0] - b[0]);

    const segments: Array<[number, number]> = [];
    let curZ = -4420;
    for (const [mLo, mHi] of [...mergeZones, [13200, 13200]]) {
      const segLen = mLo - curZ;
      if (segLen > 4) {
        pushStaticBox(railMat, 0.65, 1.12, segLen, railX, 12.06, (curZ + mLo) / 2);
        colliders.push({
          minX: railX - 0.4,
          maxX: railX + 0.4,
          minZ: curZ,
          maxZ: mLo,
          minY: 11.4,
          maxY: 13.5,
        });
        segments.push([curZ, mLo]);
      }
      curZ = Math.max(curZ, mHi);
    }
    return segments;
  };
  const westRailSegments = buildSplitGuardrail('west', HWY61_X - 14.5);
  const eastRailSegments = buildSplitGuardrail('east', HWY61_X + 14.5);

  // Instanced Reflectors & Median Streetlights
  const hwyReflAmberPositions: Array<[number, number]> = [];
  const hwyReflWhitePositions: Array<[number, number]> = [];
  for (let rz = -4380; rz <= 13160; rz += 52) {
    hwyReflAmberPositions.push([HWY61_X, rz]);
    if (westRailSegments.some(([lo, hi]) => rz > lo + 4 && rz < hi - 4)) {
      hwyReflWhitePositions.push([HWY61_X - 14.2, rz]);
    }
    if (eastRailSegments.some(([lo, hi]) => rz > lo + 4 && rz < hi - 4)) {
      hwyReflWhitePositions.push([HWY61_X + 14.2, rz]);
    }
  }
  const reflGeo = track(new THREE.BoxGeometry(0.16, 0.34, 0.08));
  const reflAmberMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.25 })
  );
  const reflWhiteMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe2e8f0, emissiveIntensity: 0.9 })
  );
  signEmissiveMats.push(reflAmberMat, reflWhiteMat);
  const reflAmberInst = new THREE.InstancedMesh(reflGeo, reflAmberMat, hwyReflAmberPositions.length);
  hwyReflAmberPositions.forEach(([rx, rz], i) => {
    dummy.position.set(rx, 12.6, rz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    reflAmberInst.setMatrixAt(i, dummy.matrix);
  });
  const reflWhiteInst = new THREE.InstancedMesh(reflGeo, reflWhiteMat, hwyReflWhitePositions.length);
  hwyReflWhitePositions.forEach(([rx, rz], i) => {
    dummy.position.set(rx, 12.75, rz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    reflWhiteInst.setMatrixAt(i, dummy.matrix);
  });
  [reflAmberInst, reflWhiteInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  });

  // Instanced Highway Dual-Arm Streetlights (5x car height = 7.50m, white-gray pole, white-red base reflector)
  const hwyLampZ: number[] = [];
  for (let lz = -4360; lz <= 13140; lz += 88) {
    hwyLampZ.push(lz);
  }
  const hwyPoleGeo = track(new THREE.CylinderGeometry(0.11, 0.18, STREETLAMP_HEIGHT_M, 8));
  hwyPoleGeo.translate(0, STREETLAMP_HEIGHT_M * 0.5, 0);
  const hwyCollarGeo = track(new THREE.CylinderGeometry(0.155, 0.186, 1.55, 10));
  hwyCollarGeo.translate(0, 0.775, 0);
  const hwyArmGeo = track(new THREE.BoxGeometry(6.4, 0.16, 0.18));
  hwyArmGeo.translate(0, STREETLAMP_HEIGHT_M, 0);
  const hwyBulbGeo = track(new THREE.BoxGeometry(1.15, 0.18, 0.38));
  hwyBulbGeo.translate(0, STREETLAMP_HEIGHT_M - 0.13, 0);
  const hwyLampGlow = track(
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfde68a, emissiveIntensity: 0.48 })
  );
  streetLampGlowMats.push(hwyLampGlow);
  const hwyPoleInst = new THREE.InstancedMesh(hwyPoleGeo, signalPoleMat, hwyLampZ.length);
  const hwyCollarInst = new THREE.InstancedMesh(hwyCollarGeo, lampBaseReflectMat, hwyLampZ.length);
  const hwyArmInst = new THREE.InstancedMesh(hwyArmGeo, signalPoleMat, hwyLampZ.length);
  const hwyBulbInst = new THREE.InstancedMesh(hwyBulbGeo, hwyLampGlow, hwyLampZ.length * 2);
  const hwyBaseIdx = knockTargets.length;
  hwyLampZ.forEach((lz, i) => {
    dummy.position.set(HWY61_X, HWY61_DECK_Y, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    const poleUp = dummy.matrix.clone();
    hwyPoleInst.setMatrixAt(i, poleUp);
    hwyCollarInst.setMatrixAt(i, poleUp);
    hwyArmInst.setMatrixAt(i, poleUp);

    dummy.position.set(HWY61_X - 3.0, HWY61_DECK_Y, lz);
    dummy.updateMatrix();
    const bulbLUp = dummy.matrix.clone();
    hwyBulbInst.setMatrixAt(i * 2, bulbLUp);

    dummy.position.set(HWY61_X + 3.0, HWY61_DECK_Y, lz);
    dummy.updateMatrix();
    const bulbRUp = dummy.matrix.clone();
    hwyBulbInst.setMatrixAt(i * 2 + 1, bulbRUp);

    knockTargets.push({
      x: HWY61_X,
      y: HWY61_DECK_Y,
      z: lz,
      hitRadius: 0.42,
      state: 'upright',
      elapsedFall: 0,
      timer: 0,
      axisX: 1,
      axisZ: 0,
      parts: [
        { inst: hwyPoleInst, idx: i, upright: poleUp },
        { inst: hwyCollarInst, idx: i, upright: poleUp },
        { inst: hwyArmInst, idx: i, upright: poleUp },
      ],
      lightOffParts: [
        { inst: hwyBulbInst, idx: i * 2, upright: bulbLUp },
        { inst: hwyBulbInst, idx: i * 2 + 1, upright: bulbRUp },
      ],
      dirtyInsts: [hwyPoleInst, hwyCollarInst, hwyArmInst, hwyBulbInst],
    });
  });
  [hwyPoleInst, hwyCollarInst, hwyArmInst, hwyBulbInst].forEach((inst) => {
    inst.frustumCulled = false;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  });

  // Instanced Viaduct Piers every 72m (skipping E-W cross-roads!)
  const pierZCoords: number[] = [];
  for (let pz = -4360; pz <= 13140; pz += 72) {
    if (ROAD_STREETS_Z.some((rz) => Math.abs(pz - rz) < 16)) continue;
    pierZCoords.push(pz);
    colliders.push({
      minX: HWY61_X - 2.6,
      maxX: HWY61_X + 2.6,
      minZ: pz - 1.9,
      maxZ: pz + 1.9,
      minY: 0,
      maxY: 10.5,
    });
  }
  const pierColGeo = track(new THREE.CylinderGeometry(1.75, 2.05, 8.8, 10));
  const pierCapGeo = track(new THREE.BoxGeometry(24.5, 1.5, 3.6));
  const pierColInst = new THREE.InstancedMesh(pierColGeo, quayMat, pierZCoords.length);
  const pierCapInst = new THREE.InstancedMesh(pierCapGeo, quayMat, pierZCoords.length);
  pierZCoords.forEach((pz, i) => {
    dummy.position.set(HWY61_X, 4.4, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pierColInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(HWY61_X, 9.1, pz);
    dummy.updateMatrix();
    pierCapInst.setMatrixAt(i, dummy.matrix);
  });
  [pierColInst, pierCapInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  });

  // Expressway Overhead Steel Truss Gantries
  const deckGantries: Array<{ z: number; rotY: number; top: string; sub: string }> = [
    { z: -3800, rotY: 0, top: '台61線 266K · 過溝雙向交流道', sub: 'GUOGOU N/S RAMPS · 90 KM/H' },
    { z: -960, rotY: 0, top: '台61線 270K · 布袋一 · 洲南鹽場出口', sub: 'BUDAI SALT FIELD · BOTH SIDES' },
    { z: -220, rotY: Math.PI, top: '台61線 271K · 布袋二 / 市區 172', sub: 'BUDAI DOWNTOWN · N/S RAMPS' },
    { z: 4160, rotY: Math.PI, top: '台61線 275K · 好美里生態出口', sub: 'HAOMEILI WETLAND · N/S RAMPS' },
    { z: 9680, rotY: Math.PI, top: '台61線 281K · 臺南市北門交流道', sub: 'TAINAN BEIMEN · NANKUNSHEN' },
  ];
  deckGantries.forEach((dg) => {
    const tex = track(createSignboardTexture(dg.top, dg.sub, '#065f46', '#ffffff', '#fde047', maxAnisotropy));
    const sMat = track(
      new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.42 })
    );
    signEmissiveMats.push(sMat);
    const g = new THREE.Group();
    g.position.set(HWY61_X, 11.53, dg.z);
    g.rotation.y = dg.rotY;
    const postL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.24, 7.2, 8)), signalPoleMat);
    postL.position.set(-14.2, 3.6, 0);
    const postR = postL.clone();
    postR.position.set(14.2, 3.6, 0);
    const spanBeam = new THREE.Mesh(track(new THREE.BoxGeometry(29.2, 0.45, 0.45)), signalPoleMat);
    spanBeam.position.set(0, 7.0, 0);
    const board = new THREE.Mesh(track(new THREE.BoxGeometry(12.2, 2.5, 0.36)), sMat);
    board.position.set(0, 6.9, 0.28);
    g.add(postL, postR, spanBeam, board);
    scene.add(g);
  });

  // 20 Narrow Single-Lane ("一條線") Ramps across 5 Diamond Interchanges (West & East x North & South!) with BOTH-SIDE guardrails (護欄)
  HWY61_RAMPS.forEach((r) => {
    const dz = r.zDeck - r.zGround;
    const rampLen = Math.abs(dz);
    const rampAngle = Math.atan2(HWY61_DECK_Y, rampLen) * (dz < 0 ? 1 : -1);
    const rampHyp = Math.hypot(rampLen, HWY61_DECK_Y);
    const rampMidZ = (r.zGround + r.zDeck) / 2;

    pushStaticBox(hwy61DeckMat, HWY61_RAMP_WIDTH + 0.6, 0.72, rampHyp, r.x, HWY61_DECK_Y * 0.5 - 0.34, rampMidZ, rampAngle, 0, 0, true, false);
    collectTransformedRoadPlane(
      rampPlaneGeos,
      HWY61_RAMP_WIDTH,
      rampHyp,
      7,
      r.x,
      HWY61_DECK_Y * 0.5 + 0.05,
      rampMidZ,
      -Math.PI / 2 + rampAngle,
      0
    );

    // Guardrails on BOTH left & right edges of the inclined ramp + ramp edge colliders
    [-1, 1].forEach((sideSign) => {
      const gx = r.x + sideSign * (HWY61_RAMP_WIDTH / 2 + 0.16);
      pushStaticBox(railMat, 0.32, 0.88, rampHyp, gx, HWY61_DECK_Y * 0.5 + 0.44, rampMidZ, rampAngle);
    });

    // Elevated Single-Lane Merge Deck flush alongside Hwy 61 mainline edge + outer guardrail
    const mergeLen = Math.abs(r.zMergeEnd - r.zDeck);
    const mergeMidZ = (r.zDeck + r.zMergeEnd) / 2;
    pushStaticBox(hwy61DeckMat, HWY61_RAMP_WIDTH + 0.6, 1.35, mergeLen, r.x, 10.82, mergeMidZ, 0, 0, 0, true, false);

    const outerSign = r.side === 'west' ? -1 : 1;
    pushStaticBox(railMat, 0.4, 1.05, mergeLen, r.x + outerSign * (HWY61_RAMP_WIDTH / 2 + 0.18), 12.02, mergeMidZ);

    collectTransformedRoadPlane(rampPlaneGeos, HWY61_RAMP_WIDTH, mergeLen, 5, r.x, 11.54, mergeMidZ, -Math.PI / 2, 0);

    // Ground mouth connector strip tying directly onto the E-W crossroad
    collectTransformedRoadPlane(
      rampPlaneGeos,
      HWY61_RAMP_WIDTH,
      16,
      1,
      r.x,
      0.064,
      r.zGround + (r.direction === 'north' ? 6 : -6),
      -Math.PI / 2,
      0
    );
  });
  flushMergedPlanes(rampPlaneGeos, rampLaneMat);

  // One concise ramp sign per side at each interchange
  HWY61_INTERCHANGES.forEach((ic) => {
    [-25, 25].forEach((sideDx) => {
      const sideLabel = sideDx < 0 ? '南下/北上 單線雙向匝道' : '北上/南下 單線雙向匝道';
      const tex = track(
        createSignboardTexture(`台61線 ${ic.name}`, sideLabel, '#065f46', '#ffffff', '#fde047', maxAnisotropy)
      );
      const sMat = track(
        new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.35 })
      );
      signEmissiveMats.push(sMat);
      const sign = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 1.9, 0.32)), sMat);
      sign.position.set(HWY61_X + sideDx, 4.4, ic.zCross);
      sign.rotation.y = sideDx < 0 ? Math.PI / 2 : -Math.PI / 2;
      scene.add(sign);
    });
  });

  // --- 6. ENTERABLE LANDMARK BUILDINGS & ROAD-EDGE SHOPS/HOUSES ---
  const bCtx: BuildingBuildContext = {
    scene,
    colliders,
    interiorZones,
    interiorActions,
    interiorCullGroups,
    townHouseBatcher,
    actionRingBatch,
    signEmissiveMats,
    streetLampGlowMats,
    facadeMaterials,
    maxAnisotropy,
    isSoftwareGl,
    track,
  };

  const addEnterable = (opts: Parameters<typeof buildEnterableBuilding>[1], mapColor: string) => {
    buildingFootprints.push({ x: opts.x, z: opts.z, w: opts.w, d: opts.d, color: mapColor });
    return buildEnterableBuilding(bCtx, opts);
  };

  // A. 高跟鞋教堂 (-790, -165) & 海景展覽館 (-690, -135)
  const heelGroup = new THREE.Group();
  heelGroup.position.set(-790, 0, -165);
  const plazaMat = track(
    new THREE.MeshStandardMaterial({
      map: plazaTex,
      normalMap: paverNormalTex,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.8,
      envMapIntensity: 0.25,
    })
  );
  const plaza = new THREE.Mesh(track(new THREE.CylinderGeometry(28, 29, 0.34, 36)), plazaMat);
  plaza.position.y = 0.17;
  plaza.receiveShadow = true;
  heelGroup.add(plaza);

  const heelShape = new THREE.Shape();
  heelShape.moveTo(-8.5, 0);
  heelShape.lineTo(6.5, 0);
  heelShape.quadraticCurveTo(9.8, 0.6, 10.4, 2.5);
  heelShape.quadraticCurveTo(6.2, 4.4, 2.8, 6.8);
  heelShape.quadraticCurveTo(0.2, 12.2, -2.1, 18.8);
  heelShape.lineTo(-6.6, 18.8);
  heelShape.quadraticCurveTo(-5.5, 11.4, -6.4, 4.8);
  heelShape.lineTo(-8.2, 0.2);
  heelShape.closePath();

  const heelGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.14,
      roughness: 0.12,
      metalness: 0.15,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: isSoftwareGl ? 0.68 : 0.76,
      transmission: isSoftwareGl ? 0 : 0.35,
      ior: 1.5,
      envMapIntensity: 0.95,
    })
  );

  const heelBodyGeo = track(
    new THREE.ExtrudeGeometry(heelShape, {
      depth: 8.2,
      bevelEnabled: true,
      bevelThickness: 0.28,
      bevelSize: 0.28,
      bevelSegments: 2,
    })
  );
  heelBodyGeo.translate(0, 0.34, -4.1);
  const heelBody = new THREE.Mesh(heelBodyGeo, heelGlassMat);
  heelBody.castShadow = true;
  heelGroup.add(heelBody);

  const ribLine = new THREE.LineSegments(
    track(new THREE.EdgesGeometry(heelBodyGeo)),
    track(new THREE.LineBasicMaterial({ color: 0xbae6fd }))
  );
  heelGroup.add(ribLine);
  scene.add(heelGroup);
  colliders.push({ minX: -800, maxX: -779, minZ: -171, maxZ: -159, maxY: 19 });
  buildingFootprints.push({ x: -790, z: -165, w: 22, d: 14, color: '#38bdf8' });

  addEnterable(
    {
      id: 'heel_pavilion',
      name: '高跟鞋園區海景展覽館',
      x: -720,
      z: -135,
      w: 16,
      d: 14,
      wallH: 4.8,
      doorSide: 'south',
      doorWidth: 4.2,
      wallColor: 0xe0f2fe,
      floorType: 'tile',
      roofStyle: 'arch',
      roofColor: 0x0284c7,
      sign: ['高跟鞋園區遊客館', 'HIGH-HEEL PAVILION', '#0c4a6e'],
    },
    '#0ea5e9'
  );
  populateCottageInterior(bCtx, -720, -135, false);

  const parkArchMat = track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.2 }));
  const parkArchWhite = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
  const parkArch = new THREE.Group();
  parkArch.position.set(-745, 0, -165);
  const paL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.36, 5.2, 10)), parkArchWhite);
  paL.position.set(0, 2.6, -4.6);
  const paR = paL.clone();
  paR.position.set(0, 2.6, 4.6);
  const paTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 0.7, 10.6)), parkArchMat);
  paTop.position.set(0, 5.3, 0);
  parkArch.add(paL, paR, paTop);
  scene.add(parkArch);

  const benchWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x8c5a32, roughness: 0.8 }));
  [-230, -195, -160].forEach((bz) => {
    const bench = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 0.55, 2.6)), benchWoodMat);
    bench.position.set(-925, 0.28, bz);
    scene.add(bench);
  });

  // B. 布袋觀光魚市 (-68, -7)
  addEnterable(
    {
      id: 'fish_market',
      name: '布袋觀光魚市',
      x: -68,
      z: -7,
      w: 28,
      d: 24,
      wallH: 6.0,
      doorSide: 'south',
      backDoorSide: 'west',
      doorWidth: 5.4,
      doorHeight: 4.2,
      wallColor: 0xdbe2ea,
      floorType: 'tile',
      roofStyle: 'arch',
      roofColor: 0x0f766e,
      sign: ['布袋觀光魚市', 'BUDAI FISH MARKET · OPEN', '#0f172a'],
    },
    '#06b6d4'
  );
  populateFishMarketInterior(bCtx, -68, -7);
  addInteriorAction(
    bCtx,
    'fish_market_salt_sell',
    -68,
    -14,
    '按 E 將海鹽批發給魚市海產行 (每 5 包賣 $200)',
    'salt_sell',
    0x10b981
  );

  const umbrellaColors = [0xdc2626, 0x0284c7, 0xf59e0b];
  [-78, -60].forEach((ux, idx) => {
    const umbPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 6)), signalPoleMat);
    umbPole.position.set(ux, 1.4, 8.2);
    const umbTop = new THREE.Mesh(
      track(new THREE.ConeGeometry(2.1, 0.75, 8)),
      track(new THREE.MeshStandardMaterial({ color: umbrellaColors[idx % umbrellaColors.length], roughness: 0.65 }))
    );
    umbTop.position.set(ux, 2.9, 8.2);
    scene.add(umbPole, umbTop);
  });

  // C. 布袋商港旅客中心 (-1490, 420) + 貨櫃場 + 油槽 + 起重機 + 客輪 + 燈塔
  addEnterable(
    {
      id: 'ferry_terminal',
      name: '布袋商港旅客中心',
      x: -1490,
      z: 420,
      w: 28,
      d: 18,
      wallH: 5.8,
      doorSide: 'north',
      doorWidth: 4.8,
      doorHeight: 3.8,
      wallColor: 0xdbeafe,
      floorType: 'tile',
      roofStyle: 'arch',
      roofColor: 0x1d4ed8,
      upperFloors: 1,
      facadeColorHex: '#dbeafe',
      sign: ['布袋商港旅客中心', 'PENGHU FERRY TERMINAL', '#1e3a8a'],
    },
    '#0ea5e9'
  );
  const termCounter = new THREE.Mesh(
    track(new THREE.BoxGeometry(10, 1.15, 1.8)),
    track(new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.6 }))
  );
  termCounter.position.set(-1490, 0.575, 415);
  scene.add(termCounter);
  colliders.push({ minX: -1495, maxX: -1485, minZ: 414.1, maxZ: 415.9, maxY: 1.5 });

  const tankMat = track(
    new THREE.MeshStandardMaterial({ map: steelWhiteTex, roughness: 0.42, metalness: 0.3, envMapIntensity: 0.5 })
  );
  const tankGeo = track(new THREE.CylinderGeometry(11, 11, 13, 18));
  const tankCoords: Array<[number, number]> = [[-1220, 420], [-1252, 420], [-1284, 420]];
  const tankInst = new THREE.InstancedMesh(tankGeo, tankMat, tankCoords.length);
  tankInst.castShadow = !isMobileProfile;
  tankCoords.forEach(([tx, tz], ti) => {
    dummy.position.set(tx, 6.5, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    tankInst.setMatrixAt(ti, dummy.matrix);
    colliders.push({ minX: tx - 11, maxX: tx + 11, minZ: tz - 11, maxZ: tz + 11, maxY: 13.5 });
    buildingFootprints.push({ x: tx, z: tz, w: 22, d: 22, color: '#cbd5e1' });
  });
  tankInst.instanceMatrix.needsUpdate = true;
  tankInst.computeBoundingSphere();
  scene.add(tankInst);

  const containerColors = [0xdc2626, 0x0284c7, 0x0f766e, 0xd97706, 0x334155];
  const containerMats = containerColors.map((col) =>
    track(
      new THREE.MeshStandardMaterial({
        map: track(createCorrugatedMetalTexture(col, maxAnisotropy, 4, 2)),
        normalMap: corrugatedNormalTex,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.62,
        metalness: 0.32,
      })
    )
  );
  const containerCoords: Array<[number, number, number]> = [
    [-1360, 415, 0], [-1360, 423, 0], [-1360, 431, 0], [-1360, 423, 2.8],
    [-1385, 415, 0], [-1385, 423, 0], [-1385, 431, 0], [-1385, 415, 2.8],
    [-1620, 415, 0], [-1620, 424, 0], [-1644, 415, 0], [-1644, 424, 0],
    [-1685, 415, 0], [-1685, 424, 0], [-1685, 415, 2.8],
  ];
  containerCoords.forEach(([cx, cz, cy], idx) => {
    pushStaticBox(containerMats[idx % containerMats.length], 14, 2.8, 3.8, cx, cy + 1.4, cz, 0, 0, 0, false, !isMobileProfile);
    if (cy === 0) {
      colliders.push({ minX: cx - 7, maxX: cx + 7, minZ: cz - 1.9, maxZ: cz + 1.9, maxY: 6.0 });
      buildingFootprints.push({ x: cx, z: cz, w: 14, d: 3.8, color: '#475569' });
    }
  });

  const craneMat = track(
    new THREE.MeshStandardMaterial({ map: steelOrangeTex, roughness: 0.48, metalness: 0.46 })
  );
  [-1720, -1800].forEach((cx) => {
    pushStaticBox(craneMat, 1.5, 20, 1.5, cx, 10, 265);
    pushStaticBox(craneMat, 1.5, 20, 1.5, cx, 10, 277);
    pushStaticBox(craneMat, 30, 1.5, 14, cx - 8, 19.5, 271);
  });

  const portShedWallMat = track(
    new THREE.MeshStandardMaterial({
      map: track(createTaiwanWallTileTexture(0xdbe2ea, maxAnisotropy, 4, 2)),
      normalMap: tileWallNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.8,
    })
  );
  const portShedRoofMat = track(
    new THREE.MeshStandardMaterial({
      map: track(createCorrugatedMetalTexture(0x0369a1, maxAnisotropy, 8, 4)),
      normalMap: corrugatedNormalTex,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.44,
      metalness: 0.46,
    })
  );
  [[-1565, 420, 36, 18], [-1635, 420, 32, 18]].forEach(([wx, wz, ww, wd]) => {
    pushStaticBox(portShedWallMat, ww, 7.2, wd, wx, 3.6, wz, 0, 0, 0, false, !isMobileProfile);
    pushStaticBox(portShedRoofMat, ww + 1.2, 0.7, wd + 1.2, wx, 7.5, wz);
    colliders.push({ minX: wx - ww / 2, maxX: wx + ww / 2, minZ: wz - wd / 2, maxZ: wz + wd / 2, maxY: 8.0 });
    buildingFootprints.push({ x: wx, z: wz, w: ww, d: wd, color: '#38bdf8' });
  });

  // Yacht Marina Floating Piers
  const dockWoodMat = track(
    new THREE.MeshStandardMaterial({
      map: track(createBoardwalkWoodTexture(maxAnisotropy, 1, 8)),
      normalMap: woodNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.82,
    })
  );
  [-335, -360, -385].forEach((mx) => {
    pushStaticBox(dockWoodMat, 3.2, 0.38, 17, mx, -0.45, -71.5);
  });

  // Moored Harbor Boats & Penghu Ferries
  const boatCoords: Array<[number, number, number]> = [
    [-158, 10, 0.06], [-158, 42, -0.04], [-158, 74, 0.05], [-158, 106, -0.03],
    [-260, -50, Math.PI * 0.48], [-140, -50, Math.PI * 0.5], [-10, -50, -Math.PI * 0.5],
    [-460, -50, Math.PI * 0.52], [-720, -48, Math.PI * 0.45],
  ];
  boatCoords.forEach(([bx, bz, rotY], idx) => {
    const boat = createFishingBoatMesh();
    boat.position.set(bx, -0.9, bz);
    boat.rotation.y = rotY;
    scene.add(boat);
    boats.push({ mesh: boat, baseY: -0.95, phase: idx * 1.3 });
  });

  const ferry1 = createFerryShipMesh();
  ferry1.position.set(-1920, -1.0, 290);
  ferry1.rotation.y = Math.PI / 2;
  const ferry2 = createFerryShipMesh();
  ferry2.position.set(-1920, -1.0, 445);
  ferry2.rotation.y = Math.PI / 2;
  scene.add(ferry1, ferry2);
  boats.push({ mesh: ferry1, baseY: -1.05, phase: 0.5 }, { mesh: ferry2, baseY: -1.05, phase: 2.1 });

  const bollardMat = track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55, metalness: 0.35 }));
  const bollardGeo = track(new THREE.CylinderGeometry(0.18, 0.24, 0.65, 8));
  const bollardZList: number[] = [];
  for (let bz = -16; bz <= 190; bz += 20) bollardZList.push(bz);
  const bollardInst = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardZList.length);
  bollardZList.forEach((bz, bi) => {
    dummy.position.set(-141.0, 0.6, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bollardInst.setMatrixAt(bi, dummy.matrix);
  });
  bollardInst.instanceMatrix.needsUpdate = true;
  bollardInst.computeBoundingSphere();
  scene.add(bollardInst);
  const buoyRedMat = track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.4 }));
  const buoyGreenMat = track(new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4 }));
  signEmissiveMats.push(buoyRedMat, buoyGreenMat);
  [[-2180, 290, true], [-2180, 440, false], [-1940, 290, true], [-1940, 440, false], [-580, -60, true], [-580, -40, false]].forEach(
    ([bx, bz, isRed], idx) => {
      const buoy = new THREE.Group();
      const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.85, 1.0, 1.4, 10)), isRed ? buoyRedMat : buoyGreenMat);
      const top = new THREE.Mesh(track(new THREE.ConeGeometry(0.5, 1.1, 8)), isRed ? buoyRedMat : buoyGreenMat);
      top.position.y = 1.25;
      buoy.add(base, top);
      buoy.position.set(Number(bx), -1.05, Number(bz));
      scene.add(buoy);
      boats.push({ mesh: buoy, baseY: -1.05, phase: idx * 0.9 });
    }
  );

  // Outer Breakwater Red/White Lighthouse
  const lhGroup = new THREE.Group();
  lhGroup.position.set(-2420, 0.9, 495);
  const lhBase = new THREE.Mesh(
    track(new THREE.CylinderGeometry(2.8, 3.5, 16, 16)),
    track(
      new THREE.MeshStandardMaterial({
        map: steelWhiteTex,
        normalMap: concreteNormalTex,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: 0.72,
      })
    )
  );
  lhBase.position.y = 8;
  const lhBand = new THREE.Mesh(
    track(new THREE.CylinderGeometry(3.0, 3.2, 4.0, 16)),
    track(new THREE.MeshStandardMaterial({ map: steelRedTex, roughness: 0.55, metalness: 0.2 }))
  );
  lhBand.position.y = 9.5;
  const lhBeacon = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.7, 1.7, 2.2, 12)),
    track(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 2.2 }))
  );
  lhBeacon.position.y = 16.8;
  lhGroup.add(lhBase, lhBand, lhBeacon);
  scene.add(lhGroup);

  const addTempleForecourt = (tx: number, tz: number) => {
    const redPillarMat = track(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.55 }));
    const goldTileMat = track(
      new THREE.MeshStandardMaterial({ map: track(createTempleRoofTexture(0xd97706, maxAnisotropy)), roughness: 0.5 })
    );
    const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 }));

    const gate = new THREE.Group();
    gate.position.set(tx, 0, tz + 14.5);
    [-4.8, 4.8].forEach((gx) => {
      const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.34, 5.4, 10)), redPillarMat);
      col.position.set(gx, 2.7, 0);
      const lionPlinth = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 1.1, 0.95)), stoneMat);
      lionPlinth.position.set(gx * 0.76, 0.55, 1.2);
      const lionHead = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.45, 0)), stoneMat);
      lionHead.position.set(gx * 0.76, 1.4, 1.2);
      gate.add(col, lionPlinth, lionHead);
    });
    const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(11.6, 0.8, 0.7)), redPillarMat);
    lintel.position.set(0, 5.3, 0);
    const gateRoof = new THREE.Mesh(track(new THREE.BoxGeometry(12.6, 0.65, 1.6)), goldTileMat);
    gateRoof.position.set(0, 6.0, 0);
    gate.add(lintel, gateRoof);
    scene.add(gate);

    const furnaceBase = new THREE.Mesh(track(new THREE.CylinderGeometry(1.15, 1.35, 2.6, 8)), redPillarMat);
    furnaceBase.position.set(tx + 11.2, 1.3, tz + 7.5);
    const furnaceCap = new THREE.Mesh(track(new THREE.ConeGeometry(1.45, 1.2, 8)), goldTileMat);
    furnaceCap.position.set(tx + 11.2, 3.2, tz + 7.5);
    scene.add(furnaceBase, furnaceCap);
    colliders.push({ minX: tx + 9.9, maxX: tx + 12.5, minZ: tz + 6.2, maxZ: tz + 8.8, maxY: 3.8 });
  };

  // D. 布袋嘉應廟 (525, -195) + 過溝建德宮 (1260, -4055)
  addEnterable(
    {
      id: 'jiaying_temple',
      name: '布袋嘉應廟',
      x: 525,
      z: -195,
      w: 18,
      d: 16,
      wallH: 5.8,
      doorSide: 'east',
      doorWidth: 4.4,
      doorHeight: 3.8,
      wallColor: 0x991b1b,
      floorType: 'terrazzo',
      roofStyle: 'temple',
      roofColor: 0xc2781a,
      hasArcade: true,
      sign: ['布袋嘉應廟', 'JIAYING MAZU TEMPLE', '#7f1d1d'],
    },
    '#f97316'
  );
  populateTempleInterior(bCtx, 525, -195);
  addTempleForecourt(525, -195);

  addEnterable(
    {
      id: 'guogou_temple',
      name: '過溝建德宮',
      x: 1260,
      z: -4055,
      w: 18,
      d: 16,
      wallH: 5.6,
      doorSide: 'south',
      doorWidth: 4.4,
      doorHeight: 3.8,
      wallColor: 0x991b1b,
      floorType: 'terrazzo',
      roofStyle: 'temple',
      roofColor: 0xd97706,
      hasArcade: true,
      sign: ['過溝建德宮', 'GUOGOU JIANDE TEMPLE', '#7f1d1d'],
    },
    '#fb923c'
  );
  populateTempleInterior(bCtx, 1260, -4055);
  addTempleForecourt(1260, -4055);

  // E. 布袋鎮公所 · 派出所 (525, -14)
  addEnterable(
    {
      id: 'budai_police',
      name: '布袋鎮公所 · 派出所',
      x: 525,
      z: -14,
      w: 22,
      d: 18,
      wallH: 5.2,
      doorSide: 'south',
      doorWidth: 4.0,
      doorHeight: 3.6,
      wallColor: 0xd1d5db,
      floorType: 'tile',
      roofStyle: 'flat_shophouse',
      roofColor: 0x1e40af,
      upperFloors: 1,
      facadeColorHex: '#cbd5e1',
      hasArcade: true,
      sign: ['布袋鎮公所 · 派出所', 'BUDAI POLICE STATION', '#1e3a8a'],
    },
    '#3b82f6'
  );
  populatePoliceInterior(bCtx, 525, -14);

  // F. ALL 11 REAL-SCALE BUDAI TOWNSHIP SCHOOLS
  const trackTex = track(createTrackTexture(maxAnisotropy));
  const trackFieldMat = track(
    new THREE.MeshStandardMaterial({
      map: trackTex,
      roughness: 0.88,
      envMapIntensity: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const courtTex = track(createBasketballCourtTexture(maxAnisotropy));
  const courtMat = track(
    new THREE.MeshStandardMaterial({
      map: courtTex,
      roughness: 0.82,
      envMapIntensity: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const campusPadMat = track(
    new THREE.MeshStandardMaterial({
      map: plazaTex,
      normalMap: paverNormalTex,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.84,
    })
  );
  const blackboardGeo = track(new THREE.BoxGeometry(5.6, 1.65, 0.18));
  const blackboardMat = track(new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.78 }));
  const schoolDeskGeo = track(new THREE.BoxGeometry(1.4, 0.74, 0.88));
  const schoolDeskMat = track(
    new THREE.MeshStandardMaterial({ map: track(createBoardwalkWoodTexture(maxAnisotropy, 1, 1)), roughness: 0.72 })
  );
  const hoopPoleGeo = track(new THREE.CylinderGeometry(0.11, 0.14, 3.6, 8));
  const hoopBoardGeo = track(new THREE.BoxGeometry(0.14, 1.15, 1.75));
  const hoopRimGeo = track(new THREE.TorusGeometry(0.32, 0.045, 6, 14));
  hoopRimGeo.rotateX(Math.PI / 2);
  const hoopBoardMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
  const hoopRimMat = track(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.4 }));
  const flagPoleGeo = track(new THREE.CylinderGeometry(0.08, 0.13, 8.6, 8));
  const flagClothMat = track(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.7 }));
  const flagCantonMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 }));
  const flagRedGeo = track(new THREE.BoxGeometry(1.65, 1.05, 0.05));
  const flagBlueGeo = track(new THREE.BoxGeometry(0.75, 0.52, 0.06));

  const fencePostMatrices: THREE.Matrix4[] = [];
  const fenceRailMatrices: THREE.Matrix4[] = [];
  const bbMatrices: THREE.Matrix4[] = [];
  const deskMatrices: THREE.Matrix4[] = [];
  const hoopMatrices: Array<{ pole: THREE.Matrix4; board: THREE.Matrix4; rim: THREE.Matrix4 }> = [];
  const flagMatrices: Array<{ pole: THREE.Matrix4; red: THREE.Matrix4; blue: THREE.Matrix4 }> = [];
  const fDummy = new THREE.Object3D();

  BUDAI_SCHOOL_CAMPUSES.forEach((sc, scIdx) => {
    const pad = new THREE.Mesh(track(new THREE.PlaneGeometry(sc.w, sc.d)), campusPadMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(sc.x, 0.014, sc.z);
    pad.receiveShadow = true;
    scene.add(pad);

    const hallW = Math.min(34, sc.w - 14);
    const hallD = 11;
    const hallZ = sc.z - sc.d / 2 + hallD / 2 + 3.2;
    addEnterable(
      {
        id: sc.id,
        name: `${sc.name}教學大樓`,
        x: sc.x,
        z: hallZ,
        w: hallW,
        d: hallD,
        wallH: 4.8,
        doorSide: 'south',
        doorWidth: 4.2,
        wallColor: sc.wallColor,
        floorType: 'terrazzo',
        roofStyle: sc.kind === 'junior_high' ? 'flat_shophouse' : 'gable',
        roofColor: sc.roofColor,
        upperFloors: sc.kind === 'junior_high' ? 2 : 1,
        facadeColorHex: `#${sc.wallColor.toString(16).padStart(6, '0')}`,
        hasArcade: true,
        sign: [sc.shortName, sc.subtitle, '#1e293b'],
      },
      sc.accentColor
    );

    fDummy.rotation.set(0, 0, 0);
    fDummy.scale.set(1, 1, 1);
    fDummy.position.set(sc.x, 2.2, hallZ - hallD / 2 + 0.6);
    fDummy.updateMatrix();
    bbMatrices.push(fDummy.matrix.clone());

    [-6, 0, 6].forEach((dx) => {
      [-1.5, 1.5].forEach((dz) => {
        fDummy.position.set(sc.x + dx, 0.37, hallZ + dz);
        fDummy.updateMatrix();
        deskMatrices.push(fDummy.matrix.clone());
        colliders.push({
          minX: sc.x + dx - 0.72,
          maxX: sc.x + dx + 0.72,
          minZ: hallZ + dz - 0.45,
          maxZ: hallZ + dz + 0.45,
          maxY: 1.0,
        });
      });
    });

    const fieldW = sc.w - 8;
    const fieldD = sc.d - hallD - 9;
    const fieldZ = sc.z + hallD / 2 + 2.2;
    const fieldMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(fieldW, fieldD)),
      sc.hasTrack ? trackFieldMat : courtMat
    );
    fieldMesh.rotation.x = -Math.PI / 2;
    fieldMesh.position.set(sc.x, 0.028, fieldZ);
    fieldMesh.receiveShadow = true;
    scene.add(fieldMesh);

    if (!sc.hasTrack) {
      [-fieldW * 0.41, fieldW * 0.41].forEach((hx, sideIdx) => {
        const dirSign = sideIdx === 0 ? 1 : -1;
        fDummy.position.set(sc.x + hx, 1.8, fieldZ);
        fDummy.updateMatrix();
        const poleM = fDummy.matrix.clone();
        fDummy.position.set(sc.x + hx + dirSign * 0.55, 3.35, fieldZ);
        fDummy.updateMatrix();
        const boardM = fDummy.matrix.clone();
        fDummy.position.set(sc.x + hx + dirSign * 0.95, 3.05, fieldZ);
        fDummy.updateMatrix();
        const rimM = fDummy.matrix.clone();
        hoopMatrices.push({ pole: poleM, board: boardM, rim: rimM });
      });
    }

    fDummy.position.set(sc.x - fieldW * 0.42, 4.3, hallZ + hallD / 2 + 1.8);
    fDummy.updateMatrix();
    const fpoleM = fDummy.matrix.clone();
    fDummy.position.set(sc.x - fieldW * 0.42 + 0.9, 8.0, hallZ + hallD / 2 + 1.8);
    fDummy.updateMatrix();
    const fRedM = fDummy.matrix.clone();
    fDummy.position.set(sc.x - fieldW * 0.42 + 0.46, 8.26, hallZ + hallD / 2 + 1.8);
    fDummy.updateMatrix();
    const fBlueM = fDummy.matrix.clone();
    flagMatrices.push({ pole: fpoleM, red: fRedM, blue: fBlueM });

    const gateZ = sc.z + sc.d / 2;
    const gateSignTex = track(
      createSignboardTexture(sc.name, sc.subtitle, '#f8fafc', '#0f172a', sc.accentColor, maxAnisotropy)
    );
    const gateSignMat = track(
      new THREE.MeshStandardMaterial({
        map: gateSignTex,
        emissiveMap: gateSignTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.22,
      })
    );
    signEmissiveMats.push(gateSignMat);
    pushStaticBox(quayMat, 0.75, 3.8, 0.75, sc.x - 4.4, 1.9, gateZ);
    pushStaticBox(quayMat, 0.75, 3.8, 0.75, sc.x + 4.4, 1.9, gateZ);
    const gBanner = new THREE.Mesh(track(new THREE.BoxGeometry(9.6, 1.25, 0.36)), gateSignMat);
    gBanner.position.set(sc.x, 4.2, gateZ);
    scene.add(gBanner);

    const hw = sc.w / 2;
    const hd = sc.d / 2;
    for (let fx = -hw; fx <= hw; fx += 6) {
      fDummy.position.set(sc.x + fx, 0.7, sc.z - hd);
      fDummy.rotation.set(0, 0, 0);
      fDummy.scale.set(1, 1, 1);
      fDummy.updateMatrix();
      fencePostMatrices.push(fDummy.matrix.clone());
      if (fx < hw) {
        fDummy.position.set(sc.x + fx + 3, 0.65, sc.z - hd);
        fDummy.scale.set(6, 1, 1);
        fDummy.updateMatrix();
        fenceRailMatrices.push(fDummy.matrix.clone());
      }
      fDummy.position.set(sc.x + fx, 0.7, sc.z + hd);
      fDummy.scale.set(1, 1, 1);
      fDummy.updateMatrix();
      if (Math.abs(fx) >= 4.2) fencePostMatrices.push(fDummy.matrix.clone());
      if (fx < hw && (fx + 3 < -4.2 || fx + 3 > 4.2)) {
        fDummy.position.set(sc.x + fx + 3, 0.65, sc.z + hd);
        fDummy.scale.set(6, 1, 1);
        fDummy.updateMatrix();
        fenceRailMatrices.push(fDummy.matrix.clone());
      }
    }
    for (let fz = -hd; fz <= hd; fz += 6) {
      [-hw, hw].forEach((ex) => {
        fDummy.position.set(sc.x + ex, 0.7, sc.z + fz);
        fDummy.rotation.set(0, 0, 0);
        fDummy.scale.set(1, 1, 1);
        fDummy.updateMatrix();
        fencePostMatrices.push(fDummy.matrix.clone());
        if (fz < hd) {
          fDummy.position.set(sc.x + ex, 0.65, sc.z + fz + 3);
          fDummy.rotation.set(0, Math.PI / 2, 0);
          fDummy.scale.set(6, 1, 1);
          fDummy.updateMatrix();
          fenceRailMatrices.push(fDummy.matrix.clone());
        }
      });
    }

    const rX = fieldW * 0.36;
    const rZ = fieldD * 0.32;
    const campusRoutes: Array<[number, number, number, number, boolean]> = [
      [sc.x - rX, fieldZ - rZ, sc.x + rX, fieldZ - rZ, true],
      [sc.x + rX, fieldZ - rZ * 0.6, sc.x + rX, fieldZ + rZ * 0.8, true],
      [sc.x - rX, fieldZ + rZ, sc.x + rX, fieldZ + rZ, false],
      [sc.x - rX * 0.7, hallZ + hallD / 2 + 1.4, sc.x + rX * 0.7, hallZ + hallD / 2 + 1.4, false],
      [sc.x - 3.2, fieldZ, sc.x + 3.2, fieldZ + rZ * 0.85, false],
    ];
    campusRoutes.forEach(([sx1, sz1, sx2, sz2, isRun], rIdx) => {
      studentSpawnSpecs.push({
        campusId: sc.id,
        campusName: sc.shortName,
        campusX: sc.x,
        campusZ: sc.z,
        kind: sc.kind,
        x1: sx1,
        z1: sz1,
        x2: sx2,
        z2: sz2,
        isRunning: isRun,
        seed: scIdx * 10 + rIdx,
      });
    });
  });

  if (fencePostMatrices.length > 0) {
    const fPostGeo = track(new THREE.BoxGeometry(0.32, 1.4, 0.32));
    const fPostInst = new THREE.InstancedMesh(fPostGeo, quayMat, fencePostMatrices.length);
    fencePostMatrices.forEach((m, i) => fPostInst.setMatrixAt(i, m));
    fPostInst.instanceMatrix.needsUpdate = true;
    fPostInst.computeBoundingSphere();
    scene.add(fPostInst);
  }
  if (fenceRailMatrices.length > 0) {
    const fRailGeo = track(new THREE.BoxGeometry(1, 0.85, 0.14));
    const fRailMat = track(new THREE.MeshStandardMaterial({ map: steelSilverTex, roughness: 0.45, metalness: 0.45 }));
    const fRailInst = new THREE.InstancedMesh(fRailGeo, fRailMat, fenceRailMatrices.length);
    fenceRailMatrices.forEach((m, i) => fRailInst.setMatrixAt(i, m));
    fRailInst.instanceMatrix.needsUpdate = true;
    fRailInst.computeBoundingSphere();
    scene.add(fRailInst);
  }
  const flushSchoolInst = (geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[]) => {
    if (mats.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  };
  flushSchoolInst(blackboardGeo, blackboardMat, bbMatrices);
  flushSchoolInst(schoolDeskGeo, schoolDeskMat, deskMatrices);
  if (hoopMatrices.length > 0) {
    flushSchoolInst(hoopPoleGeo, signalPoleMat, hoopMatrices.map((h) => h.pole));
    flushSchoolInst(hoopBoardGeo, hoopBoardMat, hoopMatrices.map((h) => h.board));
    flushSchoolInst(hoopRimGeo, hoopRimMat, hoopMatrices.map((h) => h.rim));
  }
  if (flagMatrices.length > 0) {
    flushSchoolInst(flagPoleGeo, signalPoleMat, flagMatrices.map((f) => f.pole));
    flushSchoolInst(flagRedGeo, flagCantonMat, flagMatrices.map((f) => f.red));
    flushSchoolInst(flagBlueGeo, flagClothMat, flagMatrices.map((f) => f.blue));
  }

  // G. 海港塗裝修車廠 (525, 120)
  addEnterable(
    {
      id: 'pay_n_spray',
      name: '布袋塗裝修車廠',
      x: 525,
      z: 120,
      w: 20,
      d: 18,
      wallH: 5.6,
      doorSide: 'east',
      doorWidth: 7.4,
      doorHeight: 4.4,
      wallColor: 0x334155,
      floorType: 'concrete',
      roofStyle: 'hangar',
      roofColor: 0x065f46,
      sign: ['布袋塗裝修車廠', "DRIVE INSIDE · PAY 'N' SPRAY", '#064e3b'],
    },
    '#22c55e'
  );
  populateGarageInterior(bCtx, 525, 120);
  const sprayPad = new THREE.Mesh(
    track(new THREE.RingGeometry(3.5, 4.4, 28)),
    track(new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide }))
  );
  sprayPad.rotation.x = -Math.PI / 2;
  sprayPad.position.set(525, 0.14, 120);
  scene.add(sprayPad);

  // H. 台灣中油布袋加油站 (1018, 54) right along 台17線 4-lane
  const gasGroup = new THREE.Group();
  gasGroup.position.set(1018, 0, 54);
  const gasCanopy = new THREE.Mesh(
    track(new THREE.BoxGeometry(20, 1.2, 16)),
    track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }))
  );
  gasCanopy.position.y = 5.4;
  gasCanopy.castShadow = true;
  const gasStripe = new THREE.Mesh(
    track(new THREE.BoxGeometry(20.2, 0.5, 16.2)),
    track(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 }))
  );
  gasStripe.position.y = 5.2;
  const gasStripeR = new THREE.Mesh(
    track(new THREE.BoxGeometry(20.3, 0.35, 16.3)),
    track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }))
  );
  gasStripeR.position.y = 5.7;
  gasGroup.add(gasCanopy, gasStripe, gasStripeR);

  const pumpMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }));
  [-4.5, 4.5].forEach((px) => {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 5.2, 0.9)), quayMat);
    pillar.position.set(px, 2.6, -4.5);
    const pump = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 1.9, 0.7)), pumpMat);
    pump.position.set(px, 0.95, 0);
    gasGroup.add(pillar, pump);
    colliders.push({ minX: 1018 + px - 0.6, maxX: 1018 + px + 0.6, minZ: 49, maxZ: 54.5, maxY: 5.5 });
  });
  const gasPad = new THREE.Mesh(
    track(new THREE.RingGeometry(3.2, 4.0, 24)),
    track(new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }))
  );
  gasPad.rotation.x = -Math.PI / 2;
  gasPad.position.set(0, 0.08, 4.5);
  gasGroup.add(gasPad);
  const gasSignTex = track(
    createSignboardTexture('台灣中油 布袋站', 'CPC GAS · REFILL NITRO', '#1e3a8a', '#ffffff', '#ef4444', maxAnisotropy)
  );
  const gasSign = new THREE.Mesh(
    track(new THREE.BoxGeometry(10, 2.0, 0.3)),
    track(new THREE.MeshStandardMaterial({ map: gasSignTex, emissiveMap: gasSignTex, emissive: 0xffffff, emissiveIntensity: 0.45 }))
  );
  gasSign.position.set(0, 6.8, 8.2);
  gasGroup.add(gasSign);
  scene.add(gasGroup);
  buildingFootprints.push({ x: 1018, z: 54, w: 20, d: 16, color: '#ef4444' });

  // I. 7-11 布袋港店 (126, 42) & 布袋蚵仔包老店 (126, -10)
  addEnterable(
    {
      id: 'shop_711',
      name: '7-11 布袋港門市',
      x: 126,
      z: 42,
      w: 16,
      d: 14,
      wallH: 4.8,
      doorSide: 'east',
      doorWidth: 3.6,
      wallColor: 0xf8fafc,
      floorType: 'tile',
      roofStyle: 'flat_shophouse',
      roofColor: 0x16a34a,
      hasArcade: true,
      sign: ['7-ELEVEN 布袋港店', 'OPEN 24 HOURS · COFFEE', '#14532d'],
    },
    '#10b981'
  );
  populateStore711Interior(bCtx, 126, 42);

  addEnterable(
    {
      id: 'oyster_shop',
      name: '布袋蚵仔包老店',
      x: 126,
      z: -10,
      w: 16,
      d: 12,
      wallH: 4.8,
      doorSide: 'south',
      doorWidth: 3.6,
      wallColor: 0xfef3c7,
      floorType: 'terrazzo',
      roofStyle: 'flat_shophouse',
      roofColor: 0xea580c,
      upperFloors: 1,
      facadeColorHex: '#fde68a',
      hasArcade: true,
      sign: ['布袋蚵仔包老店', 'TRADITIONAL OYSTER SNACKS', '#9a3412'],
    },
    '#f59e0b'
  );
  populateCottageInterior(bCtx, 126, -10, false);
  addInteriorAction(bCtx, 'oyster_snack_heal', 126, -7.5, '按 E 品嚐熱騰騰蚵仔包 ($60 回復滿血)', 'oyster_heal', 0xf97316);

  // J. Featured Road-Edge Shophouses, Enterable Restaurants (進店吃飯補血) & Village Hubs
  const shophouseConfigs = [
    { id: 'seafood_grill', name: '布袋海產熱炒餐廳', x: -34, z: 36, w: 18, d: 15, doorSide: 'west' as const, facade: '#e2e8f0', roof: 0xdc2626, sign: ['布袋海產熱炒', 'FRESH SEAFOOD GRILL', '#991b1b'] as [string, string, string] },
    { id: 'harbor_dining', name: '海港活海鮮酒樓', x: -34, z: 122, w: 18, d: 15, doorSide: 'south' as const, facade: '#cbd5e1', roof: 0x0284c7, sign: ['海港活海鮮酒樓', 'HARBOR DINING HALL', '#075985'] as [string, string, string] },
    { id: 'highheel_bistro', name: '布袋港海景餐酒館', x: -698, z: -210, w: 16, d: 14, doorSide: 'north' as const, facade: '#fef3c7', roof: 0x0f766e, sign: ['高跟鞋海景餐酒館', 'COASTAL BISTRO', '#115e59'] as [string, string, string] },
    { id: 'guogou_restaurant', name: '過溝古早味餐館', x: 1120, z: -4042, w: 16, d: 14, doorSide: 'south' as const, facade: '#fed7aa', roof: 0xb91c1c, sign: ['過溝古早味餐館', 'GUOGOU NOODLE & SEAFOOD', '#7f1d1d'] as [string, string, string] },
    { id: 'daliao_restaurant', name: '大寮農漁家常菜館', x: 2135, z: -36, w: 16, d: 14, doorSide: 'south' as const, facade: '#dcfce7', roof: 0x15803d, sign: ['大寮農漁家常菜', 'DALIAO KITCHEN', '#14532d'] as [string, string, string] },
    { id: 'beimen_restaurant', name: '北門鹽鄉虱目魚餐廳', x: -1445, z: 10185, w: 16, d: 14, doorSide: 'north' as const, facade: '#e0f2fe', roof: 0x0369a1, sign: ['北門虱目魚海鮮館', 'BEIMEN MILKFISH', '#0c4a6e'] as [string, string, string] },
    { id: 'farmers_assoc', name: '嘉義區漁會布袋分部', x: 306, z: 42, w: 18, d: 15, doorSide: 'east' as const, facade: '#d1fae5', roof: 0x059669, sign: ['嘉義區漁會布袋辦事處', 'BUDAI FISHERMEN ASSOC.', '#064e3b'] as [string, string, string] },
    { id: 'fire_station', name: '嘉義縣消防局布袋分隊', x: 525, z: 245, w: 20, d: 16, doorSide: 'east' as const, facade: '#fee2e2', roof: 0xdc2626, sign: ['布袋消防分隊', 'BUDAI FIRE DEPT.', '#991b1b'] as [string, string, string] },
    { id: 'post_office', name: '布袋郵局 · 鎮民廣場', x: 306, z: 245, w: 18, d: 16, doorSide: 'east' as const, facade: '#dcfce7', roof: 0x15803d, sign: ['中華郵政 布袋郵局', 'BUDAI POST OFFICE', '#14532d'] as [string, string, string] },
    { id: 'guogou_market', name: '過溝老街早市聚落', x: 1094, z: -3990, w: 18, d: 14, doorSide: 'west' as const, facade: '#fde68a', roof: 0xb45309, sign: ['過溝漁村老街市集', 'GUOGOU MARKET', '#78350f'] as [string, string, string] },
    { id: 'xinwen_center', name: '新塭水產集貨中心', x: 194, z: 3250, w: 20, d: 15, doorSide: 'west' as const, facade: '#e0f2fe', roof: 0x0284c7, sign: ['新塭水產養殖中心', 'XINWEN AQUA HUB', '#0c4a6e'] as [string, string, string] },
    { id: 'daliao_hall', name: '大寮社區發展活動中心', x: 2215, z: -18, w: 20, d: 16, doorSide: 'south' as const, facade: '#e7e5e4', roof: 0x4d7c0f, sign: ['大寮農漁聚落中心', 'DALIAO VILLAGE HALL', '#365314'] as [string, string, string] },
    { id: 'longjiang_village', name: '龍江安檢所 · 漁村聚落', x: 124, z: 1480, w: 18, d: 14, doorSide: 'east' as const, facade: '#e0f2fe', roof: 0x0d9488, sign: ['龍江漁村聚落', 'LONGJIANG HARBOR', '#115e59'] as [string, string, string] },
  ];
  const restaurantSet = new Set([
    'seafood_grill',
    'harbor_dining',
    'highheel_bistro',
    'guogou_restaurant',
    'daliao_restaurant',
    'beimen_restaurant',
  ]);
  shophouseConfigs.forEach((sh) => {
    const isRest = restaurantSet.has(sh.id);
    addEnterable(
      {
        id: sh.id,
        name: sh.name,
        x: sh.x,
        z: sh.z,
        w: sh.w,
        d: sh.d,
        wallH: 4.8,
        doorSide: sh.doorSide,
        doorWidth: 3.6,
        wallColor: 0xe2e8f0,
        floorType: 'tile',
        roofStyle: 'flat_shophouse',
        roofColor: sh.roof,
        upperFloors: 2,
        facadeColorHex: sh.facade,
        hasArcade: true,
        sign: sh.sign,
      },
      isRest ? '#f59e0b' : '#64748b'
    );
    if (isRest) {
      populateRestaurantInterior(bCtx, sh.x, sh.z, {
        id: `${sh.id}_dine`,
        name: sh.name,
        variant: sh.id === 'highheel_bistro' ? 'bistro' : 'seafood',
        prompt: `按 E 在「${sh.name}」內用大餐 ($55 回復滿血與體力)`,
      });
    } else {
      populateCottageInterior(bCtx, sh.x, sh.z, false);
    }
  });

  // Road-Edge Shophouse & Village House Generation (flush along road sidewalk edges!)
  const houseStyles = [
    { wall: 0xf1f5f9, facade: '#f1f5f9', shutter: 0x0f766e, roof: 0xb91c1c },
    { wall: 0xfef3c7, facade: '#fef3c7', shutter: 0x0369a1, roof: 0xc2410c },
    { wall: 0xd1fae5, facade: '#d1fae5', shutter: 0x334155, roof: 0x0f766e },
    { wall: 0xe2e8f0, facade: '#e2e8f0', shutter: 0x1e40af, roof: 0x334155 },
    { wall: 0xfde68a, facade: '#fde68a', shutter: 0x7c2d12, roof: 0x9a3412 },
  ];

  const shophouseUpperMats = houseStyles.map((p) => {
    const fTex = track(createBuildingFacadeTexture(p.facade, '#fde68a', true, maxAnisotropy));
    const mat = track(
      new THREE.MeshStandardMaterial({
        map: fTex,
        normalMap: tileWallNormalTex,
        normalScale: new THREE.Vector2(0.38, 0.38),
        roughness: 0.82,
        metalness: 0.0,
        envMapIntensity: 0.2,
        emissive: 0xfef08a,
        emissiveMap: fTex,
        emissiveIntensity: 0.08,
      })
    );
    facadeMaterials.push(mat);
    return mat;
  });
  const villageWallMats = houseStyles.map((p) =>
    track(
      new THREE.MeshStandardMaterial({
        map: track(createTaiwanWallTileTexture(p.wall, maxAnisotropy, 3, 2)),
        normalMap: tileWallNormalTex,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.8,
        envMapIntensity: 0.22,
      })
    )
  );
  const villageRoofMats = houseStyles.map((p) =>
    track(
      new THREE.MeshStandardMaterial({
        map: track(createTempleRoofTexture(p.roof, maxAnisotropy)),
        normalMap: roofTileNormalTex,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.54,
        metalness: 0.16,
        envMapIntensity: 0.44,
      })
    )
  );
  const houseParapetMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      normalMap: concreteNormalTex,
      normalScale: new THREE.Vector2(0.3, 0.3),
      roughness: 0.78,
    })
  );
  const houseCanopyMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.58, metalness: 0.2 })
  );
  const houseAcMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.25 })
  );
  const villageTankMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdbe2ea, metalness: 0.86, roughness: 0.24, envMapIntensity: 0.8 })
  );
  // Keep roller shutter texture cached cleanly in interiors if needed
  houseStyles.forEach((p) => {
    track(createRollerShutterTexture(p.wall, p.shutter, maxAnisotropy));
  });

  // K. 好美里 3D 彩繪村 (-1620, 4415)
  const haomeiliCottages = [
    { id: 'haomeili_whale', name: '好美里海洋彩繪館', x: -1620, z: 4415, door: 'north' as const, roof: 0xdb2777, sign: ['好美里 3D 彩繪村', 'HAOMEILI OCEAN MURAL', '#9d174d'] as [string, string, string] },
    { id: 'haomeili_coral', name: '好美里珊瑚彩繪小屋', x: -1580, z: 4415, door: 'north' as const, roof: 0x0284c7, sign: undefined },
    { id: 'haomeili_temple', name: '好美里太聖宮', x: -1520, z: 4350, door: 'south' as const, roof: 0xd97706, sign: ['好美里太聖宮', 'TAISHENG TEMPLE', '#92400e'] as [string, string, string] },
    { id: 'haomeili_cafe', name: '好美漁村海風咖啡', x: -1440, z: 4415, door: 'north' as const, roof: 0x059669, sign: ['好美漁村海風咖啡', 'VILLAGE COAST CAFE', '#065f46'] as [string, string, string] },
  ];
  haomeiliCottages.forEach((c) => {
    addEnterable(
      {
        id: c.id,
        name: c.name,
        x: c.x,
        z: c.z,
        w: 14,
        d: 12,
        wallH: 4.4,
        doorSide: c.door,
        doorWidth: 3.4,
        wallColor: 0xfef3c7,
        floorType: 'wood',
        roofStyle: c.id === 'haomeili_temple' ? 'temple' : 'gable',
        roofColor: c.roof,
        muralWall: c.id !== 'haomeili_temple',
        sign: c.sign,
      },
      c.id === 'haomeili_cafe' ? '#f59e0b' : '#ec4899'
    );
    if (c.id === 'haomeili_cafe') {
      populateRestaurantInterior(bCtx, c.x, c.z, {
        id: 'haomeili_cafe_dine',
        name: c.name,
        variant: 'cafe',
        prompt: '按 E 在好美漁村海風咖啡享用簡餐咖啡 ($45 回復滿血與體力)',
      });
    } else {
      populateCottageInterior(bCtx, c.x, c.z, false);
    }
  });

  // Place ~280 road-edge houses cleanly aligned along town & village sidewalks!
  const roadEdgeHouses = resolveRoadEdgeBuildingPlacements(buildingFootprints, 280);
  const townHouseCache = createTownHouseAssetCache(
    bCtx,
    houseStyles,
    shophouseUpperMats,
    villageWallMats,
    villageRoofMats,
    portShedWallMat,
    portShedRoofMat,
    houseParapetMat,
    houseCanopyMat,
    houseAcMat,
    villageTankMat
  );
  roadEdgeHouses.forEach((rh, idx) => {
    buildingFootprints.push({
      x: rh.x,
      z: rh.z,
      w: rh.w,
      d: rh.d,
      color:
        rh.kind === 'apartment'
          ? '#64748b'
          : rh.kind === 'sanheyuan'
            ? '#b91c1c'
            : rh.kind === 'townhouse'
              ? '#e2e8f0'
              : rh.kind === 'shophouse'
                ? '#94a3b8'
                : rh.kind === 'shed'
                  ? '#64748b'
                  : '#cbd5e1',
    });
    buildEnterableTownHouse(bCtx, townHouseCache, {
      id: `town_house_${idx}`,
      name:
        rh.kind === 'sanheyuan'
          ? '台南北門傳統三合院'
          : rh.kind === 'townhouse'
            ? `${rh.z > 8300 ? '北門' : '布袋'}精裝透天厝`
            : rh.kind === 'apartment'
              ? `${rh.roadName}旁集合公寓`
              : rh.kind === 'shophouse'
                ? `${rh.roadName}旁店鋪透天`
                : rh.kind === 'shed'
                  ? '漁產作業倉房'
                  : '布袋臨路雙坡民宅',
      x: rh.x,
      z: rh.z,
      w: rh.w,
      d: rh.d,
      h: rh.h,
      kind: rh.kind,
      doorSide: rh.doorSide,
      styleIdx: idx % houseStyles.length,
      isMobileProfile,
      withRestAction: idx % 10 === 0,
    });
  });

  // --- 6B. INSTANCED DENSE SURROUNDING NEIGHBORHOOD BUILDINGS (透天厝 / 三合院 / 公寓 / 街廓民宅) ---
  const denseHouses = resolveDenseNeighborhoodBuildings(buildingFootprints, 1550);
  if (denseHouses.length > 0) {
    const denseWallTex = track(createTaiwanWallTileTexture(0xffffff, maxAnisotropy, 3, 2));
    const denseWallMat = track(
      new THREE.MeshStandardMaterial({
        map: denseWallTex,
        normalMap: tileWallNormalTex,
        normalScale: new THREE.Vector2(0.42, 0.42),
        roughness: 0.82,
        envMapIntensity: 0.22,
      })
    );
    const denseAptTex = track(createApartmentFacadeTexture('#e2e8f0', '#fef08a', true, maxAnisotropy));
    const denseAptMat = track(
      new THREE.MeshStandardMaterial({
        map: denseAptTex,
        normalMap: tileWallNormalTex,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: 0.76,
        envMapIntensity: 0.26,
      })
    );
    facadeMaterials.push(denseAptMat);

    const sanheyuanWallMat = track(
      new THREE.MeshStandardMaterial({
        map: track(createSanheyuanWallTexture(maxAnisotropy)),
        normalMap: tileWallNormalTex,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.84,
      })
    );
    const sanheyuanCourtMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xa8553a,
        roughness: 0.9,
      })
    );
    const denseRoofTex = track(createTempleRoofTexture(0xffffff, maxAnisotropy));
    const denseRoofMat = track(
      new THREE.MeshStandardMaterial({
        map: denseRoofTex,
        normalMap: roofTileNormalTex,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.58,
        metalness: 0.14,
        envMapIntensity: 0.35,
      })
    );
    const denseCanopyMat = track(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.15 })
    );

    const wallBoxGeo = track(new THREE.BoxGeometry(1, 1, 1));
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-0.5, 0);
    gableShape.lineTo(0.5, 0);
    gableShape.lineTo(0, 0.42);
    gableShape.closePath();
    const gableUnitGeo = track(new THREE.ExtrudeGeometry(gableShape, { depth: 1, bevelEnabled: false }));
    gableUnitGeo.translate(0, 0, -0.5);

    const stdDense = denseHouses.filter((dh) => dh.kind !== 'sanheyuan' && dh.kind !== 'apartment');
    const aptDense = denseHouses.filter((dh) => dh.kind === 'apartment');
    const sanheyuanDense = denseHouses.filter((dh) => dh.kind === 'sanheyuan');

    // Register footprints & colliders for all dense buildings
    denseHouses.forEach((dh) => {
      buildingFootprints.push({
        x: dh.x,
        z: dh.z,
        w: dh.w,
        d: dh.d,
        color:
          dh.kind === 'apartment'
            ? '#64748b'
            : dh.kind === 'sanheyuan'
              ? '#dc2626'
              : dh.kind === 'townhouse'
                ? '#e2e8f0'
                : dh.kind === 'shophouse'
                  ? '#94a3b8'
                  : dh.kind === 'shed'
                    ? '#64748b'
                    : '#cbd5e1',
      });
      colliders.push({
        minX: dh.x - dh.w / 2,
        maxX: dh.x + dh.w / 2,
        minZ: dh.z - dh.d / 2,
        maxZ: dh.z + dh.d / 2,
        maxY: dh.h + 1.5,
      });
    });

    const wallPalette = [0xf1f5f9, 0xfef3c7, 0xd1fae5, 0xe2e8f0, 0xfde68a, 0xe0f2fe, 0xf5ebe0, 0xede9fe];
    const roofPalette = [0xb91c1c, 0xc2410c, 0x0f766e, 0x334155, 0x0369a1, 0x9a3412];
    const canopyPalette = [0x0f766e, 0xb91c1c, 0x0369a1, 0xd97706, 0x334155];
    const instCol = new THREE.Color();
    const denseTankGeo = track(new THREE.CylinderGeometry(0.46, 0.46, 1.35, 10));
    const denseAcGeo = track(new THREE.BoxGeometry(0.88, 0.58, 0.4));

    // 1) Standard Townhouses, Shophouses, Gable Houses & Sheds
    if (stdDense.length > 0) {
      const stdWallInst = new THREE.InstancedMesh(wallBoxGeo, denseWallMat, stdDense.length);
      stdWallInst.receiveShadow = true;
      const gableList = stdDense.filter((dh) => dh.kind === 'gable' || dh.kind === 'shed');
      const flatList = stdDense.filter((dh) => dh.kind === 'shophouse' || dh.kind === 'townhouse');

      const stdRoofInst = gableList.length > 0 ? new THREE.InstancedMesh(gableUnitGeo, denseRoofMat, gableList.length) : null;
      const stdParapetInst = flatList.length > 0 ? new THREE.InstancedMesh(wallBoxGeo, houseParapetMat, flatList.length) : null;
      const stdTankInst = flatList.length > 0 ? new THREE.InstancedMesh(denseTankGeo, villageTankMat, flatList.length) : null;
      const stdCanopyInst = new THREE.InstancedMesh(wallBoxGeo, denseCanopyMat, stdDense.length);
      const stdAcInst = new THREE.InstancedMesh(denseAcGeo, houseAcMat, stdDense.length);

      let gIdx = 0;
      let fIdx = 0;
      stdDense.forEach((dh, i) => {
        dummy.position.set(dh.x, dh.h / 2, dh.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(dh.w, dh.h, dh.d);
        dummy.updateMatrix();
        stdWallInst.setMatrixAt(i, dummy.matrix);
        instCol.setHex(wallPalette[(dh.styleIdx + i) % wallPalette.length]);
        stdWallInst.setColorAt(i, instCol);

        dummy.position.set(dh.x, 3.45, dh.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(dh.w + 0.7, 0.34, dh.d + 0.7);
        dummy.updateMatrix();
        stdCanopyInst.setMatrixAt(i, dummy.matrix);
        instCol.setHex(canopyPalette[i % canopyPalette.length]);
        stdCanopyInst.setColorAt(i, instCol);

        const acSide = i % 2 === 0 ? 1 : -1;
        dummy.position.set(dh.x + acSide * (dh.w / 2 + 0.2), 3.1, dh.z + ((i % 3) - 1) * 1.4);
        dummy.rotation.set(0, acSide > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        stdAcInst.setMatrixAt(i, dummy.matrix);

        if (dh.kind === 'shophouse' || dh.kind === 'townhouse') {
          if (stdParapetInst) {
            dummy.position.set(dh.x, dh.h + 0.28, dh.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(dh.w + 0.26, 0.56, dh.d + 0.26);
            dummy.updateMatrix();
            stdParapetInst.setMatrixAt(fIdx, dummy.matrix);
          }
          if (stdTankInst) {
            dummy.position.set(dh.x + (i % 2 === 0 ? 1.8 : -1.8), dh.h + 1.1, dh.z - 1.4);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            stdTankInst.setMatrixAt(fIdx, dummy.matrix);
          }
          fIdx++;
        } else if (stdRoofInst) {
          dummy.position.set(dh.x, dh.h, dh.z);
          const ridgeAlongZ = dh.w <= dh.d;
          dummy.rotation.set(0, ridgeAlongZ ? 0 : Math.PI / 2, 0);
          dummy.scale.set(
            (ridgeAlongZ ? dh.w : dh.d) + 0.6,
            dh.kind === 'shed' ? 2.6 : 4.2,
            (ridgeAlongZ ? dh.d : dh.w) + 0.6
          );
          dummy.updateMatrix();
          stdRoofInst.setMatrixAt(gIdx, dummy.matrix);
          instCol.setHex(
            dh.kind === 'shed' ? (i % 2 === 0 ? 0x0369a1 : 0x475569) : roofPalette[i % roofPalette.length]
          );
          stdRoofInst.setColorAt(gIdx, instCol);
          gIdx++;
        }
      });
      [stdWallInst, stdCanopyInst, stdAcInst, stdRoofInst, stdParapetInst, stdTankInst].forEach((inst) => {
        if (!inst) return;
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
        scene.add(inst);
      });
    }

    // 2) Dense Urban 4-5 Story Taiwanese Apartments (公寓) with Balconies, Stairwells & Water Tanks
    if (aptDense.length > 0) {
      const aptWallInst = new THREE.InstancedMesh(wallBoxGeo, denseAptMat, aptDense.length);
      aptWallInst.receiveShadow = true;
      const aptParapetInst = new THREE.InstancedMesh(wallBoxGeo, houseParapetMat, aptDense.length);
      const aptStairInst = new THREE.InstancedMesh(wallBoxGeo, denseWallMat, aptDense.length);
      const aptTankInst = new THREE.InstancedMesh(denseTankGeo, villageTankMat, aptDense.length * 2);
      const aptPalette = [0xf8fafc, 0xfef3c7, 0xe2e8f0, 0xdbeafe, 0xf1f5f9];

      aptDense.forEach((dh, i) => {
        dummy.position.set(dh.x, dh.h / 2, dh.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(dh.w, dh.h, dh.d);
        dummy.updateMatrix();
        aptWallInst.setMatrixAt(i, dummy.matrix);
        instCol.setHex(aptPalette[i % aptPalette.length]);
        aptWallInst.setColorAt(i, instCol);

        dummy.position.set(dh.x, dh.h + 0.35, dh.z);
        dummy.scale.set(dh.w + 0.35, 0.7, dh.d + 0.35);
        dummy.updateMatrix();
        aptParapetInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(dh.x - dh.w * 0.22, dh.h + 1.15, dh.z + dh.d * 0.16);
        dummy.scale.set(dh.w * 0.32, 2.3, dh.d * 0.32);
        dummy.updateMatrix();
        aptStairInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(dh.x + dh.w * 0.22, dh.h + 1.1, dh.z - dh.d * 0.18);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        aptTankInst.setMatrixAt(i * 2, dummy.matrix);
        dummy.position.set(dh.x + dh.w * 0.22, dh.h + 1.1, dh.z + dh.d * 0.12);
        dummy.updateMatrix();
        aptTankInst.setMatrixAt(i * 2 + 1, dummy.matrix);
      });
      [aptWallInst, aptParapetInst, aptStairInst, aptTankInst].forEach((inst) => {
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
        scene.add(inst);
      });
    }

    // 3) Beimen & Rural U-Shaped Traditional Minnan 三合院 (Sanheyuan Compounds)
    if (sanheyuanDense.length > 0) {
      const syHallInst = new THREE.InstancedMesh(wallBoxGeo, sanheyuanWallMat, sanheyuanDense.length);
      const syWingInst = new THREE.InstancedMesh(wallBoxGeo, sanheyuanWallMat, sanheyuanDense.length * 2);
      const syHallRoofInst = new THREE.InstancedMesh(gableUnitGeo, denseRoofMat, sanheyuanDense.length);
      const syWingRoofInst = new THREE.InstancedMesh(gableUnitGeo, denseRoofMat, sanheyuanDense.length * 2);
      const syCourtInst = new THREE.InstancedMesh(wallBoxGeo, sanheyuanCourtMat, sanheyuanDense.length);

      sanheyuanDense.forEach((dh, i) => {
        const cosR = Math.cos(dh.rotY);
        const sinR = Math.sin(dh.rotY);
        const toWorld = (lx: number, lz: number) => ({
          wx: dh.x + lx * cosR + lz * sinR,
          wz: dh.z - lx * sinR + lz * cosR,
        });

        const hallW = dh.w * 0.94;
        const hallD = dh.d * 0.34;
        const hallH = 4.2;
        const hallPos = toWorld(0, -dh.d * 0.28);

        // Red-brick courtyard pad (稻埕)
        dummy.position.set(dh.x, 0.08, dh.z);
        dummy.rotation.set(0, dh.rotY, 0);
        dummy.scale.set(dh.w * 0.92, 0.16, dh.d * 0.9);
        dummy.updateMatrix();
        syCourtInst.setMatrixAt(i, dummy.matrix);

        // 正身 (Main Central Hall)
        dummy.position.set(hallPos.wx, hallH / 2, hallPos.wz);
        dummy.rotation.set(0, dh.rotY, 0);
        dummy.scale.set(hallW, hallH, hallD);
        dummy.updateMatrix();
        syHallInst.setMatrixAt(i, dummy.matrix);

        // 正身 Pitched Roof (ridge running along local X)
        dummy.position.set(hallPos.wx, hallH, hallPos.wz);
        dummy.rotation.set(0, dh.rotY + Math.PI / 2, 0);
        dummy.scale.set(hallD + 0.8, 3.6, hallW + 0.8);
        dummy.updateMatrix();
        syHallRoofInst.setMatrixAt(i, dummy.matrix);
        instCol.setHex(i % 3 === 0 ? 0xc2410c : 0xb91c1c);
        syHallRoofInst.setColorAt(i, instCol);

        // 左/右護龍 (Left & Right Flanking Wings)
        const wingW = dh.w * 0.24;
        const wingD = dh.d * 0.56;
        const wingH = 3.4;
        [-1, 1].forEach((side, wi) => {
          const wp = toWorld(side * (dh.w * 0.36), dh.d * 0.12);
          const slot = i * 2 + wi;
          dummy.position.set(wp.wx, wingH / 2, wp.wz);
          dummy.rotation.set(0, dh.rotY, 0);
          dummy.scale.set(wingW, wingH, wingD);
          dummy.updateMatrix();
          syWingInst.setMatrixAt(slot, dummy.matrix);

          dummy.position.set(wp.wx, wingH, wp.wz);
          dummy.rotation.set(0, dh.rotY, 0);
          dummy.scale.set(wingW + 0.65, 2.8, wingD + 0.65);
          dummy.updateMatrix();
          syWingRoofInst.setMatrixAt(slot, dummy.matrix);
          syWingRoofInst.setColorAt(slot, instCol);
        });
      });
      [syCourtInst, syHallInst, syWingInst, syHallRoofInst, syWingRoofInst].forEach((inst) => {
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
        scene.add(inst);
      });
    }
  }

  // --- 7. 洲南鹽場 (700, -610)、漁電共生魚塭、高壓電塔 & 北岸風力發電 ---
  const saltTex = track(createSaltPanTexture(maxAnisotropy));
  saltTex.repeat.set(9, 7);
  const saltPanMat = track(
    new THREE.MeshStandardMaterial({
      map: saltTex,
      roughness: 0.28,
      metalness: 0.05,
      envMapIntensity: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const saltField = new THREE.Mesh(track(new THREE.PlaneGeometry(250, 170)), saltPanMat);
  saltField.rotation.x = -Math.PI / 2;
  saltField.position.set(700, 0.015, -605);
  saltField.receiveShadow = true;
  scene.add(saltField);

  const saltMoundMat = track(
    new THREE.MeshStandardMaterial({
      map: track(createSaltMoundTexture(maxAnisotropy)),
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.2,
    })
  );
  const moundPositions: Array<[number, number, number, number]> = [
    [665, -585, 13.0, 9.2],
    [735, -565, 10.0, 7.2],
    [645, -645, 9.5, 6.4],
    [775, -640, 11.5, 8.2],
  ];
  for (const [mx, mz, mr, mh] of moundPositions) {
    const mound = new THREE.Mesh(track(new THREE.ConeGeometry(mr, mh, 6)), saltMoundMat);
    mound.position.set(mx, mh / 2, mz);
    mound.castShadow = true;
    mound.receiveShadow = true;
    scene.add(mound);
    colliders.push({ minX: mx - mr * 0.7, maxX: mx + mr * 0.7, minZ: mz - mr * 0.7, maxZ: mz + mr * 0.7, maxY: mh });
  }

  addEnterable(
    {
      id: 'zhounan_hall',
      name: '洲南鹽場文化館',
      x: 700,
      z: -685,
      w: 18,
      d: 13,
      wallH: 4.6,
      doorSide: 'north',
      doorWidth: 3.6,
      wallColor: 0x8c6239,
      floorType: 'wood',
      roofStyle: 'gable',
      roofColor: 0x5c3a21,
      hasArcade: true,
      sign: ['洲南鹽場文化館', 'ZHOUNAN SALT HERITAGE', '#451a03'],
    },
    '#f8fafc'
  );
  populateCottageInterior(bCtx, 700, -685, true);

  addInteriorAction(
    bCtx,
    'zhounan_salt_dry',
    700,
    -610,
    '按 E 在洲南鹽田開始曬鹽 (需 10 秒結晶 · 每次 +5 包海鹽)',
    'salt_dry',
    0x38bdf8
  );
  addInteriorAction(
    bCtx,
    'zhounan_salt_sell',
    700,
    -668,
    '按 E 將海鹽賣給洲南鹽場收購站 (每 5 包賣 $200)',
    'salt_sell',
    0x10b981
  );

  // --- 7B. 臺南市北門區文化地標 ---
  addEnterable(
    {
      id: 'beimen_nankunshen',
      name: '台南北門南鯤鯓代天府',
      x: -1375,
      z: 10105,
      w: 22,
      d: 18,
      wallH: 6.2,
      doorSide: 'south',
      doorWidth: 4.8,
      doorHeight: 4.0,
      wallColor: 0x991b1b,
      floorType: 'terrazzo',
      roofStyle: 'temple',
      roofColor: 0xd97706,
      hasArcade: true,
      sign: ['南鯤鯓代天府', 'NANKUNSHEN DAITIAN TEMPLE', '#7f1d1d'],
    },
    '#ea580c'
  );
  populateTempleInterior(bCtx, -1375, 10105, 'nankunshen_pray_zone', '南鯤鯓代天府五府千歲');
  addTempleForecourt(-1375, 10105);

  addEnterable(
    {
      id: 'beimen_visitor',
      name: '台南北門遊客中心',
      x: -1520,
      z: 11885,
      w: 20,
      d: 14,
      wallH: 5.0,
      doorSide: 'south',
      doorWidth: 4.0,
      wallColor: 0xf8fafc,
      floorType: 'tile',
      roofStyle: 'gable',
      roofColor: 0x0284c7,
      hasArcade: true,
      sign: ['北門遊客中心', 'BEIMEN VISITOR CENTER', '#0c4a6e'],
    },
    '#0ea5e9'
  );
  populateCottageInterior(bCtx, -1520, 11885, false);

  const ccGroup = new THREE.Group();
  ccGroup.position.set(-1680, 0, 12120);
  const ccPool = new THREE.Mesh(track(new THREE.BoxGeometry(52, 0.08, 42)), waterMaterial);
  ccPool.position.y = 0.04;
  const ccWalk = new THREE.Mesh(track(new THREE.BoxGeometry(9.5, 0.16, 48)), plazaMat);
  ccWalk.position.y = 0.08;
  const ccRibMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.22 }));
  const ccGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.62,
      envMapIntensity: 1.0,
    })
  );
  [-9, -4.5, 0, 4.5, 9].forEach((rz, ri) => {
    const h = 11.5 - Math.abs(ri - 2) * 1.1;
    const span = 11.5 - Math.abs(ri - 2) * 0.7;
    const legL = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, h, 0.45)), ccRibMat);
    legL.position.set(-span * 0.28, h * 0.48, rz);
    legL.rotation.z = -0.28;
    const legR = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, h, 0.45)), ccRibMat);
    legR.position.set(span * 0.28, h * 0.48, rz);
    legR.rotation.z = 0.28;
    ccGroup.add(legL, legR);
  });
  const ccRoofGlassL = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 12.2, 20)), ccGlassMat);
  ccRoofGlassL.position.set(-2.9, 5.8, 0);
  ccRoofGlassL.rotation.z = -0.28;
  const ccRoofGlassR = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 12.2, 20)), ccGlassMat);
  ccRoofGlassR.position.set(2.9, 5.8, 0);
  ccRoofGlassR.rotation.z = 0.28;
  ccGroup.add(ccPool, ccWalk, ccRoofGlassL, ccRoofGlassR);
  scene.add(ccGroup);
  buildingFootprints.push({ x: -1680, z: 12120, w: 52, d: 42, color: '#38bdf8' });

  const jzSaltField = new THREE.Mesh(track(new THREE.PlaneGeometry(160, 140)), saltPanMat);
  jzSaltField.rotation.x = -Math.PI / 2;
  jzSaltField.position.set(-1720, 0.015, 13000);
  jzSaltField.receiveShadow = true;
  scene.add(jzSaltField);
  [[-1760, 12980, 8.5, 6.0], [-1680, 13020, 9.2, 6.4], [-1745, 13040, 7.8, 5.5]].forEach(([mx, mz, mr, mh]) => {
    const mound = new THREE.Mesh(track(new THREE.ConeGeometry(mr, mh, 6)), saltMoundMat);
    mound.position.set(mx, mh / 2, mz);
    mound.castShadow = true;
    scene.add(mound);
    colliders.push({ minX: mx - mr * 0.7, maxX: mx + mr * 0.7, minZ: mz - mr * 0.7, maxZ: mz + mr * 0.7, maxY: mh });
  });
  addInteriorAction(bCtx, 'jingzijiao_salt_dry', -1720, 13000, '按 E 在井仔腳瓦盤鹽田開始曬鹽 (需 10 秒結晶 · 每次 +5 包)', 'salt_dry', 0x38bdf8);
  addInteriorAction(bCtx, 'jingzijiao_salt_sell', -1720, 12945, '按 E 將海鹽賣給井仔腳鹽田門市 (每 5 包賣 $200)', 'salt_sell', 0x10b981);

  const saltWoodMat = track(new THREE.MeshStandardMaterial({ map: track(createBoardwalkWoodTexture(maxAnisotropy, 1, 6)), roughness: 0.85 }));
  const saltWalk = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.28, 34)), saltWoodMat);
  saltWalk.position.set(715, 0.14, -605);
  const saltWheel = new THREE.Mesh(track(new THREE.CylinderGeometry(1.4, 1.4, 1.2, 8)), saltWoodMat);
  saltWheel.rotation.z = Math.PI / 2;
  saltWheel.position.set(718, 1.1, -595);
  scene.add(saltWalk, saltWheel);
  paddleWheels.push(saltWheel);

  const oysterShellMat = track(
    new THREE.MeshStandardMaterial({
      map: track(createOysterShellTexture(maxAnisotropy)),
      normalMap: concreteNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.92,
      envMapIntensity: 0.14,
    })
  );
  [[-115, 65, 4.6, 2.8], [-115, 1180, 6.2, 3.6], [90, 1480, 5.4, 3.1], [-1280, 4490, 5.8, 3.2]].forEach(([ox, oz, orad, oh]) => {
    const shellPile = new THREE.Mesh(track(new THREE.ConeGeometry(orad, oh, 9)), oysterShellMat);
    shellPile.position.set(ox, oh / 2, oz);
    scene.add(shellPile);
    colliders.push({ minX: ox - orad * 0.7, maxX: ox + orad * 0.7, minZ: oz - orad * 0.7, maxZ: oz + orad * 0.7, maxY: oh });
  });

  // Aquaculture Fishponds & Solar Grids (Batched into 4 InstancedMeshes)
  const pondMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0x115e59, roughness: 0.22, metalness: 0.05, clearcoat: 0.4, envMapIntensity: 0.65 })
  );
  const dikeMat = track(new THREE.MeshStandardMaterial({ map: seawallTex, roughness: 0.9 }));
  const paddleMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }));
  const solarTex = track(createSolarPanelTexture(maxAnisotropy));
  const solarMat = track(new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.26, metalness: 0.55, envMapIntensity: 0.68 }));

  const pondDikeUnitGeo = track(new THREE.BoxGeometry(1, 0.3, 1));
  const pondWaterUnitGeo = track(new THREE.PlaneGeometry(1, 1));
  pondWaterUnitGeo.rotateX(-Math.PI / 2);
  const pondWheelUnitGeo = track(new THREE.CylinderGeometry(1.0, 1.0, 3.2, 6));
  const pondSolarUnitGeo = track(new THREE.BoxGeometry(1, 0.2, 1));

  const pondCount = Math.max(1, BUDAI_FISHPONDS.length);
  const pondDikeInst = new THREE.InstancedMesh(pondDikeUnitGeo, dikeMat, pondCount);
  const pondWaterInst = new THREE.InstancedMesh(pondWaterUnitGeo, pondMat, pondCount);
  const pondWheelInst = new THREE.InstancedMesh(pondWheelUnitGeo, paddleMat, pondCount);
  const solarPonds = BUDAI_FISHPONDS.filter(([, , , , hasSolar]) => hasSolar);
  const pondSolarInst =
    solarPonds.length > 0 ? new THREE.InstancedMesh(pondSolarUnitGeo, solarMat, solarPonds.length) : null;

  const pondWheelSpecs: Array<{ x: number; y: number; z: number; phase: number }> = [];
  let solarIdx = 0;
  BUDAI_FISHPONDS.forEach(([px, pz, pw, pd, hasSolar], idx) => {
    dummy.position.set(px, 0.12, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(pw + 8, 1, pd + 8);
    dummy.updateMatrix();
    pondDikeInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(px, 0.3, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(pw, 1, pd);
    dummy.updateMatrix();
    pondWaterInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(px, 0.45, pz);
    dummy.rotation.set(0, 0, Math.PI / 2);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pondWheelInst.setMatrixAt(idx, dummy.matrix);
    pondWheelSpecs.push({ x: px, y: 0.45, z: pz, phase: idx * 0.7 });

    if (hasSolar && pondSolarInst) {
      dummy.position.set(px, 2.8, pz - pd * 0.28);
      dummy.rotation.set(0.24, 0, 0);
      dummy.scale.set(pw * 0.72, 1, pd * 0.22);
      dummy.updateMatrix();
      pondSolarInst.setMatrixAt(solarIdx++, dummy.matrix);
    }
  });
  [pondDikeInst, pondWaterInst, pondWheelInst, pondSolarInst].forEach((inst) => {
    if (!inst) return;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  });

  const _pwDummy = new THREE.Object3D();
  const updatePaddleWheels = (time: number, px: number, pz: number) => {
    saltWheel.rotation.x = time * 4.5;
    let dirty = false;
    for (let i = 0; i < pondWheelSpecs.length; i++) {
      const w = pondWheelSpecs[i];
      if (Math.abs(w.x - px) > 190 || Math.abs(w.z - pz) > 190) continue;
      _pwDummy.position.set(w.x, w.y, w.z);
      _pwDummy.rotation.set(time * 4.5 + w.phase, 0, Math.PI / 2);
      _pwDummy.scale.set(1, 1, 1);
      _pwDummy.updateMatrix();
      pondWheelInst.setMatrixAt(i, _pwDummy.matrix);
      dirty = true;
    }
    if (dirty) {
      pondWheelInst.instanceMatrix.needsUpdate = true;
    }
  };

  // Taipower High-Voltage Pylons
  const pylonMat = track(
    new THREE.MeshStandardMaterial({
      map: track(createPaintedSteelTexture(0x64748b, maxAnisotropy)),
      metalness: 0.58,
      roughness: 0.45,
    })
  );
  [[1920, -1400], [1920, -240], [1920, 920], [2850, -320], [2850, 180]].forEach(([tx, tz]) => {
    const tower = new THREE.Group();
    tower.position.set(tx, 0, tz);
    const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.9, 3.2, 34, 4)), pylonMat);
    mast.position.y = 17;
    const arm1 = new THREE.Mesh(track(new THREE.BoxGeometry(12, 0.6, 0.6)), pylonMat);
    arm1.position.y = 28;
    const arm2 = new THREE.Mesh(track(new THREE.BoxGeometry(9, 0.6, 0.6)), pylonMat);
    arm2.position.y = 33;
    tower.add(mast, arm1, arm2);
    scene.add(tower);
    colliders.push({ minX: tx - 2.6, maxX: tx + 2.6, minZ: tz - 2.6, maxZ: tz + 2.6, maxY: 34 });
  });

  // Northern Coastal Wind Farm along northern dike (z = -4320)
  const turbinePoleMat = track(
    new THREE.MeshStandardMaterial({ map: steelWhiteTex, roughness: 0.42, metalness: 0.25 })
  );
  [360, 560, 760, 960, 1200, 1440, 1780, 2020].forEach((tx) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0, -4320);
    const tower = new THREE.Mesh(track(new THREE.CylinderGeometry(0.9, 2.1, 44, 10)), turbinePoleMat);
    tower.position.y = 22;
    const nacelle = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 2.6, 6.0)), turbinePoleMat);
    nacelle.position.y = 44.2;

    const rotor = new THREE.Group();
    rotor.position.set(0, 44.2, 3.2);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 16.5, 0.3)), turbinePoleMat);
      blade.position.y = 8.4;
      const bladePivot = new THREE.Group();
      bladePivot.rotation.z = (b * Math.PI * 2) / 3;
      bladePivot.add(blade);
      rotor.add(bladePivot);
    }
    tGroup.add(tower, nacelle, rotor);
    scene.add(tGroup);
    windTurbineRotors.push(rotor);
    colliders.push({ minX: tx - 2.2, maxX: tx + 2.2, minZ: -4322, maxZ: -4318, maxY: 46 });
  });

  // --- 8. 好美寮自然保護區木棧道 & 蚵架 ---
  const boardwalkTex = track(createBoardwalkWoodTexture(maxAnisotropy, 2, 26));
  const boardwalkMat = track(
    new THREE.MeshStandardMaterial({
      map: boardwalkTex,
      normalMap: woodNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.82,
    })
  );
  const boardwalk = new THREE.Mesh(track(new THREE.BoxGeometry(16, 0.38, 620)), boardwalkMat);
  boardwalk.position.set(-1480, 0.58, 4950);
  boardwalk.receiveShadow = true;
  const crossWalk = new THREE.Mesh(track(new THREE.BoxGeometry(240, 0.38, 16)), boardwalkMat);
  crossWalk.position.set(-1480, 0.58, 5120);
  scene.add(boardwalk, crossWalk);

  const pavGroup = new THREE.Group();
  pavGroup.position.set(-1390, 0.76, 5120);
  const pavRoof = new THREE.Mesh(
    track(new THREE.ConeGeometry(5.6, 2.6, 6)),
    track(new THREE.MeshStandardMaterial({ map: track(createTempleRoofTexture(0x9a3412, maxAnisotropy)), roughness: 0.65 }))
  );
  pavRoof.position.y = 4.2;
  pavGroup.add(pavRoof);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const p = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.18, 3.6, 8)), boardwalkMat);
    p.position.set(Math.cos(a) * 3.8, 1.8, Math.sin(a) * 3.8);
    pavGroup.add(p);
  }
  scene.add(pavGroup);

  const rackGeo = track(new THREE.BoxGeometry(16, 0.45, 5.2));
  const rackMat = track(new THREE.MeshStandardMaterial({ map: boardwalkTex, roughness: 0.9 }));
  const rackCoords: Array<[number, number]> = [];
  for (let rx = -1700; rx <= -1520; rx += 38) {
    for (let rz = 4720; rz <= 5280; rz += 75) rackCoords.push([rx, rz]);
  }
  for (let rx = -1420; rx <= -1240; rx += 38) {
    for (let rz = 4720; rz <= 5280; rz += 75) rackCoords.push([rx, rz]);
  }
  const rackInst = new THREE.InstancedMesh(rackGeo, rackMat, rackCoords.length);
  rackCoords.forEach(([rx, rz], idx) => {
    dummy.position.set(rx, -0.48, rz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    rackInst.setMatrixAt(idx, dummy.matrix);
  });
  rackInst.instanceMatrix.needsUpdate = true;
  rackInst.computeBoundingSphere();
  scene.add(rackInst);

  // --- 9. REALISTIC MULTI-PART INSTANCED TREES (榕樹 / 棕櫚椰樹 / 木麻黃防風林) ---
  const rawTreeSpecs: Array<{ x: number; z: number; species: 'banyan' | 'palm' | 'casuarina' }> = [];
  // High-Heel Park coastal palms & banyans
  for (let z = -315; z <= -92; z += 26) {
    rawTreeSpecs.push({ x: -910, z, species: 'palm' }, { x: -750, z, species: 'banyan' });
  }
  for (let x = -880; x <= -260; x += 48) {
    rawTreeSpecs.push({ x, z: -265, species: 'palm' }, { x: x + 18, z: -135, species: 'banyan' });
  }
  // Urban avenues & Fish Market waterfront
  for (let z = 34; z <= 480; z += 34) {
    rawTreeSpecs.push(
      { x: -96, z, species: 'palm' },
      { x: 285, z, species: 'banyan' },
      { x: 542, z, species: 'banyan' },
      { x: 855, z, species: 'banyan' }
    );
  }
  for (let x = -40; x <= 960; x += 48) {
    rawTreeSpecs.push(
      { x, z: 24, species: 'palm' },
      { x, z: -190, species: 'banyan' },
      { x, z: 226, species: 'banyan' }
    );
  }
  // Coastal windbreaks (casuarina) along 台17 / 嘉29 / 北堤 / 鹽田
  for (let z = 620; z <= 4150; z += 72) {
    rawTreeSpecs.push(
      { x: 122, z, species: 'casuarina' },
      { x: 1020, z, species: 'banyan' },
      { x: 1084, z, species: 'casuarina' }
    );
  }
  for (let x = 350; x <= 2100; x += 65) {
    rawTreeSpecs.push({ x, z: -4295, species: 'casuarina' });
  }
  for (let x = 980; x <= 1540; x += 34) {
    rawTreeSpecs.push({ x, z: -4185, species: 'banyan' }, { x, z: -3980, species: 'banyan' });
  }
  // Daliao & Jingshan countryside + stream banks
  for (let x = 1660; x <= 3860; x += 68) {
    rawTreeSpecs.push(
      { x, z: 54, species: 'banyan' },
      { x: x + 22, z: -682, species: 'banyan' },
      { x: x - 18, z: -24, species: 'casuarina' },
      { x: x + 10, z: 186, species: 'banyan' },
      { x: x + 28, z: 222, species: 'casuarina' }
    );
  }
  // Grasslands scattered trees
  BUDAI_GRASSLANDS.forEach((gr, gi) => {
    for (let dx = -gr.w * 0.38; dx <= gr.w * 0.38; dx += 65) {
      for (let dz = -gr.d * 0.35; dz <= gr.d * 0.35; dz += 65) {
        rawTreeSpecs.push({
          x: gr.cx + dx + ((gi * 11) % 13),
          z: gr.cz + dz + ((gi * 7) % 13),
          species: (Math.abs(Math.round(dx + dz)) % 3 === 0) ? 'casuarina' : 'banyan',
        });
      }
    }
  });
  // Beimen avenue palms & banyans
  for (let z = 9920; z <= 13080; z += 66) {
    rawTreeSpecs.push(
      { x: -1525, z, species: z > 11800 ? 'palm' : 'banyan' },
      { x: -1340, z, species: 'banyan' },
      { x: 1020, z, species: 'casuarina' }
    );
  }

  const validTrees = rawTreeSpecs.filter((t) => {
    if (isWaterPure(t.x, t.z)) return false;
    if (Math.hypot(t.x - -96, t.z - 12) < 20) return false;
    if (Math.abs(t.x - HWY61_X) < 28) return false;
    for (const span of ROAD_SPANS) {
      const clear = span.width / 2 + 3.6;
      if (span.axis === 'ns') {
        if (Math.abs(t.x - span.coord) < clear && t.z >= span.min - 4 && t.z <= span.max + 4) return false;
      } else {
        if (Math.abs(t.z - span.coord) < clear && t.x >= span.min - 4 && t.x <= span.max + 4) return false;
      }
    }
    for (const st of BUDAI_SMALL_STREAMS) {
      if (t.x >= st.minX - 2 && t.x <= st.maxX + 2 && t.z >= st.minZ - 2 && t.z <= st.maxZ + 2) return false;
    }
    return true;
  });

  const trunkMat = track(
    new THREE.MeshStandardMaterial({
      map: track(createTreeBarkTexture(maxAnisotropy)),
      roughness: 0.92,
      envMapIntensity: 0.15,
    })
  );
  const crownMat = track(
    new THREE.MeshStandardMaterial({
      map: track(createFoliageTexture(maxAnisotropy)),
      roughness: 0.84,
      envMapIntensity: 0.18,
    })
  );

  const banyanTrees = validTrees.filter((t) => t.species === 'banyan');
  const palmTrees = validTrees.filter((t) => t.species === 'palm');
  const casuarinaTrees = validTrees.filter((t) => t.species === 'casuarina');
  const tintColor = new THREE.Color();

  if (banyanTrees.length > 0) {
    const bTrunkGeo = track(createFlaredTreeTrunkGeometry());
    const bCrownGeo = track(createRealisticBanyanCanopyGeometry());
    const bTrunkInst = new THREE.InstancedMesh(bTrunkGeo, trunkMat, banyanTrees.length);
    const bCrownInst = new THREE.InstancedMesh(bCrownGeo, crownMat, banyanTrees.length);
    bTrunkInst.castShadow = false;
    bCrownInst.castShadow = false;
    banyanTrees.forEach((t, idx) => {
      const scale = 0.88 + ((idx * 17) % 30) * 0.012;
      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, (idx * 1.1) % (Math.PI * 2), 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      bTrunkInst.setMatrixAt(idx, dummy.matrix);
      bCrownInst.setMatrixAt(idx, dummy.matrix);
      tintColor.setHSL(0.31 + ((idx % 5) - 2) * 0.015, 0.5, 0.28 + (idx % 3) * 0.035);
      bCrownInst.setColorAt(idx, tintColor);
    });
    bTrunkInst.instanceMatrix.needsUpdate = true;
    bCrownInst.instanceMatrix.needsUpdate = true;
    if (bCrownInst.instanceColor) bCrownInst.instanceColor.needsUpdate = true;
    bTrunkInst.computeBoundingSphere();
    bCrownInst.computeBoundingSphere();
    scene.add(bTrunkInst, bCrownInst);
  }

  if (palmTrees.length > 0) {
    const pTrunkGeo = track(createPalmTrunkGeometry());
    const pCrownGeo = track(createPalmCrownGeometry());
    const pTrunkInst = new THREE.InstancedMesh(pTrunkGeo, trunkMat, palmTrees.length);
    const pCrownInst = new THREE.InstancedMesh(pCrownGeo, crownMat, palmTrees.length);
    pCrownInst.castShadow = false;
    palmTrees.forEach((t, idx) => {
      const scale = 0.9 + ((idx * 13) % 24) * 0.012;
      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, (idx * 1.7) % (Math.PI * 2), 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      pTrunkInst.setMatrixAt(idx, dummy.matrix);
      pCrownInst.setMatrixAt(idx, dummy.matrix);
      tintColor.setHSL(0.28 + (idx % 3) * 0.012, 0.55, 0.34);
      pCrownInst.setColorAt(idx, tintColor);
    });
    pTrunkInst.instanceMatrix.needsUpdate = true;
    pCrownInst.instanceMatrix.needsUpdate = true;
    if (pCrownInst.instanceColor) pCrownInst.instanceColor.needsUpdate = true;
    pTrunkInst.computeBoundingSphere();
    pCrownInst.computeBoundingSphere();
    scene.add(pTrunkInst, pCrownInst);
  }

  if (casuarinaTrees.length > 0) {
    const cTrunkGeo = track(createFlaredTreeTrunkGeometry());
    const cCrownGeo = track(createCasuarinaCrownGeometry());
    const cTrunkInst = new THREE.InstancedMesh(cTrunkGeo, trunkMat, casuarinaTrees.length);
    const cCrownInst = new THREE.InstancedMesh(cCrownGeo, crownMat, casuarinaTrees.length);
    casuarinaTrees.forEach((t, idx) => {
      const scale = 0.92 + ((idx * 19) % 28) * 0.012;
      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, (idx * 0.8) % (Math.PI * 2), 0);
      dummy.scale.set(scale, scale * 1.08, scale);
      dummy.updateMatrix();
      cTrunkInst.setMatrixAt(idx, dummy.matrix);
      cCrownInst.setMatrixAt(idx, dummy.matrix);
      tintColor.setHSL(0.35 + (idx % 4) * 0.012, 0.42, 0.25);
      cCrownInst.setColorAt(idx, tintColor);
    });
    cTrunkInst.instanceMatrix.needsUpdate = true;
    cCrownInst.instanceMatrix.needsUpdate = true;
    if (cCrownInst.instanceColor) cCrownInst.instanceColor.needsUpdate = true;
    cTrunkInst.computeBoundingSphere();
    cCrownInst.computeBoundingSphere();
    scene.add(cTrunkInst, cCrownInst);
  }

  // --- 9B. TAIWANESE UTILITY POLES & STREETLAMPS ---
  const isNearValidIntersection = (px: number, pz: number): boolean => {
    for (const inter of validIntersections) {
      if (Math.abs(px - inter.x) < inter.w / 2 + 6 && Math.abs(pz - inter.z) < inter.d / 2 + 6) return true;
    }
    return false;
  };

  interface PoleChainPoint {
    x: number;
    z: number;
    rotY: number;
  }
  const poleChains: PoleChainPoint[][] = [];
  const uPoleList: PoleChainPoint[] = [];

  for (const span of ROAD_SPANS) {
    const step = span.lanes === 4 ? 120 : 95;
    const off = span.width / 2 + 1.32;
    let curChain: PoleChainPoint[] = [];
    for (let pos = span.min + 30; pos <= span.max - 30; pos += step) {
      const px = span.axis === 'ns' ? span.coord + off : pos;
      const pz = span.axis === 'ns' ? pos : span.coord + off;
      if (
        isWaterAt(px, pz) ||
        Math.abs(px - HWY61_X) < 28 ||
        (pz > -88 && pz < -14 && px < 2480) ||
        (pz > 7380 && pz < 8320) ||
        isNearValidIntersection(px, pz)
      ) {
        if (curChain.length >= 2) poleChains.push(curChain);
        curChain = [];
        continue;
      }
      const pt: PoleChainPoint = { x: px, z: pz, rotY: span.axis === 'ns' ? 0 : Math.PI / 2 };
      uPoleList.push(pt);
      curChain.push(pt);
    }
    if (curChain.length >= 2) poleChains.push(curChain);
  }

  // Tall Taiwanese Utility Poles (11.5m > 2x truck height) with Black-White Base Reflectors (黑白反光條)
  const uPoleGeo = track(new THREE.CylinderGeometry(0.16, 0.27, 11.5, 8));
  uPoleGeo.translate(0, 5.75, 0);
  const uPoleCollarGeo = track(new THREE.CylinderGeometry(0.258, 0.285, 1.85, 10));
  uPoleCollarGeo.translate(0, 0.925, 0);
  const crossarmGeo = track(new THREE.BoxGeometry(2.3, 0.14, 0.14));
  crossarmGeo.translate(0, 10.65, 0);
  const insulatorGeo = track(new THREE.CylinderGeometry(0.06, 0.08, 0.24, 6));
  const transformerGeo = track(new THREE.CylinderGeometry(0.28, 0.28, 0.85, 10));
  const uPoleMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 }));
  const uPoleReflectMat = track(
    new THREE.MeshStandardMaterial({ map: track(createUtilityPoleBaseReflectorTexture(maxAnisotropy)), roughness: 0.36, metalness: 0.15 })
  );
  const insulatorMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 }));
  const transformerMat = track(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.52, metalness: 0.35 }));

  const transformerPoles = uPoleList.filter((_, i) => i % 4 === 1);
  const uPoleInst = new THREE.InstancedMesh(uPoleGeo, uPoleMat, uPoleList.length);
  const uPoleCollarInst = new THREE.InstancedMesh(uPoleCollarGeo, uPoleReflectMat, uPoleList.length);
  const crossarmInst = new THREE.InstancedMesh(crossarmGeo, signalPoleMat, uPoleList.length);
  const insulatorInst = new THREE.InstancedMesh(insulatorGeo, insulatorMat, uPoleList.length * 3);
  const transformerInst = new THREE.InstancedMesh(transformerGeo, transformerMat, Math.max(1, transformerPoles.length));

  uPoleList.forEach((up, idx) => {
    dummy.position.set(up.x, 0, up.z);
    dummy.rotation.set(0, up.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    uPoleInst.setMatrixAt(idx, dummy.matrix);
    uPoleCollarInst.setMatrixAt(idx, dummy.matrix);
    crossarmInst.setMatrixAt(idx, dummy.matrix);

    const cosR = Math.cos(up.rotY);
    const sinR = Math.sin(up.rotY);
    [-0.95, 0, 0.95].forEach((off, oi) => {
      dummy.position.set(up.x + cosR * off, 10.8, up.z - sinR * off);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      insulatorInst.setMatrixAt(idx * 3 + oi, dummy.matrix);
    });
  });

  transformerPoles.forEach((tp, idx) => {
    dummy.position.set(tp.x + Math.sin(tp.rotY) * 0.34, 8.85, tp.z + Math.cos(tp.rotY) * 0.34);
    dummy.rotation.set(0, tp.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    transformerInst.setMatrixAt(idx, dummy.matrix);
  });

  [uPoleInst, uPoleCollarInst, crossarmInst, insulatorInst, transformerInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  });

  const wireVerts: number[] = [];
  for (const chain of poleChains) {
    for (let i = 0; i < chain.length - 1; i++) {
      const p1 = chain[i];
      const p2 = chain[i + 1];
      if (Math.hypot(p2.x - p1.x, p2.z - p1.z) > 150) continue;
      const c1 = Math.cos(p1.rotY);
      const s1 = Math.sin(p1.rotY);
      const c2 = Math.cos(p2.rotY);
      const s2 = Math.sin(p2.rotY);
      for (const off of [-0.95, 0, 0.95]) {
        const ax = p1.x + c1 * off;
        const az = p1.z - s1 * off;
        const bx = p2.x + c2 * off;
        const bz = p2.z - s2 * off;
        const mx = (ax + bx) * 0.5;
        const mz = (az + bz) * 0.5;
        wireVerts.push(ax, 10.9, az, mx, 9.95, mz, mx, 9.95, mz, bx, 10.9, bz);
      }
    }
  }
  if (wireVerts.length > 0) {
    const wireGeo = track(new THREE.BufferGeometry());
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
    const wireMat = track(new THREE.LineBasicMaterial({ color: 0x1e293b }));
    scene.add(new THREE.LineSegments(wireGeo, wireMat));
  }

  // Roadside & Bridge Streetlights along all 2-lane & 4-lane roads + bridges + Hwy61 ramps
  interface LampSpec {
    x: number;
    y: number;
    z: number;
    rotY: number;
  }
  const lampSpecs: LampSpec[] = [];
  for (const span of ROAD_SPANS) {
    const step = span.lanes === 4 ? 72 : 84;
    const edgeOff = span.width / 2 + 1.2;
    let i = 0;
    for (let pos = span.min + 22; pos <= span.max - 22; pos += step) {
      i++;
      const cx = span.axis === 'ns' ? span.coord : pos;
      const cz = span.axis === 'ns' ? pos : span.coord;
      if (Math.abs(cx - HWY61_X) < 26) continue;
      if (isNearValidIntersection(cx, cz)) continue;
      const by = cz > -84 && cz < -16 ? groundHeightAt(cx, cz) : cz > 7385 && cz < 8315 ? groundHeightAt(cx, cz) : 0;
      if (span.axis === 'ns') {
        if (span.lanes === 4 || i % 2 === 0) lampSpecs.push({ x: cx + edgeOff, y: by, z: cz, rotY: 0 });
        if (span.lanes === 4 || i % 2 === 1) lampSpecs.push({ x: cx - edgeOff, y: by, z: cz, rotY: Math.PI });
      } else {
        if (span.lanes === 4 || i % 2 === 0) lampSpecs.push({ x: cx, y: by, z: cz + edgeOff, rotY: -Math.PI / 2 });
        if (span.lanes === 4 || i % 2 === 1) lampSpecs.push({ x: cx, y: by, z: cz - edgeOff, rotY: Math.PI / 2 });
      }
    }
  }
  // Extra bridge streetlamps on 布新跨港大橋 (x = -210)
  for (let bz = -72; bz <= 198; bz += 34) {
    const by = groundHeightAt(-210, bz);
    lampSpecs.push({ x: -210 + 7.1, y: by, z: bz, rotY: 0 });
    lampSpecs.push({ x: -210 - 7.1, y: by, z: bz, rotY: Math.PI });
  }
  // Extra ramp streetlamps on Hwy 61 ramps & interchange junction corners (5x car height = 7.50m)
  for (const r of HWY61_RAMPS) {
    const midZ = (r.zGround + r.zDeck) * 0.5;
    const by = HWY61_DECK_Y * 0.5;
    const outerSign = r.side === 'west' ? -1 : 1;
    lampSpecs.push({
      x: r.x + outerSign * (HWY61_RAMP_WIDTH / 2 + 0.5),
      y: by,
      z: midZ,
      rotY: outerSign > 0 ? 0 : Math.PI,
    });
  }
  for (const ic of HWY61_INTERCHANGES) {
    const crossHalf = ic.id === 'salt' ? 6.5 : 11.5;
    // Four corners flanking Hwy 61 interchange ramp junctions
    [
      { x: HWY61_X - HWY61_RAMP_OFFSET - 4.8, z: ic.zCross - crossHalf - 2.2, rotY: 0 },
      { x: HWY61_X - HWY61_RAMP_OFFSET - 4.8, z: ic.zCross + crossHalf + 2.2, rotY: 0 },
      { x: HWY61_X + HWY61_RAMP_OFFSET + 4.8, z: ic.zCross - crossHalf - 2.2, rotY: Math.PI },
      { x: HWY61_X + HWY61_RAMP_OFFSET + 4.8, z: ic.zCross + crossHalf + 2.2, rotY: Math.PI },
      // Approach lamps illuminating E-W crossroad mouths & barriers
      { x: HWY61_X - 42, z: ic.zCross + crossHalf + 1.4, rotY: -Math.PI / 2 },
      { x: HWY61_X - 42, z: ic.zCross - crossHalf - 1.4, rotY: Math.PI / 2 },
      { x: HWY61_X + 42, z: ic.zCross + crossHalf + 1.4, rotY: -Math.PI / 2 },
      { x: HWY61_X + 42, z: ic.zCross - crossHalf - 1.4, rotY: Math.PI / 2 },
    ].forEach((pt) => {
      if (!isWaterPure(pt.x, pt.z)) {
        lampSpecs.push({ x: pt.x, y: 0, z: pt.z, rotY: pt.rotY });
      }
    });
  }

  // Streetlight height = 5x car height (7.50m = STREETLAMP_HEIGHT_M), white-gray pole color, white-red base reflector collar
  const poleGeo = track(new THREE.CylinderGeometry(0.1, 0.165, STREETLAMP_HEIGHT_M, 8));
  poleGeo.translate(0, STREETLAMP_HEIGHT_M * 0.5, 0);
  const lampCollarGeo = track(new THREE.CylinderGeometry(0.155, 0.175, 1.15, 10));
  lampCollarGeo.translate(0, 0.575, 0);
  const poleArmGeo = track(new THREE.CylinderGeometry(0.06, 0.085, 2.25, 8));
  poleArmGeo.rotateZ(Math.PI / 2 - 0.2);
  poleArmGeo.translate(-1.05, STREETLAMP_HEIGHT_M + 0.12, 0);
  const headGeo = track(new THREE.BoxGeometry(1.05, 0.2, 0.46));
  headGeo.translate(-2.02, STREETLAMP_HEIGHT_M + 0.3, 0);
  const bulbGeo = track(new THREE.BoxGeometry(0.84, 0.1, 0.34));
  bulbGeo.translate(-2.02, STREETLAMP_HEIGHT_M + 0.19, 0);

  const bulbMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xf59e0b, emissiveIntensity: 0 })
  );
  streetLampGlowMats.push(bulbMat);

  const poleInst = new THREE.InstancedMesh(poleGeo, signalPoleMat, lampSpecs.length);
  const lampCollarInst = new THREE.InstancedMesh(lampCollarGeo, lampBaseReflectMat, lampSpecs.length);
  const armInst = new THREE.InstancedMesh(poleArmGeo, signalPoleMat, lampSpecs.length);
  const headInst = new THREE.InstancedMesh(headGeo, signalPoleMat, lampSpecs.length);
  const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampSpecs.length);

  const lampGlowPoolTex = track(createStreetLampGlowTexture());
  const lampGroundGlowMat = track(
    new THREE.MeshBasicMaterial({
      map: lampGlowPoolTex,
      color: 0xffebb3,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const lampPoolGeo = track(new THREE.PlaneGeometry(17.0, 17.0));
  lampPoolGeo.rotateX(-Math.PI / 2);
  const lampPoolInst = new THREE.InstancedMesh(lampPoolGeo, lampGroundGlowMat, Math.max(1, lampSpecs.length));

  const lampConeGeo = track(new THREE.ConeGeometry(4.8, STREETLAMP_HEIGHT_M, 12, 1, true));
  const lampConeMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffe4a0,
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const lampConesInst = new THREE.InstancedMesh(lampConeGeo, lampConeMat, Math.max(1, lampSpecs.length));
  lampConesInst.visible = false;

  lampSpecs.forEach((ls, idx) => {
    dummy.position.set(ls.x, ls.y, ls.z);
    dummy.rotation.set(0, ls.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    const poleUp = dummy.matrix.clone();
    poleInst.setMatrixAt(idx, poleUp);
    lampCollarInst.setMatrixAt(idx, poleUp);
    armInst.setMatrixAt(idx, poleUp);
    headInst.setMatrixAt(idx, poleUp);
    bulbInst.setMatrixAt(idx, poleUp);

    const cosR = Math.cos(ls.rotY);
    const sinR = Math.sin(ls.rotY);
    const lx = ls.x - cosR * 2.02;
    const lz = ls.z + sinR * 2.02;
    const headIdx = lampHeadPositions.length;
    lampHeadPositions.push({ x: lx, y: ls.y + STREETLAMP_HEIGHT_M, z: lz, off: false });

    dummy.position.set(lx, ls.y + 0.095, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    const poolUp = dummy.matrix.clone();
    lampPoolInst.setMatrixAt(idx, poolUp);

    dummy.position.set(lx, ls.y + STREETLAMP_HEIGHT_M * 0.5, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    const coneUp = dummy.matrix.clone();
    lampConesInst.setMatrixAt(idx, coneUp);

    knockTargets.push({
      x: ls.x,
      y: ls.y,
      z: ls.z,
      hitRadius: 0.4,
      state: 'upright',
      elapsedFall: 0,
      timer: 0,
      axisX: 1,
      axisZ: 0,
      parts: [
        { inst: poleInst, idx, upright: poleUp },
        { inst: lampCollarInst, idx, upright: poleUp },
        { inst: armInst, idx, upright: poleUp },
        { inst: headInst, idx, upright: poleUp },
      ],
      lightOffParts: [
        { inst: bulbInst, idx, upright: poleUp },
        { inst: lampPoolInst, idx, upright: poolUp },
        { inst: lampConesInst, idx, upright: coneUp },
      ],
      lampHeadIdx: headIdx,
      dirtyInsts: [poleInst, lampCollarInst, armInst, headInst, bulbInst, lampPoolInst, lampConesInst],
    });
  });
  hwyLampZ.forEach((lz, i) => {
    const headIdx = lampHeadPositions.length;
    lampHeadPositions.push({ x: HWY61_X, y: HWY61_DECK_Y + STREETLAMP_HEIGHT_M - 0.15, z: lz, off: false });
    if (knockTargets[hwyBaseIdx + i]) {
      knockTargets[hwyBaseIdx + i].lampHeadIdx = headIdx;
    }
  });
  [poleInst, lampCollarInst, armInst, headInst, bulbInst, lampPoolInst, lampConesInst].forEach((inst) => {
    inst.frustumCulled = false;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    scene.add(inst);
  });

  // Painted Roadside Parking Bay Stall Lines
  const bayGeo = track(new THREE.BoxGeometry(2.6, 0.03, 5.4));
  const bayMat = track(
    new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.58 })
  );
  const baySpots: Array<[number, number, number]> = [
    [-54, 10.6, Math.PI / 2],
    [-36, 10.6, Math.PI / 2],
    [10, 10.6, Math.PI / 2],
    [95, 10.6, Math.PI / 2],
    [220, 10.6, Math.PI / 2],
    [480, 10.6, Math.PI / 2],
    [710, 10.6, Math.PI / 2],
    [-770, -234.6, Math.PI / 2],
    [-730, -234.6, Math.PI / 2],
    [-1450, 310.6, Math.PI / 2],
    [1046, 105, 0],
    [1046, 220, 0],
    [1220, -4008, Math.PI / 2],
    [-1560, 4391, Math.PI / 2],
    [-1410, 10194, Math.PI / 2],
  ];
  const bayInst = new THREE.InstancedMesh(bayGeo, bayMat, baySpots.length);
  baySpots.forEach(([bx, bz, rotY], idx) => {
    dummy.position.set(bx, 0.068, bz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bayInst.setMatrixAt(idx, dummy.matrix);
  });
  bayInst.instanceMatrix.needsUpdate = true;
  bayInst.computeBoundingSphere();
  scene.add(bayInst);

  // --- 9C. RICH TAIWANESE COASTAL TOWN STREET & HARBOR PROPS (各類街景與港口物件) ---
  const isPropClear = (px: number, pz: number, pad = 0.6): boolean => {
    if (isWaterAt(px, pz)) return false;
    if (Math.hypot(px - -96, pz - 12) < 13) return false;
    if (Math.abs(px - HWY61_X) < 23) return false;
    if (isNearValidIntersection(px, pz)) return false;
    for (const span of ROAD_SPANS) {
      const clear = span.width / 2 + 0.5;
      if (span.axis === 'ns') {
        if (Math.abs(px - span.coord) < clear && pz >= span.min - 2 && pz <= span.max + 2) return false;
      } else {
        if (Math.abs(pz - span.coord) < clear && px >= span.min - 2 && px <= span.max + 2) return false;
      }
    }
    for (const c of colliders) {
      if ((c.minY ?? 0) > 1.5) continue;
      if (px + pad > c.minX && px - pad < c.maxX && pz + pad > c.minZ && pz - pad < c.maxZ) {
        return false;
      }
    }
    return true;
  };

  interface PropSpot {
    x: number;
    z: number;
    rotY: number;
    kindIdx: number;
  }
  const shopSignSpots: PropSpot[] = [];
  const mailboxSpots: PropSpot[] = [];
  const hydrantSpots: PropSpot[] = [];
  const binSpots: PropSpot[] = [];
  const planterSpots: PropSpot[] = [];
  const scooterSpots: PropSpot[] = [];
  const busStopSpots: PropSpot[] = [];
  const stallSpots: PropSpot[] = [];
  const coneSpots: Array<[number, number]> = [];
  const barrierSpots: Array<[number, number, number]> = [];

  let propSeed = 0;
  for (const span of ROAD_SPANS) {
    const isRural = span.max - span.min > 1800;
    const step = isRural ? 180 : 28;
    const sidewalkOff = span.width / 2 + 1.12;
    for (let pos = span.min + 18; pos <= span.max - 18; pos += step) {
      for (const side of [-1, 1] as const) {
        propSeed++;
        const px = span.axis === 'ns' ? span.coord + side * sidewalkOff : pos;
        const pz = span.axis === 'ns' ? pos : span.coord + side * sidewalkOff;
        if (!isPropClear(px, pz, 0.55)) continue;
        const rotY =
          span.axis === 'ns'
            ? side < 0
              ? Math.PI / 2
              : -Math.PI / 2
            : side < 0
              ? 0
              : Math.PI;

        const roll = propSeed % 12;
        if (!isRural && (roll === 0 || roll === 5 || roll === 9)) {
          shopSignSpots.push({ x: px, z: pz, rotY, kindIdx: propSeed });
        } else if (roll === 1) {
          hydrantSpots.push({ x: px, z: pz, rotY, kindIdx: propSeed });
        } else if (roll === 2) {
          binSpots.push({ x: px, z: pz, rotY, kindIdx: propSeed });
        } else if (roll === 3 && !isRural) {
          scooterSpots.push({ x: px, z: pz, rotY: rotY + 0.35, kindIdx: propSeed });
        } else if (roll === 4) {
          planterSpots.push({ x: px, z: pz, rotY, kindIdx: propSeed });
        } else if (roll === 6 && propSeed % 3 === 0) {
          mailboxSpots.push({ x: px, z: pz, rotY, kindIdx: propSeed });
        } else if (roll === 7 && !isRural) {
          scooterSpots.push({ x: px, z: pz, rotY: rotY - 0.3, kindIdx: propSeed });
        } else if (roll === 8 && propSeed % 2 === 0) {
          planterSpots.push({ x: px, z: pz, rotY, kindIdx: propSeed });
        } else if (roll === 10 && !isRural && propSeed % 4 === 2) {
          stallSpots.push({ x: px + (span.axis === 'ns' ? side * 1.1 : 0), z: pz + (span.axis === 'ew' ? side * 1.1 : 0), rotY, kindIdx: propSeed });
        }
      }
    }
  }

  // Dedicated bus stops at main landmarks & campuses
  [
    [-55, -24, 0],
    [138, 12, Math.PI],
    [325, 12, Math.PI],
    [545, 12, Math.PI],
    [668, 48, 0],
    [-770, -225, 0],
    [-1470, 312, 0],
    [1044, 180, Math.PI / 2],
    [1250, -4022, 0],
    [-1560, 4392, 0],
    [-1390, 10192, 0],
  ].forEach(([bx, bz, brot], i) => {
    if (isPropClear(bx, bz, 0.8)) {
      busStopSpots.push({ x: bx, z: bz, rotY: brot, kindIdx: i });
    }
  });

  // Safety traffic cones & concrete Jersey barriers at ramp noses, interchange junctions, garage & pier edges
  HWY61_RAMPS.forEach((r) => {
    const outerSign = r.side === 'west' ? -1 : 1;
    coneSpots.push([r.x + outerSign * (HWY61_RAMP_WIDTH / 2 + 0.5), r.zGround]);
    coneSpots.push([r.x - outerSign * (HWY61_RAMP_WIDTH / 2 + 0.5), r.zGround]);
    barrierSpots.push([r.x + outerSign * (HWY61_RAMP_WIDTH / 2 + 0.6), r.zGround + (r.direction === 'north' ? -3 : 3), 0]);
  });
  // Interchange underpass & gore Concrete Jersey Barriers (水泥柵欄) shielding ramp mouths & crossroad shoulders
  HWY61_INTERCHANGES.forEach((ic) => {
    const crossHalf = ic.id === 'salt' ? 6.6 : 11.6;
    for (const sideZ of [-1, 1] as const) {
      const zShoulder = ic.zCross + sideZ * (crossHalf + 1.2);
      // Channelizing Jersey barrier rows between the two Hwy 61 ramps under the viaduct
      for (const bx of [HWY61_X - 11.2, HWY61_X - 8.2, HWY61_X - 5.2, HWY61_X + 5.2, HWY61_X + 8.2, HWY61_X + 11.2]) {
        barrierSpots.push([bx, zShoulder, 0]);
        colliders.push({
          minX: bx - 1.25,
          maxX: bx + 1.25,
          minZ: zShoulder - 0.35,
          maxZ: zShoulder + 0.35,
          minY: 0,
          maxY: 1.05,
        });
      }
      // Gore divider barriers separating mainline viaduct zone from ramp noses
      for (const gx of [HWY61_X - 13.8, HWY61_X + 13.8]) {
        for (const dz of [4.2, 7.2, 10.2]) {
          const bz = ic.zCross + sideZ * (crossHalf + dz);
          barrierSpots.push([gx, bz, Math.PI / 2]);
          colliders.push({
            minX: gx - 0.35,
            maxX: gx + 0.35,
            minZ: bz - 1.25,
            maxZ: bz + 1.25,
            minY: 0,
            maxY: 1.05,
          });
        }
      }
      // Outer ramp shoulder barriers
      for (const ox of [HWY61_X - HWY61_RAMP_OFFSET - 4.1, HWY61_X + HWY61_RAMP_OFFSET + 4.1]) {
        const bz = ic.zCross + sideZ * (crossHalf + 4.5);
        barrierSpots.push([ox, bz, Math.PI / 2]);
        colliders.push({
          minX: ox - 0.35,
          maxX: ox + 0.35,
          minZ: bz - 1.25,
          maxZ: bz + 1.25,
          minY: 0,
          maxY: 1.05,
        });
      }
    }
  });
  [
    [517, 114], [517, 126], [533, 114], [533, 126],
    [-139.5, 4], [-139.5, 18], [-139.5, 32],
    [1010, 44], [1026, 44],
  ].forEach(([cx, cz]) => coneSpots.push([cx, cz]));

  const instColorTmp = new THREE.Color();

  // 1) Vertical Glowing Taiwanese Shop Blade Signs (直式發光招牌)
  if (shopSignSpots.length > 0) {
    const signPanelGeo = track(new THREE.BoxGeometry(0.18, 2.9, 0.88));
    const signBracketGeo = track(new THREE.BoxGeometry(0.55, 0.1, 0.1));
    const vSignMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 0.45,
        roughness: 0.35,
      })
    );
    signEmissiveMats.push(vSignMat);
    const signPanelInst = new THREE.InstancedMesh(signPanelGeo, vSignMat, shopSignSpots.length);
    const signBrkInst = new THREE.InstancedMesh(signBracketGeo, signalPoleMat, shopSignSpots.length);
    const signColors = [0x0284c7, 0xdc2626, 0x16a34a, 0xf59e0b, 0xec4899, 0x7c3aed, 0x0ea5e9];
    shopSignSpots.forEach((sp, i) => {
      dummy.position.set(sp.x, 4.35, sp.z);
      dummy.rotation.set(0, sp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      signPanelInst.setMatrixAt(i, dummy.matrix);
      instColorTmp.setHex(signColors[sp.kindIdx % signColors.length]);
      signPanelInst.setColorAt(i, instColorTmp);

      dummy.position.set(sp.x, 4.35, sp.z);
      dummy.updateMatrix();
      signBrkInst.setMatrixAt(i, dummy.matrix);
    });
    [signPanelInst, signBrkInst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    });
  }

  // 2) Taiwan Red & Green Mailboxes (郵筒)
  if (mailboxSpots.length > 0) {
    const mbBoxGeo = track(new THREE.BoxGeometry(0.42, 0.92, 0.38));
    const mbPostGeo = track(new THREE.CylinderGeometry(0.06, 0.08, 0.6, 6));
    const mbGreenMat = track(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, metalness: 0.25 }));
    const mbRedMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.25 }));
    const mbGreenInst = new THREE.InstancedMesh(mbBoxGeo, mbGreenMat, mailboxSpots.length);
    const mbRedInst = new THREE.InstancedMesh(mbBoxGeo, mbRedMat, mailboxSpots.length);
    const mbPostInst = new THREE.InstancedMesh(mbPostGeo, signalPoleMat, mailboxSpots.length * 2);
    mailboxSpots.forEach((sp, i) => {
      const dx = Math.cos(sp.rotY) * 0.26;
      const dz = -Math.sin(sp.rotY) * 0.26;
      dummy.rotation.set(0, sp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(sp.x - dx, 0.95, sp.z - dz);
      dummy.updateMatrix();
      mbGreenInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(sp.x - dx, 0.3, sp.z - dz);
      dummy.updateMatrix();
      mbPostInst.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(sp.x + dx, 0.95, sp.z + dz);
      dummy.updateMatrix();
      mbRedInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(sp.x + dx, 0.3, sp.z + dz);
      dummy.updateMatrix();
      mbPostInst.setMatrixAt(i * 2 + 1, dummy.matrix);
    });
    [mbGreenInst, mbRedInst, mbPostInst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    });
  }

  // 3) Fire Hydrants (消防栓)
  if (hydrantSpots.length > 0) {
    const hydGeo = track(new THREE.CylinderGeometry(0.16, 0.2, 0.85, 8));
    const hydCapGeo = track(new THREE.SphereGeometry(0.18, 8, 6));
    const hydMat = track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.35 }));
    const hydInst = new THREE.InstancedMesh(hydGeo, hydMat, hydrantSpots.length);
    const hydCapInst = new THREE.InstancedMesh(hydCapGeo, hydMat, hydrantSpots.length);
    hydrantSpots.forEach((sp, i) => {
      dummy.rotation.set(0, sp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(sp.x, 0.425, sp.z);
      dummy.updateMatrix();
      hydInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(sp.x, 0.86, sp.z);
      dummy.updateMatrix();
      hydCapInst.setMatrixAt(i, dummy.matrix);
    });
    [hydInst, hydCapInst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    });
  }

  // 4) Recycling & Trash Bins (資源回收桶)
  if (binSpots.length > 0) {
    const binGeo = track(new THREE.BoxGeometry(0.54, 0.95, 0.54));
    const binMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }));
    const binInst = new THREE.InstancedMesh(binGeo, binMat, binSpots.length * 2);
    const binColors = [0x0284c7, 0x16a34a, 0xeab308];
    binSpots.forEach((sp, i) => {
      const dx = Math.cos(sp.rotY) * 0.32;
      const dz = -Math.sin(sp.rotY) * 0.32;
      dummy.rotation.set(0, sp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(sp.x - dx, 0.475, sp.z - dz);
      dummy.updateMatrix();
      binInst.setMatrixAt(i * 2, dummy.matrix);
      instColorTmp.setHex(binColors[i % binColors.length]);
      binInst.setColorAt(i * 2, instColorTmp);

      dummy.position.set(sp.x + dx, 0.475, sp.z + dz);
      dummy.updateMatrix();
      binInst.setMatrixAt(i * 2 + 1, dummy.matrix);
      instColorTmp.setHex(binColors[(i + 1) % binColors.length]);
      binInst.setColorAt(i * 2 + 1, instColorTmp);
    });
    binInst.instanceMatrix.needsUpdate = true;
    if (binInst.instanceColor) binInst.instanceColor.needsUpdate = true;
    binInst.computeBoundingSphere();
    scene.add(binInst);
  }

  // 5) Sidewalk Planters & Shrubs (人行道花台植栽)
  if (planterSpots.length > 0) {
    const pBoxGeo = track(new THREE.BoxGeometry(1.4, 0.52, 0.85));
    const pBushGeo = track(new THREE.DodecahedronGeometry(0.56, 0));
    const pBoxInst = new THREE.InstancedMesh(pBoxGeo, quayMat, planterSpots.length);
    const pBushInst = new THREE.InstancedMesh(pBushGeo, medianShrubMat, planterSpots.length);
    planterSpots.forEach((sp, i) => {
      dummy.rotation.set(0, sp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(sp.x, 0.26, sp.z);
      dummy.updateMatrix();
      pBoxInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sp.x, 0.72, sp.z);
      dummy.scale.set(1.2, 0.82, 0.85);
      dummy.updateMatrix();
      pBushInst.setMatrixAt(i, dummy.matrix);
    });
    [pBoxInst, pBushInst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    });
  }

  // 6) Parked Sidewalk Scooters (人行道整排停放機車)
  if (scooterSpots.length > 0) {
    const scBodyGeo = track(new THREE.BoxGeometry(0.46, 0.62, 1.45));
    const scSeatGeo = track(new THREE.BoxGeometry(0.38, 0.14, 0.64));
    const scWheelGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 10));
    scWheelGeo.rotateZ(Math.PI / 2);
    const scBodyMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.45 }));
    const scSeatMat = track(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));
    const scWheelMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 }));

    const scBodyInst = new THREE.InstancedMesh(scBodyGeo, scBodyMat, scooterSpots.length);
    const scSeatInst = new THREE.InstancedMesh(scSeatGeo, scSeatMat, scooterSpots.length);
    const scWheelInst = new THREE.InstancedMesh(scWheelGeo, scWheelMat, scooterSpots.length * 2);
    const scooterPalette = [0xf8fafc, 0xdc2626, 0x0284c7, 0x1e293b, 0x0d9488, 0x94a3b8, 0xd97706];

    scooterSpots.forEach((sp, i) => {
      dummy.rotation.set(0, sp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(sp.x, 0.56, sp.z);
      dummy.updateMatrix();
      scBodyInst.setMatrixAt(i, dummy.matrix);
      instColorTmp.setHex(scooterPalette[sp.kindIdx % scooterPalette.length]);
      scBodyInst.setColorAt(i, instColorTmp);

      const sinR = Math.sin(sp.rotY);
      const cosR = Math.cos(sp.rotY);
      dummy.position.set(sp.x - sinR * 0.22, 0.9, sp.z - cosR * 0.22);
      dummy.updateMatrix();
      scSeatInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sp.x + sinR * 0.56, 0.24, sp.z + cosR * 0.56);
      dummy.updateMatrix();
      scWheelInst.setMatrixAt(i * 2, dummy.matrix);
      dummy.position.set(sp.x - sinR * 0.56, 0.24, sp.z - cosR * 0.56);
      dummy.updateMatrix();
      scWheelInst.setMatrixAt(i * 2 + 1, dummy.matrix);
    });
    [scBodyInst, scSeatInst, scWheelInst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    });
  }

  // 7) Bus Stop Shelters & Route Poles (公車站牌與候車亭)
  if (busStopSpots.length > 0) {
    const bsRoofGeo = track(new THREE.BoxGeometry(3.4, 0.16, 1.5));
    const bsPoleGeo = track(new THREE.CylinderGeometry(0.06, 0.08, 2.7, 8));
    const bsSignGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 16));
    bsSignGeo.rotateX(Math.PI / 2);
    const bsRoofMat = track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.35 }));
    const bsSignMat = track(new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.35 }));
    signEmissiveMats.push(bsSignMat);

    const bsRoofInst = new THREE.InstancedMesh(bsRoofGeo, bsRoofMat, busStopSpots.length);
    const bsPoleInst = new THREE.InstancedMesh(bsPoleGeo, signalPoleMat, busStopSpots.length * 3);
    const bsSignInst = new THREE.InstancedMesh(bsSignGeo, bsSignMat, busStopSpots.length);
    busStopSpots.forEach((sp, i) => {
      dummy.rotation.set(0, sp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(sp.x, 2.55, sp.z);
      dummy.updateMatrix();
      bsRoofInst.setMatrixAt(i, dummy.matrix);

      const cosR = Math.cos(sp.rotY);
      const sinR = Math.sin(sp.rotY);
      [-1.4, 1.4].forEach((ox, pi) => {
        dummy.position.set(sp.x + cosR * ox, 1.25, sp.z - sinR * ox);
        dummy.updateMatrix();
        bsPoleInst.setMatrixAt(i * 3 + pi, dummy.matrix);
      });
      dummy.position.set(sp.x + cosR * 2.1, 1.35, sp.z - sinR * 2.1);
      dummy.updateMatrix();
      const signPoleMat = dummy.matrix.clone();
      bsPoleInst.setMatrixAt(i * 3 + 2, signPoleMat);

      dummy.position.set(sp.x + cosR * 2.1, 2.45, sp.z - sinR * 2.1);
      dummy.updateMatrix();
      const signDiscMat = dummy.matrix.clone();
      bsSignInst.setMatrixAt(i, signDiscMat);

      knockTargets.push({
        x: sp.x + cosR * 2.1,
        y: 0,
        z: sp.z - sinR * 2.1,
        hitRadius: 0.4,
        state: 'upright',
        elapsedFall: 0,
        timer: 0,
        axisX: 1,
        axisZ: 0,
        parts: [
          { inst: bsPoleInst, idx: i * 3 + 2, upright: signPoleMat },
          { inst: bsSignInst, idx: i, upright: signDiscMat },
        ],
        dirtyInsts: [bsPoleInst, bsSignInst],
      });
    });
    [bsRoofInst, bsPoleInst, bsSignInst].forEach((inst) => {
      inst.frustumCulled = false;
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    });
  }

  // 8) Roadside Snack / Betel-Nut Stalls & Parasols (小吃攤與路邊攤棚)
  if (stallSpots.length > 0) {
    const stTableGeo = track(new THREE.BoxGeometry(2.1, 0.95, 1.1));
    const stCanopyGeo = track(new THREE.ConeGeometry(1.75, 0.72, 4));
    stCanopyGeo.rotateY(Math.PI / 4);
    const stPoleGeo = track(new THREE.CylinderGeometry(0.05, 0.06, 2.5, 6));
    const stTableMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 }));
    const stCanopyMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }));

    const stTableInst = new THREE.InstancedMesh(stTableGeo, stTableMat, stallSpots.length);
    const stCanopyInst = new THREE.InstancedMesh(stCanopyGeo, stCanopyMat, stallSpots.length);
    const stPoleInst = new THREE.InstancedMesh(stPoleGeo, signalPoleMat, stallSpots.length);
    const canopyCols = [0xdc2626, 0x0284c7, 0x16a34a, 0xf59e0b];

    stallSpots.forEach((sp, i) => {
      dummy.rotation.set(0, sp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(sp.x, 0.475, sp.z);
      dummy.updateMatrix();
      stTableInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sp.x, 1.25, sp.z);
      dummy.updateMatrix();
      stPoleInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sp.x, 2.68, sp.z);
      dummy.updateMatrix();
      stCanopyInst.setMatrixAt(i, dummy.matrix);
      instColorTmp.setHex(canopyCols[sp.kindIdx % canopyCols.length]);
      stCanopyInst.setColorAt(i, instColorTmp);
    });
    [stTableInst, stCanopyInst, stPoleInst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    });
  }

  // 9) Traffic Cones & Jersey Barriers (交通錐與護欄)
  if (coneSpots.length > 0) {
    const coneGeo = track(new THREE.ConeGeometry(0.22, 0.72, 10));
    const coneMat = track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 }));
    const coneInst = new THREE.InstancedMesh(coneGeo, coneMat, coneSpots.length);
    coneSpots.forEach(([cx, cz], i) => {
      dummy.position.set(cx, 0.36, cz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      coneInst.setMatrixAt(i, dummy.matrix);
    });
    coneInst.instanceMatrix.needsUpdate = true;
    coneInst.computeBoundingSphere();
    scene.add(coneInst);
  }
  if (barrierSpots.length > 0) {
    const barGeo = track(new THREE.BoxGeometry(2.2, 0.85, 0.55));
    const barInst = new THREE.InstancedMesh(barGeo, quayMat, barrierSpots.length);
    barrierSpots.forEach(([bx, bz, rotY], i) => {
      dummy.position.set(bx, 0.425, bz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      barInst.setMatrixAt(i, dummy.matrix);
    });
    barInst.instanceMatrix.needsUpdate = true;
    barInst.computeBoundingSphere();
    scene.add(barInst);
  }

  // 10) Harbor Fish Crates & Roadside Billboards (魚港魚貨籃 & T霸廣告看板)
  const fishCrateSpots: Array<[number, number]> = [
    [-138, 12], [-138, 28], [-138, 44], [-138, 62], [-138, 86], [-138, 118],
    [-82, 4], [-52, 4], [-1472, 405], [-1465, 408], [-1505, 406],
  ];
  const crateGeo = track(new THREE.BoxGeometry(0.95, 0.56, 0.72));
  const crateMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58 }));
  const crateInst = new THREE.InstancedMesh(crateGeo, crateMat, fishCrateSpots.length);
  const crateCols = [0x0284c7, 0xf97316, 0x0d9488, 0xeab308];
  fishCrateSpots.forEach(([cx, cz], i) => {
    dummy.position.set(cx, 0.28, cz);
    dummy.rotation.set(0, (i * 0.4) % Math.PI, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    crateInst.setMatrixAt(i, dummy.matrix);
    instColorTmp.setHex(crateCols[i % crateCols.length]);
    crateInst.setColorAt(i, instColorTmp);
  });
  crateInst.instanceMatrix.needsUpdate = true;
  if (crateInst.instanceColor) crateInst.instanceColor.needsUpdate = true;
  crateInst.computeBoundingSphere();
  scene.add(crateInst);

  const billboardSpecs: Array<{ x: number; z: number; rotY: number; top: string; sub: string; bg: string }> = [
    { x: -165, z: -98, rotY: 0.3, top: '歡迎光臨 布袋海港觀光區', sub: 'BUDAI HARBOR · FRESH SEAFOOD', bg: '#0369a1' },
    { x: 460, z: -26, rotY: Math.PI, top: '布袋市區 172 商圈', sub: 'SHOPS · GARAGE · TEMPLE', bg: '#b91c1c' },
    { x: 1032, z: -380, rotY: Math.PI / 2, top: '嘉義布袋 洲南鹽場觀光軸線', sub: 'ZHOUNAN SALT FIELD AHEAD', bg: '#0f766e' },
    { x: 1032, z: 2200, rotY: Math.PI / 2, top: '台南北門 · 南鯤鯓歡迎您', sub: 'TAI-17 COASTAL SCENIC ROUTE', bg: '#7c2d12' },
  ];
  billboardSpecs.forEach((bb) => {
    const bbTex = track(createSignboardTexture(bb.top, bb.sub, bb.bg, '#ffffff', '#fde047', maxAnisotropy));
    const bbMat = track(
      new THREE.MeshStandardMaterial({ map: bbTex, emissiveMap: bbTex, emissive: 0xffffff, emissiveIntensity: 0.28 })
    );
    signEmissiveMats.push(bbMat);
    const bbGroup = new THREE.Group();
    bbGroup.position.set(bb.x, 0, bb.z);
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.36, 7.6, 8)), signalPoleMat);
    pole.position.set(0, 3.8, 0);
    const board = new THREE.Mesh(track(new THREE.BoxGeometry(7.8, 2.8, 0.36)), bbMat);
    board.position.set(0, 8.2, 0);
    board.rotation.y = bb.rotY;
    bbGroup.add(pole, board);
    scene.add(bbGroup);

    knockTargets.push({
      x: bb.x,
      y: 0,
      z: bb.z,
      hitRadius: 0.52,
      state: 'upright',
      elapsedFall: 0,
      timer: 0,
      axisX: 1,
      axisZ: 0,
      parts: [],
      groupObj: bbGroup,
      groupUprightX: bb.x,
      groupUprightY: 0,
      groupUprightZ: bb.z,
      groupUprightRotY: 0,
      dirtyInsts: [],
    });
  });

  // 10B) Taiwanese Roadside Traffic Sign Poles (道路標誌：限速50 / 停車再開 / 兩段式左轉；移除行人標誌)
  const makeRoadsideSignTex = (kind: 'limit50' | 'stop' | 'two_stage_left') => {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 128;
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, 128, 128);
    if (kind === 'limit50') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(64, 64, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#dc2626';
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('50', 64, 67);
    } else if (kind === 'two_stage_left') {
      // Blue circular Taiwanese 機車兩段式左轉 sign
      ctx.fillStyle = '#0369a1';
      ctx.beginPath();
      ctx.arc(64, 64, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      // Right-then-up-left two-stage hook arrows
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(40, 88);
      ctx.lineTo(86, 88);
      ctx.lineTo(86, 42);
      ctx.lineTo(50, 42);
      ctx.stroke();
      // Arrowhead pointing left
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(36, 42);
      ctx.lineTo(54, 31);
      ctx.lineTo(54, 53);
      ctx.closePath();
      ctx.fill();
      // Scooter dot + concise label
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 20px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('兩段左轉', 64, 66);
    } else {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 + Math.PI / 8;
        const px = 64 + Math.cos(ang) * 58;
        const py = 64 + Math.sin(ang) * 58;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 52px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('停', 64, 66);
    }
    const tex = track(new THREE.CanvasTexture(cv));
    tex.anisotropy = Math.min(4, maxAnisotropy);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const trafficSignSpots: Array<{ x: number; z: number; rotY: number; kind: 'limit50' | 'stop' | 'two_stage_left' }> = [];
  let tsSeed = 0;
  for (const span of ROAD_SPANS) {
    const isRural = span.max - span.min > 1800;
    const step = isRural ? 260 : 76;
    const edgeOff = span.width / 2 + 1.05;
    for (let pos = span.min + 34; pos <= span.max - 34; pos += step) {
      tsSeed++;
      const side = tsSeed % 2 === 0 ? 1 : -1;
      const sx = span.axis === 'ns' ? span.coord + side * edgeOff : pos;
      const sz = span.axis === 'ns' ? pos : span.coord + side * edgeOff;
      if (!isPropClear(sx, sz, 0.5)) continue;
      if (lampSpecs.some((ls) => Math.hypot(ls.x - sx, ls.z - sz) < 6)) continue;
      const rotY =
        span.axis === 'ns'
          ? side > 0
            ? 0
            : Math.PI
          : side > 0
            ? -Math.PI / 2
            : Math.PI / 2;
      // Former 'ped' signs converted to 'limit50'
      const kind: 'limit50' | 'stop' = tsSeed % 3 === 2 ? 'stop' : 'limit50';
      trafficSignSpots.push({ x: sx, z: sz, rotY, kind });
    }
  }

  // Helper checking whether a leg exists at an intersection
  const hasRoadLeg = (ix: number, iz: number, axis: 'ns' | 'ew', dir: -1 | 1): boolean => {
    const probeX = axis === 'ns' ? ix : ix + dir * 20;
    const probeZ = axis === 'ew' ? iz : iz + dir * 20;
    if (isWaterAt(probeX, probeZ)) return false;
    for (const span of ROAD_SPANS) {
      if (span.axis !== axis) continue;
      if (axis === 'ns' && Math.abs(span.coord - ix) < 3 && probeZ >= span.min && probeZ <= span.max) return true;
      if (axis === 'ew' && Math.abs(span.coord - iz) < 3 && probeX >= span.min && probeX <= span.max) return true;
    }
    return false;
  };

  // Add 兩段式左轉 signs upstream of intersection stop lines & collect crosswalk 停止線 + 機車停等區
  const stopLineMatrices: THREE.Matrix4[] = [];
  const scooterBoxMatrices: THREE.Matrix4[] = [];
  validIntersections.forEach((inter) => {
    const nsHalf = inter.nsLanes === 4 ? ROAD_WIDTH_4LANE * 0.5 : ROAD_WIDTH_2LANE * 0.5;
    const ewHalf = inter.ewLanes === 4 ? ROAD_WIDTH_4LANE * 0.5 : ROAD_WIDTH_2LANE * 0.5;
    const nsApproachW = inter.nsLanes === 4 ? ROAD_WIDTH_4LANE * 0.5 - MEDIAN_WIDTH * 0.5 - 0.35 : ROAD_WIDTH_2LANE * 0.5 - 0.35;
    const ewApproachW = inter.ewLanes === 4 ? ROAD_WIDTH_4LANE * 0.5 - MEDIAN_WIDTH * 0.5 - 0.35 : ROAD_WIDTH_2LANE * 0.5 - 0.35;
    const nsCenterOff = inter.nsLanes === 4 ? MEDIAN_WIDTH * 0.5 + nsApproachW * 0.5 : nsApproachW * 0.5;
    const ewCenterOff = inter.ewLanes === 4 ? MEDIAN_WIDTH * 0.5 + ewApproachW * 0.5 : ewApproachW * 0.5;

    // 4 intersection approach legs:
    // +Z (Northbound right lane +X facing -Z -> crosswalk at inter.z + inter.d/2)
    // -Z (Southbound right lane -X facing +Z -> crosswalk at inter.z - inter.d/2)
    // -X (Eastbound right lane +Z facing +X -> crosswalk at inter.x - inter.w/2)
    // +X (Westbound right lane -Z facing -X -> crosswalk at inter.x + inter.w/2)
    const approaches: Array<{
      legAxis: 'ns' | 'ew';
      legDir: -1 | 1;
      bx: number;
      bz: number;
      sx: number;
      sz: number;
      boxRotY: number;
      approachW: number;
      signX: number;
      signZ: number;
      signRotY: number;
    }> = [
      {
        legAxis: 'ns',
        legDir: 1,
        bx: inter.x + nsCenterOff,
        bz: inter.z + inter.d * 0.5 + 3.0,
        sx: inter.x + nsCenterOff,
        sz: inter.z + inter.d * 0.5 + 1.0,
        boxRotY: 0,
        approachW: nsApproachW,
        signX: inter.x + nsHalf + 1.15,
        signZ: inter.z + inter.d * 0.5 + 8.5,
        signRotY: 0,
      },
      {
        legAxis: 'ns',
        legDir: -1,
        bx: inter.x - nsCenterOff,
        bz: inter.z - inter.d * 0.5 - 3.0,
        sx: inter.x - nsCenterOff,
        sz: inter.z - inter.d * 0.5 - 1.0,
        boxRotY: Math.PI,
        approachW: nsApproachW,
        signX: inter.x - nsHalf - 1.15,
        signZ: inter.z - inter.d * 0.5 - 8.5,
        signRotY: Math.PI,
      },
      {
        legAxis: 'ew',
        legDir: -1,
        bx: inter.x - inter.w * 0.5 - 3.0,
        bz: inter.z + ewCenterOff,
        sx: inter.x - inter.w * 0.5 - 1.0,
        sz: inter.z + ewCenterOff,
        boxRotY: Math.PI / 2,
        approachW: ewApproachW,
        signX: inter.x - inter.w * 0.5 - 8.5,
        signZ: inter.z + ewHalf + 1.15,
        signRotY: -Math.PI / 2,
      },
      {
        legAxis: 'ew',
        legDir: 1,
        bx: inter.x + inter.w * 0.5 + 3.0,
        bz: inter.z - ewCenterOff,
        sx: inter.x + inter.w * 0.5 + 1.0,
        sz: inter.z - ewCenterOff,
        boxRotY: -Math.PI / 2,
        approachW: ewApproachW,
        signX: inter.x + inter.w * 0.5 + 8.5,
        signZ: inter.z - ewHalf - 1.15,
        signRotY: Math.PI / 2,
      },
    ];

    approaches.forEach((ap) => {
      if (!hasRoadLeg(inter.x, inter.z, ap.legAxis, ap.legDir)) return;
      // White Stop Line (停止線) right before crosswalk + rear bound of Scooter Waiting Box
      dummy.position.set(ap.sx, 0.074, ap.sz);
      dummy.rotation.set(0, ap.boxRotY, 0);
      dummy.scale.set(ap.approachW, 1, 1);
      dummy.updateMatrix();
      stopLineMatrices.push(dummy.matrix.clone());

      // Scooter Waiting Area Box (機車停等區) right behind crosswalk
      dummy.position.set(ap.bx, 0.075, ap.bz);
      dummy.rotation.set(0, ap.boxRotY, 0);
      dummy.scale.set(ap.approachW - 0.35, 1, 3.2);
      dummy.updateMatrix();
      scooterBoxMatrices.push(dummy.matrix.clone());

      // Two-Stage Left Turn (兩段式左轉) sign upstream before intersection
      if (!inter.isInterchange && !isWaterAt(ap.signX, ap.signZ) && Math.abs(ap.signX - HWY61_X) > 25) {
        trafficSignSpots.push({ x: ap.signX, z: ap.signZ, rotY: ap.signRotY, kind: 'two_stage_left' });
      }
    });
  });

  // Render Stop Lines & Scooter Waiting Boxes in 2 instanced draw calls
  if (stopLineMatrices.length > 0) {
    const slGeo = track(new THREE.PlaneGeometry(1, 0.44));
    slGeo.rotateX(-Math.PI / 2);
    const slMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    const slInst = new THREE.InstancedMesh(slGeo, slMat, stopLineMatrices.length);
    stopLineMatrices.forEach((m, i) => slInst.setMatrixAt(i, m));
    slInst.instanceMatrix.needsUpdate = true;
    slInst.computeBoundingSphere();
    scene.add(slInst);
  }
  if (scooterBoxMatrices.length > 0) {
    const sbCv = document.createElement('canvas');
    sbCv.width = 256;
    sbCv.height = 128;
    const sbCtx = sbCv.getContext('2d')!;
    sbCtx.clearRect(0, 0, 256, 128);
    sbCtx.strokeStyle = '#f8fafc';
    sbCtx.lineWidth = 10;
    sbCtx.strokeRect(8, 8, 240, 112);
    sbCtx.fillStyle = 'rgba(248,250,252,0.12)';
    sbCtx.fillRect(14, 14, 228, 100);
    sbCtx.fillStyle = '#f8fafc';
    sbCtx.font = 'bold 34px "Noto Sans TC", sans-serif';
    sbCtx.textAlign = 'center';
    sbCtx.textBaseline = 'middle';
    sbCtx.fillText('機車停等區', 128, 66);
    const sbTex = track(new THREE.CanvasTexture(sbCv));
    sbTex.colorSpace = THREE.SRGBColorSpace;
    sbTex.anisotropy = Math.min(4, maxAnisotropy);
    const sbGeo = track(new THREE.PlaneGeometry(1, 1));
    sbGeo.rotateX(-Math.PI / 2);
    const sbMat = track(
      new THREE.MeshBasicMaterial({
        map: sbTex,
        transparent: true,
        alphaTest: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    const sbInst = new THREE.InstancedMesh(sbGeo, sbMat, scooterBoxMatrices.length);
    scooterBoxMatrices.forEach((m, i) => sbInst.setMatrixAt(i, m));
    sbInst.instanceMatrix.needsUpdate = true;
    sbInst.computeBoundingSphere();
    scene.add(sbInst);
  }

  if (trafficSignSpots.length > 0) {
    const rsPostGeo = track(new THREE.CylinderGeometry(0.055, 0.068, 2.75, 8));
    rsPostGeo.translate(0, 1.375, 0);
    const rsCollarGeo = track(new THREE.CylinderGeometry(0.072, 0.084, 0.72, 8));
    rsCollarGeo.translate(0, 0.36, 0);
    const rsPlateGeo = track(new THREE.BoxGeometry(0.76, 0.76, 0.045));
    rsPlateGeo.translate(0, 2.52, 0);

    const rsPostInst = new THREE.InstancedMesh(rsPostGeo, signalPoleMat, trafficSignSpots.length);
    const rsCollarInst = new THREE.InstancedMesh(rsCollarGeo, lampBaseReflectMat, trafficSignSpots.length);
    const rsLimitInst = new THREE.InstancedMesh(
      rsPlateGeo,
      track(
        new THREE.MeshStandardMaterial({
          map: makeRoadsideSignTex('limit50'),
          roughness: 0.4,
          transparent: true,
          alphaTest: 0.2,
        })
      ),
      Math.max(1, trafficSignSpots.filter((s) => s.kind === 'limit50').length)
    );
    const rsTwoStageInst = new THREE.InstancedMesh(
      rsPlateGeo,
      track(
        new THREE.MeshStandardMaterial({
          map: makeRoadsideSignTex('two_stage_left'),
          roughness: 0.4,
          transparent: true,
          alphaTest: 0.2,
        })
      ),
      Math.max(1, trafficSignSpots.filter((s) => s.kind === 'two_stage_left').length)
    );
    const rsStopInst = new THREE.InstancedMesh(
      rsPlateGeo,
      track(
        new THREE.MeshStandardMaterial({
          map: makeRoadsideSignTex('stop'),
          roughness: 0.4,
          transparent: true,
          alphaTest: 0.2,
        })
      ),
      Math.max(1, trafficSignSpots.filter((s) => s.kind === 'stop').length)
    );

    let iLim = 0;
    let iTwo = 0;
    let iStop = 0;
    trafficSignSpots.forEach((ts, idx) => {
      dummy.position.set(ts.x, 0, ts.z);
      dummy.rotation.set(0, ts.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      const upMat = dummy.matrix.clone();
      rsPostInst.setMatrixAt(idx, upMat);
      rsCollarInst.setMatrixAt(idx, upMat);

      let plateInst = rsLimitInst;
      let plateIdx = 0;
      if (ts.kind === 'limit50') {
        plateInst = rsLimitInst;
        plateIdx = iLim++;
      } else if (ts.kind === 'two_stage_left') {
        plateInst = rsTwoStageInst;
        plateIdx = iTwo++;
      } else {
        plateInst = rsStopInst;
        plateIdx = iStop++;
      }
      plateInst.setMatrixAt(plateIdx, upMat);

      knockTargets.push({
        x: ts.x,
        y: 0,
        z: ts.z,
        hitRadius: 0.38,
        state: 'upright',
        elapsedFall: 0,
        timer: 0,
        axisX: 1,
        axisZ: 0,
        parts: [
          { inst: rsPostInst, idx, upright: upMat },
          { inst: rsCollarInst, idx, upright: upMat },
          { inst: plateInst, idx: plateIdx, upright: upMat },
        ],
        dirtyInsts: [rsPostInst, rsCollarInst, plateInst],
      });
    });

    [rsPostInst, rsCollarInst, rsLimitInst, rsTwoStageInst, rsStopInst].forEach((inst) => {
      inst.frustumCulled = false;
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    });
  }

  // Pre-allocated ground debris pool for >=100 km/h signal hits (燈箱 + 燈罩 + 三色燈鏡片散落地面)
  const SIGNAL_DEBRIS_SLOTS = 18;
  const debrisHousingGeo = track(new THREE.BoxGeometry(1.15, 0.42, 0.48));
  const debrisVisorGeo = track(new THREE.BoxGeometry(0.42, 0.24, 0.32));
  const debrisLensGeo = track(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10));
  const debrisHousingInst = new THREE.InstancedMesh(debrisHousingGeo, signalHousingMat, SIGNAL_DEBRIS_SLOTS);
  const debrisVisorInst = new THREE.InstancedMesh(debrisVisorGeo, signalTrimMat, SIGNAL_DEBRIS_SLOTS * 2);
  const debrisRedInst = new THREE.InstancedMesh(debrisLensGeo, redLightMat, SIGNAL_DEBRIS_SLOTS);
  const debrisYellowInst = new THREE.InstancedMesh(debrisLensGeo, yellowLightMat, SIGNAL_DEBRIS_SLOTS);
  const debrisGreenInst = new THREE.InstancedMesh(debrisLensGeo, greenLightMat, SIGNAL_DEBRIS_SLOTS);
  const debrisInsts = [debrisHousingInst, debrisVisorInst, debrisRedInst, debrisYellowInst, debrisGreenInst];
  debrisInsts.forEach((inst) => {
    inst.frustumCulled = false;
    for (let i = 0; i < inst.count; i++) inst.setMatrixAt(i, _kdZeroMat);
    inst.instanceMatrix.needsUpdate = true;
    scene.add(inst);
  });
  let nextDebrisSlot = 0;

  const setDebrisVisible = (slot: number, cx: number, cy: number, cz: number, dirX: number, dirZ: number, show: boolean) => {
    if (!show) {
      debrisHousingInst.setMatrixAt(slot, _kdZeroMat);
      debrisVisorInst.setMatrixAt(slot * 2, _kdZeroMat);
      debrisVisorInst.setMatrixAt(slot * 2 + 1, _kdZeroMat);
      debrisRedInst.setMatrixAt(slot, _kdZeroMat);
      debrisYellowInst.setMatrixAt(slot, _kdZeroMat);
      debrisGreenInst.setMatrixAt(slot, _kdZeroMat);
    } else {
      dummy.position.set(cx + dirX * 1.4, cy + 0.21, cz + dirZ * 1.4);
      dummy.rotation.set(0.28, slot * 0.7, 0.18);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      debrisHousingInst.setMatrixAt(slot, dummy.matrix);

      dummy.position.set(cx + dirX * 2.6 + 0.75, cy + 0.12, cz + dirZ * 2.6 - 0.55);
      dummy.rotation.set(0.4, slot * 1.3 + 0.5, 0.9);
      dummy.updateMatrix();
      debrisVisorInst.setMatrixAt(slot * 2, dummy.matrix);

      dummy.position.set(cx + dirX * 1.9 - 0.9, cy + 0.12, cz + dirZ * 1.9 + 0.85);
      dummy.rotation.set(-0.35, slot * 1.9, 1.15);
      dummy.updateMatrix();
      debrisVisorInst.setMatrixAt(slot * 2 + 1, dummy.matrix);

      dummy.position.set(cx + dirX * 3.1 - 0.4, cy + 0.05, cz + dirZ * 3.1 + 0.35);
      dummy.rotation.set(0.08, 0.2, 0.05);
      dummy.updateMatrix();
      debrisRedInst.setMatrixAt(slot, dummy.matrix);

      dummy.position.set(cx + dirX * 2.3 + 0.45, cy + 0.05, cz + dirZ * 2.3 + 1.15);
      dummy.rotation.set(-0.06, 0.8, 0.04);
      dummy.updateMatrix();
      debrisYellowInst.setMatrixAt(slot, dummy.matrix);

      dummy.position.set(cx + dirX * 3.4 + 0.8, cy + 0.05, cz + dirZ * 3.4 - 0.3);
      dummy.rotation.set(0.05, 1.4, -0.07);
      dummy.updateMatrix();
      debrisGreenInst.setMatrixAt(slot, dummy.matrix);
    }
    debrisInsts.forEach((inst) => _kdDirtyInsts.add(inst));
  };

  // Rigid-body tilt transform around pivot point (bx, by, bz)
  const writeTiltedMatrix = (
    inst: THREE.InstancedMesh,
    idx: number,
    bx: number,
    by: number,
    bz: number,
    ax: number,
    az: number,
    tilt: number,
    upright: THREE.Matrix4
  ) => {
    _kdAxisVec.set(ax, 0, az);
    _kdTiltQuat.setFromAxisAngle(_kdAxisVec, tilt);
    _kdPivotMat.makeTranslation(bx, by, bz);
    _kdInvPivotMat.makeTranslation(-bx, -by, -bz);
    _kdRotMat.makeRotationFromQuaternion(_kdTiltQuat);
    _kdFinalMat.multiplyMatrices(_kdPivotMat, _kdRotMat);
    _kdFinalMat.multiply(_kdInvPivotMat);
    _kdFinalMat.multiply(upright);
    inst.setMatrixAt(idx, _kdFinalMat);
  };

  const applyTargetPose = (kt: KnockTarget, tilt: number) => {
    if (kt.highSpeedBroken && kt.mastParts && kt.armParts) {
      if (tilt <= 0.0001) {
        for (const part of kt.mastParts) part.inst.setMatrixAt(part.idx, part.upright);
        for (const part of kt.armParts) part.inst.setMatrixAt(part.idx, part.upright);
      } else {
        // Pole mast bends partially while the top cantilever joint snaps & drops down!
        const mastTilt = Math.min(0.28, tilt * 0.2);
        for (const part of kt.mastParts) {
          writeTiltedMatrix(part.inst, part.idx, kt.x, kt.y, kt.z, kt.axisX, kt.axisZ, mastTilt, part.upright);
        }
        const jx = kt.armJointX ?? kt.x;
        const jy = kt.armJointY ?? kt.y + 6.15;
        const jz = kt.armJointZ ?? kt.z;
        const armSnapAngle = Math.min(1.38, tilt * 1.05);
        for (const part of kt.armParts) {
          // Signal arm and road sign hang down from snapped joint; housing/visored head scattered on pavement
          if (part.inst === sigArmInst || part.inst === roadSignInst) {
            writeTiltedMatrix(part.inst, part.idx, jx, jy, jz, kt.axisX, kt.axisZ, armSnapAngle, part.upright);
          } else {
            part.inst.setMatrixAt(part.idx, _kdZeroMat);
          }
        }
      }
    } else {
      for (const part of kt.parts) {
        if (tilt <= 0.0001) {
          part.inst.setMatrixAt(part.idx, part.upright);
        } else {
          writeTiltedMatrix(part.inst, part.idx, kt.x, kt.y, kt.z, kt.axisX, kt.axisZ, tilt, part.upright);
        }
      }
    }
    for (const inst of kt.dirtyInsts) {
      _kdDirtyInsts.add(inst);
    }
    if (kt.groupObj) {
      const ux = kt.groupUprightX ?? kt.x;
      const uy = kt.groupUprightY ?? kt.y;
      const uz = kt.groupUprightZ ?? kt.z;
      const uRot = kt.groupUprightRotY ?? 0;
      _kdUprightQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, uRot);
      if (tilt <= 0.0001) {
        kt.groupObj.position.set(ux, uy, uz);
        kt.groupObj.quaternion.copy(_kdUprightQuat);
      } else {
        _kdAxisVec.set(kt.axisX, 0, kt.axisZ);
        _kdTiltQuat.setFromAxisAngle(_kdAxisVec, tilt);
        _kdOffsetVec.set(ux - kt.x, uy - kt.y, uz - kt.z).applyQuaternion(_kdTiltQuat);
        kt.groupObj.position.set(kt.x + _kdOffsetVec.x, kt.y + _kdOffsetVec.y, kt.z + _kdOffsetVec.z);
        kt.groupObj.quaternion.copy(_kdTiltQuat).multiply(_kdUprightQuat);
      }
    }
  };

  const checkVehicleKnockdown = (
    vx: number,
    vy: number,
    vz: number,
    radius: number,
    velX: number,
    velZ: number
  ): { hits: number; extinguishedLamp: boolean; highSpeedSignalBreak: boolean } => {
    let hits = 0;
    let extinguishedLamp = false;
    let highSpeedSignalBreak = false;
    const vLen = Math.hypot(velX, velZ);
    const speedKmh = vLen * 3.8;
    const vnx = vLen > 0.01 ? velX / vLen : 0;
    const vnz = vLen > 0.01 ? velZ / vLen : 0;

    for (let i = 0; i < knockTargets.length; i++) {
      const kt = knockTargets[i];
      if (kt.state !== 'upright') continue;
      if (kt.groupObj && kt.groupObj.userData.isKnocked) continue;
      const hitReach = radius + kt.hitRadius;
      const dx = kt.x - vx;
      if (dx > hitReach || dx < -hitReach) continue;
      const dz = kt.z - vz;
      if (dz > hitReach || dz < -hitReach) continue;
      if (Math.abs(vy - kt.y) > 2.35) continue;
      const distSq = dx * dx + dz * dz;
      if (distSq > hitReach * hitReach) continue;

      const dist = Math.sqrt(distSq);
      const ax = dist > 0.01 ? dx / dist : 0;
      const az = dist > 0.01 ? dz / dist : 1;
      let dirX = ax * 0.65 + vnx * 0.35;
      let dirZ = az * 0.65 + vnz * 0.35;
      const dLen = Math.hypot(dirX, dirZ);
      if (dLen > 0.01) {
        dirX /= dLen;
        dirZ /= dLen;
      } else {
        dirX = 0;
        dirZ = 1;
      }

      // Rotate around horizontal axis A = (dirZ, 0, -dirX) so +Y tips toward (dirX, 0, dirZ)
      kt.axisX = dirZ;
      kt.axisZ = -dirX;
      kt.state = 'falling';
      kt.elapsedFall = 0;
      kt.timer = 6.0;
      if (kt.groupObj) {
        kt.groupObj.userData.isKnocked = true;
      }
      activeKnockIndices.add(i);
      hits++;

      // >= 100 km/h impact on traffic signal mast: snap cantilever joint & scatter housing + visors + lenses on ground
      if (kt.sigMastIdx !== undefined && speedKmh >= HIGH_SPEED_SIGNAL_BREAK_KMH && kt.armParts) {
        kt.highSpeedBroken = true;
        highSpeedSignalBreak = true;
        const slot = nextDebrisSlot % SIGNAL_DEBRIS_SLOTS;
        nextDebrisSlot++;
        kt.debrisSlotStart = slot;
        _kdDirtyInsts.clear();
        setDebrisVisible(
          slot,
          kt.debrisHeadX ?? kt.x,
          kt.debrisHeadY ?? kt.y,
          kt.debrisHeadZ ?? kt.z,
          dirX,
          dirZ,
          true
        );
        for (const inst of _kdDirtyInsts) {
          inst.instanceMatrix.needsUpdate = true;
        }
      } else {
        kt.highSpeedBroken = false;
      }

      if (kt.lightOffParts) {
        for (const lp of kt.lightOffParts) {
          lp.inst.setMatrixAt(lp.idx, _kdZeroMat);
          lp.inst.instanceMatrix.needsUpdate = true;
        }
        extinguishedLamp = true;
      }
      if (kt.lampHeadIdx !== undefined) {
        lampHeadPositions[kt.lampHeadIdx].off = true;
        extinguishedLamp = true;
      }
      if (kt.sigMastIdx !== undefined) {
        knockActions.extinguishSigMast(kt.sigMastIdx);
      }
      if (kt.pedPostIdx !== undefined) {
        knockActions.extinguishPedPost(kt.pedPostIdx);
      }
    }
    return { hits, extinguishedLamp, highSpeedSignalBreak };
  };

  const updateKnockdowns = (dt: number, signalTime: number) => {
    if (activeKnockIndices.size === 0) return;
    _kdDirtyInsts.clear();
    let anySignalRestored = false;

    for (const idx of activeKnockIndices) {
      const kt = knockTargets[idx];
      kt.timer -= dt;
      if (kt.timer <= 0) {
        // Restore upright after 6 seconds and re-ignite streetlamps & traffic lights
        kt.state = 'upright';
        kt.elapsedFall = 0;
        kt.timer = 0;
        if (kt.groupObj) {
          kt.groupObj.userData.isKnocked = false;
        }
        if (kt.debrisSlotStart !== undefined) {
          setDebrisVisible(kt.debrisSlotStart, 0, 0, 0, 0, 1, false);
          kt.debrisSlotStart = undefined;
        }
        applyTargetPose(kt, 0);
        kt.highSpeedBroken = false;
        if (kt.lightOffParts) {
          for (const lp of kt.lightOffParts) {
            lp.inst.setMatrixAt(lp.idx, lp.upright);
            _kdDirtyInsts.add(lp.inst);
          }
        }
        if (kt.lampHeadIdx !== undefined) {
          lampHeadPositions[kt.lampHeadIdx].off = false;
        }
        if (kt.sigMastIdx !== undefined) {
          knockActions.restoreSigMast(kt.sigMastIdx);
          anySignalRestored = true;
        }
        if (kt.pedPostIdx !== undefined) {
          knockActions.restorePedPost(kt.pedPostIdx);
          anySignalRestored = true;
        }
        activeKnockIndices.delete(idx);
        continue;
      }

      if (kt.state === 'falling') {
        kt.elapsedFall += dt;
        const fallDur = kt.highSpeedBroken ? 0.24 : 0.34;
        const bounceDur = 0.14;
        let tilt: number;
        if (kt.elapsedFall < fallDur) {
          const u = kt.elapsedFall / fallDur;
          tilt = 1.49 * u * u;
        } else if (kt.elapsedFall < fallDur + bounceDur) {
          const b = (kt.elapsedFall - fallDur) / bounceDur;
          tilt = 1.49 - Math.sin(b * Math.PI) * 0.075;
        } else {
          tilt = 1.49;
          kt.state = 'down';
        }
        applyTargetPose(kt, tilt);
      }
    }

    for (const inst of _kdDirtyInsts) {
      inst.instanceMatrix.needsUpdate = true;
    }
    if (anySignalRestored) {
      knockActions.flushSignals(signalTime);
    }
  };

  // --- 10. STUNT RAMPS ---
  const rampMat = track(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72, envMapIntensity: 0.25 }));
  ramps.forEach((r) => {
    const rampShape = new THREE.Shape();
    rampShape.moveTo(-r.halfL, 0);
    rampShape.lineTo(r.halfL, 0);
    rampShape.lineTo(r.halfL, r.height);
    rampShape.closePath();

    const geo = track(new THREE.ExtrudeGeometry(rampShape, { depth: r.halfW * 2, bevelEnabled: false }));
    geo.rotateY(Math.PI / 2);
    geo.translate(-r.halfW, 0, 0);
    const mesh = new THREE.Mesh(geo, rampMat);
    mesh.position.set(r.x, 0, r.z);
    mesh.rotation.y = r.yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  // --- 11. 24 HIDDEN GOLDEN OYSTER PACKAGES ---
  const pkgCoords: Array<[number, number]> = [
    [-68, -7],
    [525, -195],
    [126, 42],
    [525, -14],
    [650, 78],
    [-210, -50],
    [-790, -165],
    [-720, -135],
    [-1490, 420],
    [-2420, 495],
    [700, -685],
    [735, -605],
    [1260, -4055],
    [900, -4320],
    [HWY61_X, -2000],
    [HWY61_X, 2400],
    [2215, -18],
    [124, 1480],
    [-1620, 4415],
    [-1480, 5120],
    [1056, 7850],
    [-1375, 10105],
    [-1680, 12120],
    [-1720, 13000],
  ];

  const pkgGoldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      metalness: 0.75,
      roughness: 0.25,
    })
  );
  pkgCoords.forEach(([cx, cz], idx) => {
    const gy = deckHeightAt(cx, cz);
    const g = new THREE.Group();
    const core = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.8, 0)), pkgGoldMat);
    core.position.y = 1.4;
    const ring = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.1, 0.09, 8, 24)),
      track(new THREE.MeshBasicMaterial({ color: 0xfef08a }))
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.14;
    g.add(core, ring);
    g.position.set(cx, gy, cz);
    scene.add(g);
    collectibles.push({ id: idx, x: cx, z: cz, y: gy, mesh: g, collected: false });
  });

  // --- 11B. 10 FLOATING SEA SALVAGE SUPPLY CRATES (海上打撈補給箱) ---
  const seaSalvageCoords: Array<[number, number]> = [
    [-260, -25],
    [-460, -180],
    [-1120, 40],
    [-1620, 120],
    [-2180, 360],
    [-680, 960],
    [-520, 2380],
    [-1480, 4920],
    [-820, 7850],
    [-2050, 11400],
  ];
  const seaSalvageItems: CollectibleItem[] = [];
  const salvageCrateMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75,
      metalness: 0.35,
      roughness: 0.35,
    })
  );
  seaSalvageCoords.forEach(([sx, sz], idx) => {
    const g = new THREE.Group();
    const box = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 1.35, 1.75)), salvageCrateMat);
    box.position.y = 0.25;
    const beacon = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.1, 0.1, 1.4, 8)),
      track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }))
    );
    beacon.position.y = 1.45;
    const halo = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.45, 0.08, 8, 24)),
      track(new THREE.MeshBasicMaterial({ color: 0x7dd3fc }))
    );
    halo.rotation.x = Math.PI / 2;
    g.add(box, beacon, halo);
    g.position.set(sx, -1.05, sz);
    scene.add(g);
    seaSalvageItems.push({ id: idx, x: sx, z: sz, y: -1.05, mesh: g, collected: false });
  });

  // --- 11C. HWY 61 & TAI-17 SPEED TRAP GATES (測速極速挑戰門) ---
  const speedTrapGates: SpeedTrapGate[] = [
    { id: 'trap_hwy61_north', name: '台61線過溝測速門 (目標 >= 130 km/h)', x: HWY61_X, z: -2600, targetKmh: 130, cleared: false },
    { id: 'trap_hwy61_mid', name: '台61線布袋測速門 (目標 >= 145 km/h)', x: HWY61_X, z: 1850, targetKmh: 145, cleared: false },
    { id: 'trap_hwy61_south', name: '台61線北門測速門 (目標 >= 155 km/h)', x: HWY61_X, z: 7600, targetKmh: 155, cleared: false },
    { id: 'trap_tai17', name: '台17線海濱測速門 (目標 >= 115 km/h)', x: 1056, z: 5400, targetKmh: 115, cleared: false },
  ];
  const trapPoleMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.4 }));
  speedTrapGates.forEach((tr) => {
    const baseY = tr.x === HWY61_X ? HWY61_DECK_Y : 0;
    const g = new THREE.Group();
    g.position.set(tr.x, baseY, tr.z);
    const postL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8)), trapPoleMat);
    postL.position.set(-10.5, 3.1, 0);
    const postR = postL.clone();
    postR.position.set(10.5, 3.1, 0);
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(21.4, 0.36, 0.36)), trapPoleMat);
    bar.position.set(0, 6.1, 0);
    g.add(postL, postR, bar);
    scene.add(g);
  });

  // --- 11D. HARBOR FISHING ACTION ZONES (海港釣魚點) ---
  addInteriorAction(bCtx, 'fish_market_pier_fishing', -142, 72, '按 E 在觀光魚市碼頭海釣 (+魚獲收益 $120~240)', 'fishing', 0x0ea5e9);
  addInteriorAction(bCtx, 'haomeili_boardwalk_fishing', -1472, 5120, '按 E 在好美寮潟湖木棧道垂釣 (+紅蟳收益 $160)', 'fishing', 0x14b8a6);

  // --- 12. 8 MISSION TRIGGER RINGS ---
  const missionDefs: Array<{
    id:
      | 'oyster_express'
      | 'salt_smuggler'
      | 'high_heel_stunt'
      | 'haomeili_express'
      | 'campus_courier'
      | 'beimen_salt_run'
      | 'puppet_delivery'
      | 'sea_patrol';
    x: number;
    z: number;
    label: string;
    color: number;
  }> = [
    { id: 'oyster_express', x: -84, z: 16, label: '鮮蚵急速外送任務 (按 E 接取)', color: 0x06b6d4 },
    { id: 'salt_smuggler', x: 560, z: -260, label: '洲南鹽場走私任務 (按 E 接取)', color: 0xf59e0b },
    { id: 'high_heel_stunt', x: -690, z: -105, label: '高跟鞋教堂飛車挑戰 (按 E 接取)', color: 0xec4899 },
    { id: 'haomeili_express', x: 1056, z: 320, label: '台61線南下好美里直送 (按 E 接取)', color: 0x10b981 },
    { id: 'campus_courier', x: 615, z: 115, label: '布袋全區校際教材急件派送 (按 E 接取)', color: 0xa855f7 },
    { id: 'beimen_salt_run', x: 1056, z: 9920, label: '北門井仔腳鹽田急送布袋魚市 (按 E 接取)', color: 0x38bdf8 },
    { id: 'puppet_delivery', x: 340, z: 48, label: '布袋戲偶急送登台 (按 E 接取)', color: 0xf43f5e },
    { id: 'sea_patrol', x: -348, z: -125, label: '海岸快艇巡航任務 (按 E 接取)', color: 0x0ea5e9 },
  ];

  const missionTriggers = missionDefs.map((m) => {
    const ringMesh = new THREE.Mesh(
      track(new THREE.CylinderGeometry(2.8, 2.8, 2.4, 24, 1, true)),
      track(
        new THREE.MeshBasicMaterial({
          color: m.color,
          transparent: true,
          opacity: 0.48,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      )
    );
    ringMesh.position.set(m.x, 1.2, m.z);
    scene.add(ringMesh);
    return { id: m.id, x: m.x, z: m.z, label: m.label, ringMesh };
  });

  BUDAI_BUILDING_FOOTPRINTS.splice(0, BUDAI_BUILDING_FOOTPRINTS.length, ...buildingFootprints);

  // Flush batched townhouses, interior action rings & static structural boxes into InstancedMeshes
  flushTownHouseBatcher(bCtx, townHouseCache, townHouseBatcher);
  flushActionRings(bCtx);

  if (staticBoxEntries.length > 0) {
    const sbBuckets = new Map<
      string,
      { mat: THREE.Material; castShadow: boolean; receiveShadow: boolean; matrices: THREE.Matrix4[] }
    >();
    for (const entry of staticBoxEntries) {
      const key = `${entry.mat.uuid}_${entry.castShadow ? 1 : 0}_${entry.receiveShadow ? 1 : 0}`;
      let bucket = sbBuckets.get(key);
      if (!bucket) {
        bucket = {
          mat: entry.mat,
          castShadow: entry.castShadow,
          receiveShadow: entry.receiveShadow,
          matrices: [],
        };
        sbBuckets.set(key, bucket);
      }
      bucket.matrices.push(entry.matrix);
    }
    for (const b of sbBuckets.values()) {
      const inst = track(new THREE.InstancedMesh(sharedUnitBoxGeo, b.mat, b.matrices.length));
      for (let i = 0; i < b.matrices.length; i++) {
        inst.setMatrixAt(i, b.matrices[i]);
      }
      inst.castShadow = b.castShadow;
      inst.receiveShadow = b.receiveShadow;
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    }
  }

  if (!isMobileProfile && !isSoftwareGl) {
    upgradeWorldMaterialsWithPolyHaven(
      {
        roadMaterials: [sharedRoadMat, road4LaneMat, rampLaneMat, narrowAlleyMat, interMat, hwyRoadMat, bridgeDeckMat],
        concreteMaterials: [quayMat, hwy61DeckMat],
        woodMaterials: [boardwalkMat],
      },
      maxAnisotropy,
      disposables
    );
  }

  const dispose = () => {
    for (let i = scene.children.length - 1; i >= 0; i--) {
      const child = scene.children[i];
      if (!initialSceneChildren.has(child)) {
        scene.remove(child);
      }
    }
    scene.traverse((obj) => {
      if ((obj as THREE.InstancedMesh).isInstancedMesh) {
        (obj as THREE.InstancedMesh).dispose();
      }
    });
    for (const d of disposables) {
      d.dispose();
    }
    disposables.length = 0;
  };

  return {
    colliders,
    ramps,
    collectibles,
    seaSalvageItems,
    speedTrapGates,
    boats,
    windTurbineRotors,
    paddleWheels,
    interiorZones,
    interiorActions,
    interiorCullGroups,
    buildingFootprints,
    schoolCampuses: BUDAI_SCHOOL_CAMPUSES,
    studentSpawnSpecs,
    streetLampGlowMats,
    lampHeadPositions,
    lampGroundGlowMat,
    lampConesInst,
    signEmissiveMats,
    facadeMaterials,
    roadMaterials: [sharedRoadMat, road4LaneMat, rampLaneMat, narrowAlleyMat, interMat, hwyRoadMat, bridgeDeckMat],
    waterMaterial,
    waterNormalTex,
    waterUniforms,
    groundHeightAt,
    isWaterAt,
    isShallowWadingAt,
    updateSignals,
    updatePaddleWheels,
    checkVehicleKnockdown,
    updateKnockdowns,
    getDistrictAt,
    dispose,
    sprayZone: { x: 525, z: 120, radius: 6.2 },
    fuelZone: { x: 1018, z: 58.5, radius: 5.5 },
    missionTriggers,
    landmarks: BUDAI_LANDMARKS,
    roadAvenuesX: ROAD_AVENUES_X,
    roadStreetsZ: ROAD_STREETS_Z,
    disposables,
  };
}
