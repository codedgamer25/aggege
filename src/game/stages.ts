import { StageDefinition } from './types';

/**
 * Seamless Open-World Agege, Lagos, Nigeria Quarantine Map (2160 x 1920).
 * Divided into 5 freely explorable, interconnected Lagos districts:
 * 1. PEN CINEMA JUNCTION (South-West): Iconic roundabout, Lagos yellow-black curbs, stalled Danfo buses & Keke Napeps
 * 2. AGEGE MOTOR PARK (South-East): Danfo garage yard, corrugated barricades, biohazard fuel spills & supply crates
 * 3. OJA OBA MARKET (Center): Tight Hunter-Assassin stealth alleys between zinc-roofed Lagos market stalls
 * 4. AGEGE RAIL CROSSING (North-West): Real railway tracks, stalled commuter railcar & toxic containment drums
 * 5. CAPITOL COMPOUND (North-East): Crumbling red-brick Lagos residential compounds guarded by Heavy Brutes
 */

function createAgegeOpenWorld(mode: 'day' | 'escalation'): StageDefinition {
  const isHard = mode === 'escalation';

  const baseObstacles: StageDefinition['obstacles'] = [
    // Outer Quarantine Perimeter Brick Walls (2160 x 1920)
    { id: 'ag-top', kind: 'brick_wall', x: 16, y: 16, w: 2128, h: 36, blocksVision: true, seed: 10 },
    { id: 'ag-bot', kind: 'brick_wall', x: 16, y: 1868, w: 2128, h: 36, blocksVision: true, seed: 11 },
    { id: 'ag-left', kind: 'brick_wall', x: 16, y: 16, w: 36, h: 1888, blocksVision: true, seed: 12 },
    { id: 'ag-right', kind: 'brick_wall', x: 2108, y: 16, w: 36, h: 1888, blocksVision: true, seed: 13 },

    // =========================================================================
    // DISTRICT 1 (SOUTH-WEST): PEN CINEMA JUNCTION & ROUNDABOUT
    // =========================================================================
    // Central Pen Cinema Roundabout monument island
    { id: 'pc-island', kind: 'roundabout_island', x: 372, y: 1362, w: 116, h: 116, blocksVision: true, seed: 101, label: 'PEN CINEMA' },
    // Iconic abandoned yellow Lagos Danfo buses & Keke Napeps around the junction
    { id: 'pc-danfo-1', kind: 'danfo', x: 112, y: 1510, w: 148, h: 72, blocksVision: true, seed: 102, angle: -0.18 },
    { id: 'pc-danfo-2', kind: 'danfo', x: 562, y: 1200, w: 148, h: 72, blocksVision: true, seed: 103, angle: 0.24 },
    { id: 'pc-keke-1', kind: 'keke', x: 214, y: 1264, w: 72, h: 48, blocksVision: true, seed: 104, angle: 0.35 },
    { id: 'pc-keke-2', kind: 'keke', x: 640, y: 1606, w: 72, h: 48, blocksVision: true, seed: 105, angle: -0.4 },
    // Roadside shops framing Pen Cinema
    { id: 'pc-shop-1', kind: 'market_stall', x: 76, y: 1684, w: 210, h: 112, blocksVision: true, seed: 106, label: 'PEN CINEMA PLAZA', accentColor: '#8d533c' },
    { id: 'pc-shop-2', kind: 'market_stall', x: 76, y: 1070, w: 170, h: 106, blocksVision: true, seed: 107, label: 'AGEGE PHARMACY', accentColor: '#5e7682' },
    // Supply crates near spawn for immediate stealth cover
    { id: 'pc-crate-1', kind: 'crate', x: 320, y: 1660, w: 64, h: 64, blocksVision: true, seed: 108 },
    { id: 'pc-crate-2', kind: 'crate', x: 390, y: 1660, w: 64, h: 64, blocksVision: true, seed: 109 },
    { id: 'pc-wall-1', kind: 'corrugated_wall', x: 540, y: 1730, w: 210, h: 32, blocksVision: true, seed: 110 },

    // =========================================================================
    // DISTRICT 2 (SOUTH-EAST): AGEGE MOTOR PARK & MECHANIC VILLAGE
    // =========================================================================
    { id: 'mp-wall-top', kind: 'brick_wall', x: 1280, y: 1170, w: 290, h: 34, blocksVision: true, seed: 201 },
    { id: 'mp-fence-top', kind: 'corrugated_wall', x: 1690, y: 1170, w: 340, h: 34, blocksVision: true, seed: 202 },
    { id: 'mp-wall-left', kind: 'brick_wall', x: 1280, y: 1204, w: 34, h: 256, blocksVision: true, seed: 203 },
    { id: 'mp-wall-bot', kind: 'corrugated_wall', x: 1280, y: 1610, w: 260, h: 32, blocksVision: true, seed: 204 },
    // Parked Danfo fleet in the Motor Park
    { id: 'mp-danfo-1', kind: 'danfo', x: 1410, y: 1310, w: 152, h: 74, blocksVision: true, seed: 205, angle: 0.08 },
    { id: 'mp-danfo-2', kind: 'danfo', x: 1760, y: 1330, w: 152, h: 74, blocksVision: true, seed: 206, angle: -0.14 },
    { id: 'mp-danfo-3', kind: 'danfo', x: 1680, y: 1680, w: 152, h: 74, blocksVision: true, seed: 207, angle: 0.16 },
    { id: 'mp-car-1', kind: 'car', x: 1930, y: 1510, w: 132, h: 78, blocksVision: true, seed: 208, angle: 0.42 },
    { id: 'mp-shop-1', kind: 'market_stall', x: 1380, y: 1710, w: 210, h: 108, blocksVision: true, seed: 209, label: 'AUTO SPARES', accentColor: '#7a523c' },
    { id: 'mp-crate-1', kind: 'crate', x: 1620, y: 1476, w: 66, h: 66, blocksVision: true, seed: 210 },
    { id: 'mp-crate-2', kind: 'crate', x: 1692, y: 1476, w: 66, h: 66, blocksVision: true, seed: 211 },
    { id: 'mp-keke-1', kind: 'keke', x: 1106, y: 1520, w: 72, h: 48, blocksVision: true, seed: 212, angle: -0.25 },

    // =========================================================================
    // DISTRICT 3 (CENTER): OJA OBA / AGEGE MAIN MARKET (Stealth Labyrinth!)
    // =========================================================================
    { id: 'mk-stall-1', kind: 'market_stall', x: 640, y: 740, w: 186, h: 102, blocksVision: true, seed: 301, label: 'MAMA PUT', accentColor: '#8d533c' },
    { id: 'mk-stall-2', kind: 'market_stall', x: 960, y: 720, w: 196, h: 106, blocksVision: true, seed: 302, label: 'AGEGE MARKET', accentColor: '#667a84' },
    { id: 'mk-stall-3', kind: 'market_stall', x: 1290, y: 740, w: 184, h: 102, blocksVision: true, seed: 303, label: 'PROVISIONS', accentColor: '#84593e' },
    { id: 'mk-stall-4', kind: 'market_stall', x: 650, y: 970, w: 176, h: 98, blocksVision: true, seed: 304, label: 'BARBER SHOP', accentColor: '#5e7361' },
    { id: 'mk-stall-5', kind: 'market_stall', x: 1090, y: 970, w: 188, h: 98, blocksVision: true, seed: 305, label: 'PHONE REPAIR', accentColor: '#7c533c' },
    // Crates & corrugated stalls forming crisp stealth sightline breaks
    { id: 'mk-crate-1', kind: 'crate', x: 874, y: 888, w: 64, h: 64, blocksVision: true, seed: 306 },
    { id: 'mk-crate-2', kind: 'crate', x: 944, y: 888, w: 64, h: 64, blocksVision: true, seed: 307 },
    { id: 'mk-crate-3', kind: 'crate', x: 1356, y: 960, w: 64, h: 64, blocksVision: true, seed: 308 },
    { id: 'mk-fence-1', kind: 'corrugated_wall', x: 430, y: 854, w: 140, h: 32, blocksVision: true, seed: 309 },
    { id: 'mk-car-1', kind: 'car', x: 934, y: 1290, w: 146, h: 78, blocksVision: true, seed: 310, angle: 0.15 },

    // =========================================================================
    // DISTRICT 4 (NORTH-WEST): DOPEMU ROAD & AGEGE RAILWAY CROSSING
    // =========================================================================
    // Abandoned stalled commuter railcar on the Agege Railway Line!
    { id: 'rw-train-1', kind: 'railcar', x: 140, y: 310, w: 320, h: 94, blocksVision: true, seed: 401, label: 'NRC LAGOS' },
    { id: 'rw-train-2', kind: 'railcar', x: 560, y: 310, w: 280, h: 94, blocksVision: true, seed: 402, label: 'AGEGE LINE' },
    // Railway depot walls & cargo crates
    { id: 'rw-wall-1', kind: 'brick_wall', x: 112, y: 550, w: 240, h: 34, blocksVision: true, seed: 403 },
    { id: 'rw-fence-1', kind: 'corrugated_wall', x: 470, y: 550, w: 210, h: 34, blocksVision: true, seed: 404 },
    { id: 'rw-crate-1', kind: 'crate', x: 148, y: 138, w: 66, h: 66, blocksVision: true, seed: 405 },
    { id: 'rw-crate-2', kind: 'crate', x: 220, y: 138, w: 66, h: 66, blocksVision: true, seed: 406 },
    { id: 'rw-shop-1', kind: 'market_stall', x: 590, y: 104, w: 196, h: 98, blocksVision: true, seed: 407, label: 'RAIL STATION', accentColor: '#6b7880' },
    { id: 'rw-danfo-1', kind: 'danfo', x: 162, y: 740, w: 148, h: 72, blocksVision: true, seed: 408, angle: -0.22 },
    { id: 'rw-car-1', kind: 'car', x: 890, y: 454, w: 136, h: 78, blocksVision: true, seed: 409, angle: 0.3 },

    // =========================================================================
    // DISTRICT 5 (NORTH-EAST): CAPITOL ROAD QUARANTINE COMPOUND
    // =========================================================================
    // Crumbling brick Lagos residential compound walls with breach entrances
    { id: 'cp-wall-n', kind: 'brick_wall', x: 1310, y: 108, w: 320, h: 36, blocksVision: true, seed: 501 },
    { id: 'cp-wall-n2', kind: 'brick_wall', x: 1750, y: 108, w: 290, h: 36, blocksVision: true, seed: 502 },
    { id: 'cp-wall-w', kind: 'brick_wall', x: 1310, y: 144, w: 34, h: 256, blocksVision: true, seed: 503 },
    { id: 'cp-wall-s', kind: 'brick_wall', x: 1310, y: 530, w: 240, h: 34, blocksVision: true, seed: 504 },
    { id: 'cp-fence-s', kind: 'corrugated_wall', x: 1670, y: 530, w: 370, h: 34, blocksVision: true, seed: 505 },
    { id: 'cp-wall-mid', kind: 'brick_wall', x: 1650, y: 246, w: 34, h: 186, blocksVision: true, seed: 506 },
    // Compound crates & wrecked vehicles
    { id: 'cp-crate-1', kind: 'crate', x: 1440, y: 230, w: 66, h: 66, blocksVision: true, seed: 507 },
    { id: 'cp-crate-2', kind: 'crate', x: 1440, y: 302, w: 66, h: 66, blocksVision: true, seed: 508 },
    { id: 'cp-crate-3', kind: 'crate', x: 1820, y: 370, w: 66, h: 66, blocksVision: true, seed: 509 },
    { id: 'cp-car-1', kind: 'car', x: 1860, y: 188, w: 140, h: 80, blocksVision: true, seed: 510, angle: -0.28 },
    { id: 'cp-stall-1', kind: 'market_stall', x: 1710, y: 740, w: 224, h: 108, blocksVision: true, seed: 511, label: 'CAPITOL STORES', accentColor: '#83513c' },
    { id: 'cp-keke-1', kind: 'keke', x: 1560, y: 890, w: 72, h: 48, blocksVision: true, seed: 512, angle: 0.45 },
  ];

  const zombies: StageDefinition['zombies'] = [
    // =========================================================================
    // DISTRICT 1: PEN CINEMA JUNCTION (12 zombies — dense roundabout & Danfo streets!)
    // =========================================================================
    { archetype: 'shambler', districtId: 'pen_cinema', waypoints: [{ x: 256, y: 1420 }, { x: 256, y: 1210 }], initialAngle: -Math.PI / 2 },
    { archetype: 'shambler', districtId: 'pen_cinema', waypoints: [{ x: 560, y: 1450 }, { x: 560, y: 1620 }], initialAngle: Math.PI / 2 },
    { archetype: 'sweeper', districtId: 'pen_cinema', waypoints: [{ x: 430, y: 1244 }], initialAngle: -Math.PI / 2, sweepArc: 0.65 },
    { archetype: isHard ? 'runner' : 'shambler', districtId: 'pen_cinema', waypoints: [{ x: 780, y: 1420 }, { x: 780, y: 1680 }], initialAngle: Math.PI / 2 },
    { archetype: 'shambler', districtId: 'pen_cinema', waypoints: [{ x: 148, y: 1380 }, { x: 240, y: 1380 }], initialAngle: 0 },
    { archetype: 'runner', districtId: 'pen_cinema', waypoints: [{ x: 640, y: 1380 }, { x: 860, y: 1380 }], initialAngle: 0 },
    { archetype: 'shambler', districtId: 'pen_cinema', waypoints: [{ x: 860, y: 1520 }, { x: 740, y: 1520 }], initialAngle: Math.PI },
    { archetype: 'shambler', districtId: 'pen_cinema', waypoints: [{ x: 960, y: 1620 }, { x: 960, y: 1790 }], initialAngle: Math.PI / 2 },
    { archetype: 'runner', districtId: 'pen_cinema', waypoints: [{ x: 350, y: 1180 }, { x: 520, y: 1180 }], initialAngle: 0 },
    { archetype: 'shambler', districtId: 'pen_cinema', waypoints: [{ x: 780, y: 1210 }, { x: 960, y: 1210 }], initialAngle: 0 },
    { archetype: 'brute', districtId: 'pen_cinema', waypoints: [{ x: 870, y: 1740 }, { x: 790, y: 1740 }], initialAngle: Math.PI },
    { archetype: 'shambler', districtId: 'pen_cinema', waypoints: [{ x: 320, y: 1090 }, { x: 480, y: 1090 }], initialAngle: 0 },

    // =========================================================================
    // DISTRICT 2: OJA OBA / AGEGE MAIN MARKET (15 zombies swarming the market stalls!)
    // =========================================================================
    { archetype: 'shambler', districtId: 'agege_market', waypoints: [{ x: 620, y: 904 }, { x: 820, y: 904 }], initialAngle: 0 },
    { archetype: 'runner', districtId: 'agege_market', waypoints: [{ x: 1054, y: 880 }, { x: 1230, y: 880 }, { x: 1230, y: 676 }, { x: 886, y: 676 }], initialAngle: 0 },
    { archetype: 'sweeper', districtId: 'agege_market', waypoints: [{ x: 960, y: 1056 }], initialAngle: Math.PI / 2, sweepArc: 0.72 },
    { archetype: 'shambler', districtId: 'agege_market', waypoints: [{ x: 556, y: 1050 }, { x: 556, y: 740 }], initialAngle: -Math.PI / 2 },
    { archetype: 'brute', districtId: 'agege_market', waypoints: [{ x: 1490, y: 920 }, { x: 1490, y: 720 }], initialAngle: -Math.PI / 2 },
    { archetype: 'shambler', districtId: 'agege_market', waypoints: [{ x: 660, y: 664 }, { x: 860, y: 664 }], initialAngle: 0 },
    { archetype: 'shambler', districtId: 'agege_market', waypoints: [{ x: 886, y: 790 }, { x: 886, y: 690 }], initialAngle: -Math.PI / 2 },
    { archetype: 'runner', districtId: 'agege_market', waypoints: [{ x: 1200, y: 880 }, { x: 1380, y: 880 }], initialAngle: 0 },
    { archetype: 'shambler', districtId: 'agege_market', waypoints: [{ x: 1120, y: 650 }, { x: 1360, y: 650 }], initialAngle: 0 },
    { archetype: 'shambler', districtId: 'agege_market', waypoints: [{ x: 740, y: 1110 }, { x: 980, y: 1110 }], initialAngle: 0 },
    { archetype: 'runner', districtId: 'agege_market', waypoints: [{ x: 1160, y: 1120 }, { x: 1440, y: 1120 }], initialAngle: 0 },
    { archetype: 'shambler', districtId: 'agege_market', waypoints: [{ x: 1320, y: 1068 }, { x: 1480, y: 1068 }], initialAngle: 0 },
    { archetype: 'sweeper', districtId: 'agege_market', waypoints: [{ x: 1216, y: 790 }], initialAngle: Math.PI, sweepArc: 0.7 },
    { archetype: 'shambler', districtId: 'agege_market', waypoints: [{ x: 580, y: 920 }, { x: 580, y: 1080 }], initialAngle: Math.PI / 2 },
    { archetype: 'brute', districtId: 'agege_market', waypoints: [{ x: 1020, y: 1020 }, { x: 890, y: 1020 }], initialAngle: Math.PI },

    // =========================================================================
    // DISTRICT 3: AGEGE MOTOR PARK (13 zombies patrolling the Danfo yard!)
    // =========================================================================
    { archetype: 'shambler', districtId: 'motor_park', waypoints: [{ x: 1380, y: 1510 }, { x: 1560, y: 1510 }], initialAngle: 0 },
    { archetype: 'runner', districtId: 'motor_park', waypoints: [{ x: 1640, y: 1270 }, { x: 1960, y: 1270 }, { x: 1960, y: 1440 }], initialAngle: 0 },
    { archetype: 'brute', districtId: 'motor_park', waypoints: [{ x: 1830, y: 1580 }, { x: 1600, y: 1580 }], initialAngle: Math.PI },
    { archetype: 'sweeper', districtId: 'motor_park', waypoints: [{ x: 1920, y: 1740 }], initialAngle: Math.PI, sweepArc: 0.65 },
    { archetype: 'shambler', districtId: 'motor_park', waypoints: [{ x: 1160, y: 1340 }, { x: 1160, y: 1460 }], initialAngle: Math.PI / 2 },
    { archetype: 'runner', districtId: 'motor_park', waypoints: [{ x: 1160, y: 1660 }, { x: 1320, y: 1660 }], initialAngle: 0 },
    { archetype: 'shambler', districtId: 'motor_park', waypoints: [{ x: 1420, y: 1430 }, { x: 1680, y: 1430 }], initialAngle: 0 },
    { archetype: 'shambler', districtId: 'motor_park', waypoints: [{ x: 1630, y: 1350 }, { x: 1710, y: 1350 }], initialAngle: 0 },
    { archetype: 'runner', districtId: 'motor_park', waypoints: [{ x: 1810, y: 1450 }, { x: 1810, y: 1620 }], initialAngle: Math.PI / 2 },
    { archetype: 'shambler', districtId: 'motor_park', waypoints: [{ x: 1960, y: 1650 }, { x: 1960, y: 1810 }], initialAngle: Math.PI / 2 },
    { archetype: 'shambler', districtId: 'motor_park', waypoints: [{ x: 1640, y: 1800 }, { x: 1860, y: 1800 }], initialAngle: 0 },
    { archetype: 'brute', districtId: 'motor_park', waypoints: [{ x: 1220, y: 1760 }, { x: 1320, y: 1760 }], initialAngle: 0 },
    { archetype: 'shambler', districtId: 'motor_park', waypoints: [{ x: 1470, y: 1250 }, { x: 1610, y: 1250 }], initialAngle: 0 },

    // =========================================================================
    // DISTRICT 4: AGEGE RAIL CROSSING (11 zombies along the tracks & railcars!)
    // =========================================================================
    { archetype: 'shambler', districtId: 'rail_crossing', waypoints: [{ x: 140, y: 472 }, { x: 760, y: 472 }], initialAngle: 0 },
    { archetype: 'runner', districtId: 'rail_crossing', waypoints: [{ x: 260, y: 248 }, { x: 840, y: 248 }], initialAngle: 0 },
    { archetype: 'sweeper', districtId: 'rail_crossing', waypoints: [{ x: 508, y: 356 }], initialAngle: Math.PI / 2, sweepArc: 0.6 },
    { archetype: 'brute', districtId: 'rail_crossing', waypoints: [{ x: 400, y: 650 }, { x: 180, y: 650 }], initialAngle: Math.PI },
    { archetype: 'shambler', districtId: 'rail_crossing', waypoints: [{ x: 340, y: 140 }, { x: 520, y: 140 }], initialAngle: 0 },
    { archetype: 'runner', districtId: 'rail_crossing', waypoints: [{ x: 900, y: 160 }, { x: 900, y: 360 }], initialAngle: Math.PI / 2 },
    { archetype: 'shambler', districtId: 'rail_crossing', waypoints: [{ x: 1020, y: 220 }, { x: 1020, y: 400 }], initialAngle: Math.PI / 2 },
    { archetype: 'shambler', districtId: 'rail_crossing', waypoints: [{ x: 760, y: 580 }, { x: 960, y: 580 }], initialAngle: 0 },
    { archetype: 'runner', districtId: 'rail_crossing', waypoints: [{ x: 380, y: 472 }, { x: 380, y: 630 }], initialAngle: Math.PI / 2 },
    { archetype: 'shambler', districtId: 'rail_crossing', waypoints: [{ x: 140, y: 650 }, { x: 140, y: 860 }], initialAngle: Math.PI / 2 },
    { archetype: 'shambler', districtId: 'rail_crossing', waypoints: [{ x: 370, y: 780 }, { x: 370, y: 980 }], initialAngle: Math.PI / 2 },

    // =========================================================================
    // DISTRICT 5: CAPITOL ROAD COMPOUND (11 zombies + Heavy Brutes!)
    // =========================================================================
    { archetype: 'brute', districtId: 'capitol_compound', waypoints: [{ x: 1560, y: 360 }, { x: 1560, y: 204 }], initialAngle: -Math.PI / 2 },
    { archetype: 'runner', districtId: 'capitol_compound', waypoints: [{ x: 1756, y: 280 }, { x: 1756, y: 468 }, { x: 1970, y: 468 }], initialAngle: Math.PI / 2 },
    { archetype: 'sweeper', districtId: 'capitol_compound', waypoints: [{ x: 1612, y: 590 }], initialAngle: Math.PI / 2, sweepArc: 0.68 },
    { archetype: 'brute', districtId: 'capitol_compound', waypoints: [{ x: 1940, y: 640 }, { x: 1720, y: 640 }], initialAngle: Math.PI },
    { archetype: 'shambler', districtId: 'capitol_compound', waypoints: [{ x: 1390, y: 440 }, { x: 1560, y: 440 }], initialAngle: 0 },
    { archetype: 'runner', districtId: 'capitol_compound', waypoints: [{ x: 1730, y: 190 }, { x: 1810, y: 190 }], initialAngle: 0 },
    { archetype: 'shambler', districtId: 'capitol_compound', waypoints: [{ x: 1970, y: 310 }, { x: 1970, y: 460 }], initialAngle: Math.PI / 2 },
    { archetype: 'shambler', districtId: 'capitol_compound', waypoints: [{ x: 1160, y: 200 }, { x: 1160, y: 440 }], initialAngle: Math.PI / 2 },
    { archetype: 'runner', districtId: 'capitol_compound', waypoints: [{ x: 1200, y: 630 }, { x: 1500, y: 630 }], initialAngle: 0 },
    { archetype: 'shambler', districtId: 'capitol_compound', waypoints: [{ x: 1610, y: 740 }, { x: 1610, y: 840 }], initialAngle: Math.PI / 2 },
    { archetype: 'brute', districtId: 'capitol_compound', waypoints: [{ x: 1990, y: 760 }, { x: 1990, y: 980 }], initialAngle: Math.PI / 2 },
  ];

  // Wave 2: Agege Nightfall adds 20 EXTRA horde reinforcements (82 total zombies!)
  if (isHard) {
    zombies.push(
      { archetype: 'runner', districtId: 'pen_cinema', waypoints: [{ x: 180, y: 1450 }, { x: 300, y: 1450 }], initialAngle: 0 },
      { archetype: 'brute', districtId: 'pen_cinema', waypoints: [{ x: 640, y: 1450 }, { x: 860, y: 1450 }], initialAngle: 0 },
      { archetype: 'runner', districtId: 'pen_cinema', waypoints: [{ x: 480, y: 1120 }, { x: 480, y: 1260 }], initialAngle: Math.PI / 2 },
      { archetype: 'shambler', districtId: 'pen_cinema', waypoints: [{ x: 960, y: 1450 }, { x: 1050, y: 1450 }], initialAngle: 0 },
      { archetype: 'runner', districtId: 'agege_market', waypoints: [{ x: 660, y: 880 }, { x: 820, y: 880 }], initialAngle: 0 },
      { archetype: 'brute', districtId: 'agege_market', waypoints: [{ x: 1240, y: 720 }, { x: 1240, y: 920 }], initialAngle: Math.PI / 2 },
      { archetype: 'runner', districtId: 'agege_market', waypoints: [{ x: 980, y: 650 }, { x: 1180, y: 650 }], initialAngle: 0 },
      { archetype: 'shambler', districtId: 'agege_market', waypoints: [{ x: 1550, y: 1020 }, { x: 1740, y: 1020 }], initialAngle: 0 },
      { archetype: 'runner', districtId: 'motor_park', waypoints: [{ x: 1400, y: 1250 }, { x: 1580, y: 1250 }], initialAngle: 0 },
      { archetype: 'brute', districtId: 'motor_park', waypoints: [{ x: 1810, y: 1480 }, { x: 1900, y: 1480 }], initialAngle: 0 },
      { archetype: 'runner', districtId: 'motor_park', waypoints: [{ x: 1360, y: 1560 }, { x: 1560, y: 1560 }], initialAngle: 0 },
      { archetype: 'shambler', districtId: 'motor_park', waypoints: [{ x: 1990, y: 1360 }, { x: 1990, y: 1450 }], initialAngle: Math.PI / 2 },
      { archetype: 'runner', districtId: 'rail_crossing', waypoints: [{ x: 160, y: 248 }, { x: 520, y: 248 }], initialAngle: 0 },
      { archetype: 'brute', districtId: 'rail_crossing', waypoints: [{ x: 660, y: 472 }, { x: 840, y: 472 }], initialAngle: 0 },
      { archetype: 'runner', districtId: 'rail_crossing', waypoints: [{ x: 960, y: 260 }, { x: 960, y: 400 }], initialAngle: Math.PI / 2 },
      { archetype: 'shambler', districtId: 'rail_crossing', waypoints: [{ x: 460, y: 650 }, { x: 660, y: 650 }], initialAngle: 0 },
      { archetype: 'runner', districtId: 'capitol_compound', waypoints: [{ x: 1400, y: 380 }, { x: 1580, y: 380 }], initialAngle: 0 },
      { archetype: 'brute', districtId: 'capitol_compound', waypoints: [{ x: 1756, y: 450 }, { x: 1940, y: 450 }], initialAngle: 0 },
      { archetype: 'runner', districtId: 'capitol_compound', waypoints: [{ x: 1620, y: 650 }, { x: 1860, y: 650 }], initialAngle: 0 },
      { archetype: 'brute', districtId: 'capitol_compound', waypoints: [{ x: 1820, y: 950 }, { x: 1980, y: 950 }], initialAngle: 0 }
    );
  }

  return {
    id: isHard ? 2 : 1,
    code: isHard ? 'WAVE 2' : 'OPEN WORLD',
    name: isHard ? 'AGEGE NIGHTFALL' : 'AGEGE, LAGOS',
    subtitle: isHard
      ? 'Massive zombie hordes have overrun every Agege district.'
      : 'Freely roam Agege, Lagos — clear zombie hordes by stealth or gunfire.',
    width: 2160,
    height: 1920,
    tileSize: 24,
    // Spawn on clear wide apron just south of Pen Cinema Roundabout facing north!
    playerSpawn: { x: 430, y: 1764 },
    roads: [
      // Agege Motor Road (main North-South avenue through Pen Cinema & Rail Crossing)
      { x: 320, y: 52, w: 220, h: 1816, orientation: 'v', name: 'AGEGE MOTOR RD' },
      // Ipaja / Capitol East-West Highway crossing Pen Cinema Roundabout to Motor Park
      { x: 52, y: 1320, w: 2056, h: 200, orientation: 'h', name: 'OLD ABEOKUTA RD' },
      // Market Spine Road (North-South separating Market from Capitol/Motor Park)
      { x: 1080, y: 52, w: 168, h: 1816, orientation: 'v', name: 'CAPITOL ROAD' },
      // Northern Dopemu Road parallel to Railway
      { x: 52, y: 596, w: 2056, h: 112, orientation: 'h', name: 'DOPEMU ROAD' },
    ],
    roundabouts: [
      {
        x: 430,
        y: 1420,
        outerRadius: 158,
        innerRadius: 68,
        label: 'PEN CINEMA JUNCTION',
      },
    ],
    railways: [
      // Real Agege Lagos Railway Track running across northern sector
      { y: 356, x1: 52, x2: 1260 },
    ],
    districts: [
      { id: 'pen_cinema', name: 'PEN CINEMA', x: 0, y: 1120, w: 1080, h: 800 },
      { id: 'motor_park', name: 'AGEGE MOTOR PARK', x: 1080, y: 1120, w: 1080, h: 800 },
      { id: 'agege_market', name: 'AGEGE MAIN MARKET', x: 480, y: 600, w: 1140, h: 520 },
      { id: 'rail_crossing', name: 'AGEGE RAIL LINE', x: 0, y: 0, w: 1160, h: 600 },
      { id: 'capitol_compound', name: 'CAPITOL COMPOUND', x: 1160, y: 0, w: 1000, h: 660 },
    ],
    obstacles: baseObstacles,
    barrels: [
      // Pen Cinema toxic spill
      {
        x: 116,
        y: 1236,
        tipped: false,
        angle: 0,
      },
      {
        x: 158,
        y: 1254,
        tipped: true,
        angle: 0.48,
        puddle: { offsetX: 22, offsetY: 26, rx: 46, ry: 28, seed: 601 },
      },
      // Market alley spill
      {
        x: 846,
        y: 774,
        tipped: true,
        angle: 2.2,
        puddle: { offsetX: -26, offsetY: 20, rx: 38, ry: 24, seed: 602 },
      },
      // Motor Park oil & biohazard dump
      {
        x: 1352,
        y: 1246,
        tipped: false,
        angle: 0,
      },
      {
        x: 1396,
        y: 1264,
        tipped: true,
        angle: 0.52,
        puddle: { offsetX: 24, offsetY: 22, rx: 48, ry: 28, seed: 603 },
      },
      {
        x: 1998,
        y: 1300,
        tipped: true,
        angle: 2.45,
        puddle: { offsetX: -28, offsetY: 18, rx: 36, ry: 22, seed: 604 },
      },
      // Railway Crossing toxic drums
      {
        x: 92,
        y: 198,
        tipped: false,
        angle: 0,
      },
      {
        x: 132,
        y: 228,
        tipped: true,
        angle: 0.65,
        puddle: { offsetX: 26, offsetY: 24, rx: 50, ry: 28, seed: 605 },
      },
      // Capitol Compound containment breach
      {
        x: 1384,
        y: 186,
        tipped: true,
        angle: 0.4,
        puddle: { offsetX: 26, offsetY: 24, rx: 44, ry: 26, seed: 606 },
      },
      {
        x: 1992,
        y: 356,
        tipped: false,
        angle: 0,
        puddle: { offsetX: -28, offsetY: 24, rx: 36, ry: 22, seed: 607 },
      },
    ],
    vines: [
      {
        x: 52,
        y: 920,
        points: [
          { x: 52, y: 880 },
          { x: 70, y: 938 },
          { x: 56, y: 992 },
          { x: 74, y: 1044 },
        ],
        seed: 701,
      },
      {
        x: 1310,
        y: 220,
        points: [
          { x: 1310, y: 170 },
          { x: 1328, y: 230 },
          { x: 1312, y: 292 },
          { x: 1330, y: 356 },
        ],
        seed: 702,
      },
      {
        x: 2108,
        y: 980,
        points: [
          { x: 2108, y: 920 },
          { x: 2088, y: 982 },
          { x: 2104, y: 1046 },
          { x: 2086, y: 1110 },
        ],
        seed: 703,
      },
      {
        x: 1420,
        y: 108,
        points: [
          { x: 1380, y: 108 },
          { x: 1432, y: 128 },
          { x: 1484, y: 112 },
          { x: 1538, y: 134 },
        ],
        seed: 704,
      },
      {
        x: 1280,
        y: 1260,
        points: [
          { x: 1280, y: 1230 },
          { x: 1296, y: 1290 },
          { x: 1282, y: 1354 },
        ],
        seed: 705,
      },
    ],
    debris: [
      { kind: 'plank', x: 266, y: 1624, angle: 0.6, scale: 1.0, seed: 801 },
      { kind: 'rubble', x: 528, y: 1650, angle: 0.3, scale: 1.0, seed: 802 },
      { kind: 'bloodstain', x: 690, y: 1364, angle: 0.4, scale: 1.2, seed: 803 },
      { kind: 'crack', x: 420, y: 1140, angle: 0.1, scale: 1.3, seed: 804 },
      { kind: 'manhole', x: 430, y: 1600, angle: 0, scale: 1.0, seed: 805 },
      { kind: 'manhole', x: 1164, y: 1420, angle: 0, scale: 1.0, seed: 806 },
      { kind: 'manhole', x: 1164, y: 652, angle: 0, scale: 1.0, seed: 807 },
      { kind: 'rubble', x: 960, y: 856, angle: 0.8, scale: 1.0, seed: 808 },
      { kind: 'plank', x: 1230, y: 1068, angle: -0.5, scale: 1.0, seed: 809 },
      { kind: 'bloodstain', x: 1544, y: 1440, angle: 1.3, scale: 1.15, seed: 810 },
      { kind: 'crack', x: 1650, y: 1244, angle: 0.7, scale: 1.2, seed: 811 },
      { kind: 'rubble', x: 378, y: 500, angle: 0.5, scale: 1.1, seed: 812 },
      { kind: 'bloodstain', x: 504, y: 244, angle: 0.9, scale: 1.1, seed: 813 },
      { kind: 'plank', x: 1520, y: 444, angle: 0.4, scale: 1.0, seed: 814 },
      { kind: 'bloodstain', x: 1796, y: 318, angle: 2.0, scale: 1.25, seed: 815 },
      { kind: 'crack', x: 1880, y: 688, angle: 0.3, scale: 1.2, seed: 816 },
    ],
    zombies,
  };
}

export const STAGES: StageDefinition[] = [
  createAgegeOpenWorld('day'),
  createAgegeOpenWorld('escalation'),
];
