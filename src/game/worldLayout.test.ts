import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANCHOR_LAT,
  ANCHOR_LNG,
  ANCHOR_WORLD_X,
  ANCHOR_WORLD_Z,
  BUDAI_FISHPONDS,
  BUDAI_LANDMARKS,
  BUDAI_NARROW_ROADS,
  BUDAI_PADDY_FIELDS,
  BUDAI_SCHOOL_CAMPUSES,
  BUDAI_SMALL_STREAMS,
  computeHwy61DeckOrRampHeight,
  createInitialMultiplayerState,
  evaluatePedestrianSignal,
  evaluateTrafficSignal,
  getAllSignalIntersections,
  getFourLaneMedianSegments,
  getFourLaneNoScooterMarkings,
  getInterchangeSignalJunctions,
  getIntersectionAxisSignalMode,
  getIntersectionPedestrianSignals,
  getRoadIntersections,
  HWY61_DECK_Y,
  HWY61_INTERCHANGES,
  HWY61_RAMP_WIDTH,
  HWY61_RAMPS,
  HWY61_X,
  isOnFourLaneMedian,
  isWaterPure,
  latLngToWorld,
  MEDIAN_TIRE_HEIGHT,
  NARROW_ROAD_WIDTH,
  resolveDenseNeighborhoodBuildings,
  resolveRoadEdgeBuildingPlacements,
  ROAD_EDGE_SCOOTER_SETBACK,
  ROAD_SPANS,
  TAIWAN_STREET_CAR_VARIANTS,
  TRAFFIC_SIGNAL_CYCLE_SEC,
  transitionBackToSingleplayer,
  transitionToRoomConnected,
  WORLD_BOUNDS,
  worldToLatLng,
} from './worldLayout.ts';

describe('Real-World Budai Map Scale & Coordinates', () => {
  it('roundtrips geographic coordinates accurately at 1u = 1m', () => {
    const anchor = worldToLatLng(ANCHOR_WORLD_X, ANCHOR_WORLD_Z);
    assert.ok(Math.abs(anchor.lat - ANCHOR_LAT) < 1e-6);
    assert.ok(Math.abs(anchor.lng - ANCHOR_LNG) < 1e-6);

    const back = latLngToWorld(23.3782, 120.1487); // High-Heel Church GPS
    assert.ok(Math.abs(back.x - -793) <= 2);
    assert.ok(Math.abs(back.z - -85) <= 2);
  });

  it('matches real-world township spans across Budai & Beimen', () => {
    const fish = BUDAI_LANDMARKS.find((l) => l.id === 'fish_market')!;
    const church = BUDAI_LANDMARKS.find((l) => l.id === 'high_heel')!;
    const guogou = BUDAI_LANDMARKS.find((l) => l.id === 'guogou_temple')!;
    const haomeili = BUDAI_LANDMARKS.find((l) => l.id === 'haomeili')!;
    const beimen = BUDAI_LANDMARKS.find((l) => l.id === 'beimen_nankunshen')!;

    const dChurch = Math.hypot(church.x - fish.x, church.z - fish.z);
    const dGuogou = Math.hypot(guogou.x - fish.x, guogou.z - fish.z);
    const dHaomeili = Math.hypot(haomeili.x - fish.x, haomeili.z - fish.z);
    const dBeimen = Math.hypot(beimen.x - fish.x, beimen.z - fish.z);

    assert.ok(dChurch >= 680 && dChurch <= 820, `expected church ~740m, got ${dChurch}`);
    assert.ok(dGuogou >= 4000 && dGuogou <= 4500, `expected guogou ~4.2km, got ${dGuogou}`);
    assert.ok(dHaomeili >= 4300 && dHaomeili <= 4900, `expected haomeili ~4.6km, got ${dHaomeili}`);
    assert.ok(dBeimen >= 9800 && dBeimen <= 10600, `expected beimen ~10.2km, got ${dBeimen}`);
    assert.ok(WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ >= 17000);
  });
});

describe('Hwy 61 Single-Lane Ramps on Both Sides (North & South)', () => {
  it('provides 4 single-lane ramps (West/East x North/South) at every interchange', () => {
    assert.equal(HWY61_RAMPS.length, HWY61_INTERCHANGES.length * 4);
    assert.ok(HWY61_RAMP_WIDTH <= 7.0, 'ramp road must be a single narrow strip');

    for (const ic of HWY61_INTERCHANGES) {
      const group = HWY61_RAMPS.filter((r) => r.interchangeId === ic.id);
      assert.equal(group.length, 4);
      const combos = new Set(group.map((r) => `${r.side}_${r.direction}`));
      assert.deepEqual(
        combos,
        new Set(['west_north', 'west_south', 'east_north', 'east_south'])
      );
    }
  });

  it('computes continuous elevation from ground (0m) up to highway deck (11.5m) on both sides', () => {
    const sampleWestNorth = HWY61_RAMPS.find((r) => r.id === 'downtown_wn')!;
    const sampleEastSouth = HWY61_RAMPS.find((r) => r.id === 'downtown_es')!;

    for (const ramp of [sampleWestNorth, sampleEastSouth]) {
      const yGround = computeHwy61DeckOrRampHeight(ramp.x, ramp.zGround, 0);
      const zMid = (ramp.zGround + ramp.zDeck) / 2;
      const yMid = computeHwy61DeckOrRampHeight(ramp.x, zMid, HWY61_DECK_Y * 0.5);
      const yDeck = computeHwy61DeckOrRampHeight(ramp.x, ramp.zDeck, HWY61_DECK_Y);
      const yMerge = computeHwy61DeckOrRampHeight(ramp.x, (ramp.zDeck + ramp.zMergeEnd) / 2, HWY61_DECK_Y);

      assert.ok(yGround !== null && Math.abs(yGround) < 0.1);
      assert.ok(yMid !== null && Math.abs(yMid - HWY61_DECK_Y / 2) < 0.2);
      assert.ok(yDeck !== null && Math.abs(yDeck - HWY61_DECK_Y) < 0.2);
      assert.equal(yMerge, HWY61_DECK_Y);
    }
  });
});

describe('Four-Lane Roads & Central Medians', () => {
  it('breaks central medians cleanly at every intersection', () => {
    const medians = getFourLaneMedianSegments();
    assert.ok(medians.length >= 6);
    const intersections = getRoadIntersections();
    for (const inter of intersections) {
      assert.equal(
        isOnFourLaneMedian(inter.x, inter.z),
        false,
        `Median overlapped intersection at (${inter.x}, ${inter.z})`
      );
    }
  });
});

describe('Road-Edge Building Placement', () => {
  it('places buildings flush along road edges without overlapping roads or schools', () => {
    const houses = resolveRoadEdgeBuildingPlacements([], 160);
    assert.ok(houses.length >= 100);

    assert.ok(ROAD_EDGE_SCOOTER_SETBACK >= 1.5 && ROAD_EDGE_SCOOTER_SETBACK <= 2.3);

    for (const h of houses) {
      // Must sit close to road edge while reserving a scooter parking space (~1.95m)
      const nearRoad = ROAD_SPANS.some((span) => {
        if (span.axis === 'ns') {
          const gap = Math.abs(h.x - span.coord) - (span.width / 2 + h.w / 2);
          return h.z >= span.min && h.z <= span.max && gap >= 1.5 && gap <= 2.4;
        }
        const gap = Math.abs(h.z - span.coord) - (span.width / 2 + h.d / 2);
        return h.x >= span.min && h.x <= span.max && gap >= 1.5 && gap <= 2.4;
      });
      assert.ok(nearRoad, `House at (${h.x}, ${h.z}) is not positioned with scooter space near a road edge`);

      // Must not overlap any school campus
      for (const sc of BUDAI_SCHOOL_CAMPUSES) {
        const overlapX = Math.abs(h.x - sc.x) < h.w / 2 + sc.w / 2;
        const overlapZ = Math.abs(h.z - sc.z) < h.d / 2 + sc.d / 2;
        assert.ok(!(overlapX && overlapZ), `House overlapped school ${sc.id}`);
      }
    }
  });

  it('fills surrounding towns & roads with >= 1100 dense houses clear of roads, water, starter spawn & schools, including Beimen townhouses/sanheyuan and urban apartments', () => {
    const edgeHouses = resolveRoadEdgeBuildingPlacements([], 280);
    const dense = resolveDenseNeighborhoodBuildings(
      edgeHouses.map((e) => ({ x: e.x, z: e.z, w: e.w, d: e.d })),
      1650
    );
    assert.ok(dense.length >= 1100, `expected >= 1100 dense houses, got ${dense.length}`);

    const beimenSanheyuan = [...edgeHouses, ...dense].filter((h) => h.z > 8300 && h.kind === 'sanheyuan');
    const beimenTownhouse = [...edgeHouses, ...dense].filter((h) => h.z > 8300 && h.kind === 'townhouse');
    const urbanApartments = [...edgeHouses, ...dense].filter((h) => h.z < 1000 && h.kind === 'apartment');
    assert.ok(beimenSanheyuan.length >= 15, `expected Beimen sanheyuan >= 15, got ${beimenSanheyuan.length}`);
    assert.ok(beimenTownhouse.length >= 30, `expected Beimen townhouses >= 30, got ${beimenTownhouse.length}`);
    assert.ok(urbanApartments.length >= 40, `expected urban apartments >= 40, got ${urbanApartments.length}`);

    for (const h of dense) {
      // Must stay clear of starter GT car spawn (-96, 12)
      assert.ok(Math.hypot(h.x - -96, h.z - 12) >= 24, 'Dense house too close to starter spawn');

      // Must not overlap any road span
      for (const span of ROAD_SPANS) {
        if (span.axis === 'ns') {
          if (h.z + h.d / 2 > span.min && h.z - h.d / 2 < span.max) {
            assert.ok(
              Math.abs(h.x - span.coord) >= span.width / 2 + h.w / 2 + 1.0,
              `Dense house overlapped N/S road ${span.name} at (${h.x}, ${h.z})`
            );
          }
        } else {
          if (h.x + h.w / 2 > span.min && h.x - h.w / 2 < span.max) {
            assert.ok(
              Math.abs(h.z - span.coord) >= span.width / 2 + h.d / 2 + 1.0,
              `Dense house overlapped E/W road ${span.name} at (${h.x}, ${h.z})`
            );
          }
        }
      }

      // Must not overlap schools
      for (const sc of BUDAI_SCHOOL_CAMPUSES) {
        const overlapX = Math.abs(h.x - sc.x) < h.w / 2 + sc.w / 2 + 2;
        const overlapZ = Math.abs(h.z - sc.z) < h.d / 2 + sc.d / 2 + 2;
        assert.ok(!(overlapX && overlapZ), `Dense house overlapped school ${sc.id}`);
      }
    }
  });
});

describe('Traffic Signal Intersections, Hwy 61 Connectors & Streams/Grasslands', () => {
  it('provides road names and arrow flags on intersections plus all 10 Hwy 61 interchange signal junctions', () => {
    const base = getRoadIntersections();
    const interchanges = getInterchangeSignalJunctions();
    const all = getAllSignalIntersections();
    assert.ok(base.every((i) => i.nsName.length > 0 && i.ewName.length > 0));
    assert.ok(base.some((i) => i.hasArrow));
    assert.equal(interchanges.length, 10);
    assert.equal(all.length, base.length + interchanges.length);

    // Downtown interchange (z=16) must match 4-lane 中山路 / 縣道172線 rather than 2-lane 中山路魚市段
    const downtownWest = interchanges.find((i) => i.z === 16 && i.x < 1608)!;
    assert.equal(downtownWest.ewLanes, 4);
    assert.equal(downtownWest.hasArrow, true);
    assert.equal(getIntersectionAxisSignalMode(downtownWest, 'ew'), 'arrow_4_primary');
    assert.equal(getIntersectionAxisSignalMode(downtownWest, 'ns'), 'arrow_4_cross');

    assert.equal(MEDIAN_TIRE_HEIGHT, 0.64);
    assert.equal(TRAFFIC_SIGNAL_CYCLE_SEC, 48);
  });

  it('implements 48s 3-light signal timing (20s Green -> 4s Yellow -> 24s Red) so cross road turns Green only after Yellow finishes', () => {
    const gStart = evaluateTrafficSignal(0, 'ns', false, 0.5);
    assert.equal(gStart.phaseKind, 'green');
    assert.equal(gStart.greenOn, true);
    assert.equal(gStart.yellowOn, false);
    assert.equal(gStart.redOn, false);
    assert.equal(gStart.allowStraight, true);
    assert.equal(gStart.countdownSec, null);

    const gEnd = evaluateTrafficSignal(0, 'ns', false, 19.8);
    assert.equal(gEnd.phaseKind, 'green');
    assert.equal(gEnd.greenOn, true);

    const yStart = evaluateTrafficSignal(0, 'ns', false, 20.1);
    assert.equal(yStart.phaseKind, 'yellow');
    assert.equal(yStart.yellowOn, true);
    assert.equal(yStart.greenOn, false);
    assert.equal(yStart.redOn, false);
    assert.equal(yStart.countdownSec, null);

    const yEnd = evaluateTrafficSignal(0, 'ns', false, 23.8);
    assert.equal(yEnd.phaseKind, 'yellow');
    assert.equal(yEnd.yellowOn, true);
    // While NS is Yellow, EW must still be Red (not Green!)
    const ewDuringNsYellow = evaluateTrafficSignal(0, 'ew', false, 23.8);
    assert.equal(ewDuringNsYellow.redOn, true);
    assert.equal(ewDuringNsYellow.greenOn, false);

    // Immediately after NS Yellow ends at t=24, EW turns Green and NS turns Red
    const nsRedStart = evaluateTrafficSignal(0, 'ns', false, 24.2);
    const ewGreenStart = evaluateTrafficSignal(0, 'ew', false, 24.2);
    assert.equal(nsRedStart.phaseKind, 'red');
    assert.equal(nsRedStart.redOn, true);
    assert.equal(nsRedStart.countdownSec, 24);
    assert.equal(ewGreenStart.phaseKind, 'green');
    assert.equal(ewGreenStart.greenOn, true);

    const redEnd = evaluateTrafficSignal(0, 'ns', false, 47.5);
    assert.equal(redEnd.phaseKind, 'red');
    assert.equal(redEnd.countdownSec, 1);

    // Ensure NS and EW never have Green+Green or Green+Yellow simultaneously
    for (let t = 0; t < TRAFFIC_SIGNAL_CYCLE_SEC; t += 0.25) {
      const ns = evaluateTrafficSignal(0, 'ns', false, t);
      const ew = evaluateTrafficSignal(0, 'ew', false, t);
      assert.ok(!(ns.greenOn && (ew.greenOn || ew.yellowOn)), `NS Green conflicted with EW at t=${t}`);
      assert.ok(!(ew.greenOn && (ns.greenOn || ns.yellowOn)), `EW Green conflicted with NS at t=${t}`);
    }
  });

  it('implements 4-light signal sequence (20s Green -> 3s Yellow -> 5s Red+LeftArrow -> 20s Red) with safe left-turn permission', () => {
    // 0..20s: Green
    const g = evaluateTrafficSignal(0, 'ns', 'arrow_4_primary', 10);
    assert.equal(g.phaseKind, 'green');
    assert.equal(g.greenOn, true);
    assert.equal(g.redOn, false);
    assert.equal(g.leftArrowOn, false);
    assert.equal(g.allowStraight, true);
    assert.equal(g.allowLeftTurn, true);

    // 20..23s: Yellow (3s)
    const y = evaluateTrafficSignal(0, 'ns', 'arrow_4_primary', 21.5);
    assert.equal(y.phaseKind, 'yellow');
    assert.equal(y.yellowOn, true);
    assert.equal(y.allowStraight, false);
    assert.equal(y.allowLeftTurn, false);

    // 23..28s: Red + Left Arrow (5s) -> left turns allowed, straight stopped, cross street Red
    const la = evaluateTrafficSignal(0, 'ns', 'arrow_4_primary', 25.0);
    const crossDuringLa = evaluateTrafficSignal(0, 'ew', 'arrow_4_cross', 25.0);
    assert.equal(la.phaseKind, 'red_arrow');
    assert.equal(la.redOn, true);
    assert.equal(la.leftArrowOn, true);
    assert.equal(la.allowStraight, false);
    assert.equal(la.allowLeftTurn, true);
    assert.equal(crossDuringLa.redOn, true);

    // 28..48s: Red only (20s) -> arrow OFF, straight & left-turn stopped, cross street gets Green then Yellow
    const rStart = evaluateTrafficSignal(0, 'ns', 'arrow_4_primary', 28.2);
    const crossGreen = evaluateTrafficSignal(0, 'ew', 'arrow_4_cross', 28.2);
    assert.equal(rStart.phaseKind, 'red');
    assert.equal(rStart.redOn, true);
    assert.equal(rStart.leftArrowOn, false);
    assert.equal(rStart.countdownSec, 20);
    assert.equal(rStart.allowStraight, false);
    assert.equal(rStart.allowLeftTurn, false);
    assert.equal(crossGreen.greenOn, true);

    const crossYellow = evaluateTrafficSignal(0, 'ew', 'arrow_4_cross', 46.0);
    assert.equal(crossYellow.yellowOn, true);

    // Exhaustive conflict check across entire 48s cycle
    for (let t = 0; t < TRAFFIC_SIGNAL_CYCLE_SEC; t += 0.25) {
      const p = evaluateTrafficSignal(0, 'ns', 'arrow_4_primary', t);
      const c = evaluateTrafficSignal(0, 'ew', 'arrow_4_cross', t);
      const pActive = p.greenOn || p.yellowOn || p.leftArrowOn;
      const cActive = c.greenOn || c.yellowOn;
      assert.ok(!(pActive && cActive), `4-light primary conflicted with cross at t=${t}`);
    }
  });

  it('syncs pedestrian signal with traffic lights and flashes green during yellow until red', () => {
    // Green traffic -> Pedestrian Green solid ON
    const gSig = evaluateTrafficSignal(0, 'ns', 'standard_3', 5.0);
    const gPed = evaluatePedestrianSignal(gSig, 5.0);
    assert.equal(gPed.greenOn, true);
    assert.equal(gPed.redOn, false);
    assert.equal(gPed.blinking, false);

    // Yellow traffic -> Pedestrian Green blinks ON and OFF until Red
    const ySig = evaluateTrafficSignal(0, 'ns', 'standard_3', 21.0);
    const yPedOn = evaluatePedestrianSignal(ySig, 21.05);
    const yPedOff = evaluatePedestrianSignal(ySig, 21.30);
    assert.equal(yPedOn.redOn, false);
    assert.equal(yPedOn.blinking, true);
    assert.equal(yPedOn.greenOn, true);
    assert.equal(yPedOff.redOn, false);
    assert.equal(yPedOff.blinking, true);
    assert.equal(yPedOff.greenOn, false);

    // Red traffic (including 4-light Red+LeftArrow) -> Pedestrian Red ON
    const rSig = evaluateTrafficSignal(0, 'ns', 'standard_3', 30.0);
    const rPed = evaluatePedestrianSignal(rSig, 30.0);
    assert.equal(rPed.redOn, true);
    assert.equal(rPed.greenOn, false);

    const arrowRedSig = evaluateTrafficSignal(0, 'ns', 'arrow_4_primary', 25.0);
    const arrowRedPed = evaluatePedestrianSignal(arrowRedSig, 25.0);
    assert.equal(arrowRedPed.redOn, true);
    assert.equal(arrowRedPed.greenOn, false);
  });

  it('orients pedestrian signals at intersection corners directly across all 4 zebra crosswalks', () => {
    const placements = getIntersectionPedestrianSignals(
      { x: 100, z: 200, w: 20, d: 13, nsLanes: 4, ewLanes: 2 },
      3
    );
    assert.equal(placements.length, 8);

    // Every signal faces directly across its crosswalk along ±X (for north/south) or ±Z (for east/west)
    const dirVec = (rotY: number) => ({ x: Math.round(Math.sin(rotY)), z: Math.round(Math.cos(rotY)) });
    for (const p of placements) {
      const d = dirVec(p.rotY);
      if (p.crosswalk === 'north' || p.crosswalk === 'south') {
        assert.equal(p.axis, 'ew', 'North/South crosswalks cross N-S road and track ew green phase');
        assert.equal(p.mode, 'arrow_4_cross');
        // Facing vector points across the N-S road back toward intersection center X
        assert.equal(d.x, p.x < 100 ? 1 : -1);
        assert.equal(d.z, 0);
      } else {
        assert.equal(p.axis, 'ns', 'East/West crosswalks cross E-W road and track ns green phase');
        assert.equal(p.mode, 'arrow_4_primary');
        // Facing vector points across the E-W road back toward intersection center Z
        assert.equal(d.z, p.z < 200 ? 1 : -1);
        assert.equal(d.x, 0);
      }
    }
  });

  it('populates sparse countryside areas with dry, non-overlapping fishponds and paddy fields', () => {
    assert.ok(BUDAI_FISHPONDS.length >= 50, `expected >= 50 fishponds, got ${BUDAI_FISHPONDS.length}`);
    assert.ok(BUDAI_PADDY_FIELDS.length >= 40, `expected >= 40 paddy fields, got ${BUDAI_PADDY_FIELDS.length}`);

    const allRuralZones: Array<{ kind: string; cx: number; cz: number; w: number; d: number }> = [
      ...BUDAI_FISHPONDS.map(([cx, cz, w, d]) => ({ kind: 'fishpond', cx, cz, w, d })),
      ...BUDAI_PADDY_FIELDS.map(([cx, cz, w, d]) => ({ kind: 'paddy', cx, cz, w, d })),
    ];

    for (const z of allRuralZones) {
      assert.equal(isWaterPure(z.cx, z.cz), false, `${z.kind} center at (${z.cx}, ${z.cz}) fell on water`);
      assert.ok(Math.abs(z.cx - HWY61_X) >= z.w / 2 + 25, `${z.kind} at (${z.cx}, ${z.cz}) hit Hwy 61`);

      for (const span of ROAD_SPANS) {
        if (span.axis === 'ns') {
          if (z.cz + z.d / 2 > span.min && z.cz - z.d / 2 < span.max) {
            assert.ok(
              Math.abs(z.cx - span.coord) >= z.w / 2 + span.width / 2 + 2,
              `${z.kind} (${z.cx}, ${z.cz}) overlapped N/S road ${span.name}`
            );
          }
        } else {
          if (z.cx + z.w / 2 > span.min && z.cx - z.w / 2 < span.max) {
            assert.ok(
              Math.abs(z.cz - span.coord) >= z.d / 2 + span.width / 2 + 2,
              `${z.kind} (${z.cx}, ${z.cz}) overlapped E/W road ${span.name}`
            );
          }
        }
      }

      for (const st of BUDAI_SMALL_STREAMS) {
        const ox = z.cx + z.w / 2 > st.minX && z.cx - z.w / 2 < st.maxX;
        const oz = z.cz + z.d / 2 > st.minZ && z.cz - z.d / 2 < st.maxZ;
        assert.ok(!(ox && oz), `${z.kind} (${z.cx}, ${z.cz}) overlapped stream ${st.id}`);
      }

      for (const sc of BUDAI_SCHOOL_CAMPUSES) {
        const ox = Math.abs(z.cx - sc.x) < z.w / 2 + sc.w / 2;
        const oz = Math.abs(z.cz - sc.z) < z.d / 2 + sc.d / 2;
        assert.ok(!(ox && oz), `${z.kind} (${z.cx}, ${z.cz}) overlapped school ${sc.id}`);
      }
    }
  });

  it('places yellow 禁行機車 markings on divided 4-lane inner lanes right after intersections', () => {
    const markings = getFourLaneNoScooterMarkings();
    assert.ok(markings.length >= 20, `expected >= 20 4-lane markings, got ${markings.length}`);
    for (const m of markings) {
      assert.equal(isWaterPure(m.x, m.z), false, `marking at (${m.x}, ${m.z}) fell on water`);
      assert.equal(isOnFourLaneMedian(m.x, m.z, 0.2), false, `marking at (${m.x}, ${m.z}) fell on median`);
      if (m.axis === 'ns') {
        assert.ok(m.rotY === 0 || Math.abs(m.rotY - Math.PI) < 1e-6);
      } else {
        assert.ok(Math.abs(Math.abs(m.rotY) - Math.PI / 2) < 1e-6);
      }
    }
  });

  it('keeps narrow single-lane alleys sparse, ~4.8m wide, dry, and clear of buildings and ponds', () => {
    assert.ok(BUDAI_NARROW_ROADS.length >= 3 && BUDAI_NARROW_ROADS.length <= 8);
    assert.ok(NARROW_ROAD_WIDTH >= 4.4 && NARROW_ROAD_WIDTH <= 5.5);
    const edgeHouses = resolveRoadEdgeBuildingPlacements([], 280);
    const denseHouses = resolveDenseNeighborhoodBuildings(
      edgeHouses.map((e) => ({ x: e.x, z: e.z, w: e.w, d: e.d })),
      800
    );
    const allHouses = [...edgeHouses, ...denseHouses];

    for (const nr of BUDAI_NARROW_ROADS) {
      assert.equal(nr.width, NARROW_ROAD_WIDTH);
      const midX = nr.axis === 'ns' ? nr.coord : (nr.min + nr.max) / 2;
      const midZ = nr.axis === 'ns' ? (nr.min + nr.max) / 2 : nr.coord;
      assert.equal(isWaterPure(midX, midZ), false, `narrow road ${nr.id} crossed water`);

      for (const h of allHouses) {
        if (nr.axis === 'ns') {
          if (h.z + h.d / 2 > nr.min && h.z - h.d / 2 < nr.max) {
            assert.ok(Math.abs(h.x - nr.coord) >= h.w / 2 + nr.width / 2, `house blocked ${nr.id}`);
          }
        } else {
          if (h.x + h.w / 2 > nr.min && h.x - h.w / 2 < nr.max) {
            assert.ok(Math.abs(h.z - nr.coord) >= h.d / 2 + nr.width / 2, `house blocked ${nr.id}`);
          }
        }
      }
    }
  });
});

describe('Taiwan Street Car Catalog & Multiplayer Room State', () => {
  it('includes Toyota Altis, Camry and Nissan Sentra, Teana, Tiida across multiple years', () => {
    const brands = new Set(TAIWAN_STREET_CAR_VARIANTS.map((v) => v.id));
    assert.deepEqual(
      brands,
      new Set(['toyota_altis', 'toyota_camry', 'nissan_sentra', 'nissan_teana', 'nissan_tiida'])
    );
    const tiidas = TAIWAN_STREET_CAR_VARIANTS.filter((v) => v.id === 'nissan_tiida');
    assert.ok(tiidas.length >= 2 && tiidas.every((t) => t.bodyStyle === 'hatchback'));
  });

  it('starts strictly in single-player mode and connects only when creating/joining a room', () => {
    const init = createInitialMultiplayerState();
    assert.equal(init.mode, 'singleplayer');
    assert.equal(init.connected, false);
    assert.equal(init.room, '');

    const created = transitionToRoomConnected('Budai Drift 01');
    assert.equal(created.mode, 'multiplayer');
    assert.equal(created.connected, true);
    assert.equal(created.room, 'budaidrift01');

    const left = transitionBackToSingleplayer();
    assert.equal(left.mode, 'singleplayer');
    assert.equal(left.connected, false);
    assert.equal(left.room, '');
  });
});
