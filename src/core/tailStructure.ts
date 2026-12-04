import type { ParametricAircraftConfig, StructuralComponentSpec } from '../types/aircraft';
import { evaluateAirfoilAt } from './airfoilMath';
import { MeshAccumulator } from './meshDataBuilder';

function buildTailAirfoilRibZ(
  acc: MeshAccumulator,
  xLe: number,
  chord: number,
  yCenter: number,
  zCenter: number,
  thickness: number,
  uStart: number,
  uEnd: number,
  samples = 7
): void {
  const upper: [number, number][] = [];
  const lower: [number, number][] = [];
  for (let i = 0; i <= samples; i++) {
    const u = uStart + ((uEnd - uStart) * i) / samples;
    const pt = evaluateAirfoilAt(u, 0.0, 0.4, 0.11);
    const x = xLe - u * chord;
    upper.push([x, yCenter + pt.yUpper * chord]);
    lower.push([x, yCenter + pt.yLower * chord]);
  }
  acc.addAirfoilRibZ(upper, lower, zCenter - thickness * 0.5, zCenter + thickness * 0.5);
}

export function buildTailAndNacelleStructure(
  config: ParametricAircraftConfig
): StructuralComponentSpec[] {
  const components: StructuralComponentSpec[] = [];
  const halfHSpan = config.hStabSpan * 0.5;
  const hStabY = 0.22;
  const hRootChord = 1.48;
  const hTipChord = 0.68;
  const hRootLeX = -4.35;
  const hTipLeX = -4.92;

  const getHChord = (zAbs: number) => {
    const t = Math.min(1, zAbs / halfHSpan);
    return hRootChord + (hTipChord - hRootChord) * t;
  };
  const getHLeX = (zAbs: number) => {
    const t = Math.min(1, zAbs / halfHSpan);
    return hRootLeX + (hTipLeX - hRootLeX) * t;
  };

  // =========================================================
  // C. HORIZONTAL STABILIZER & ELEVATOR
  // =========================================================
  const hMainSparAcc = new MeshAccumulator();
  const hAftSparAcc = new MeshAccumulator();
  const hRibsAcc = new MeshAccumulator();
  const hStringersAcc = new MeshAccumulator();
  const elevSparAcc = new MeshAccumulator();
  const elevRibsAcc = new MeshAccumulator();
  const elevTrimAcc = new MeshAccumulator();
  const hSkinAcc = new MeshAccumulator();

  for (const sign of [-1, 1] as const) {
    const z0 = 0.16 * sign;
    const z1 = (halfHSpan - 0.1) * sign;

    // Main spar (~28% chord)
    const xM0 = getHLeX(0.16) - getHChord(0.16) * 0.28;
    const xM1 = getHLeX(halfHSpan - 0.1) - getHChord(halfHSpan - 0.1) * 0.28;
    hMainSparAcc.addSegmentHexahedron([xM0, hStabY, z0], [xM1, hStabY, z1], 0.028, 0.068);

    // Aft spar (~64% chord)
    const xA0 = getHLeX(0.16) - getHChord(0.16) * 0.64;
    const xA1 = getHLeX(halfHSpan - 0.1) - getHChord(halfHSpan - 0.1) * 0.64;
    hAftSparAcc.addSegmentHexahedron([xA0, hStabY, z0], [xA1, hStabY, z1], 0.024, 0.056);

    // Stabilizer ribs
    for (let r = 0; r < config.hStabRibCount; r++) {
      const za = 0.22 + ((halfHSpan - 0.16 - 0.22) * r) / Math.max(1, config.hStabRibCount - 1);
      buildTailAirfoilRibZ(
        hRibsAcc,
        getHLeX(za),
        getHChord(za),
        hStabY,
        za * sign,
        0.02,
        0.02,
        0.63
      );
    }

    // Stabilizer stringers (upper/lower + LE)
    for (const u of [0.03, 0.46]) {
      const p0X = getHLeX(0.16) - getHChord(0.16) * u;
      const p1X = getHLeX(halfHSpan - 0.14) - getHChord(halfHSpan - 0.14) * u;
      const offY = u < 0.1 ? 0 : 0.042;
      hStringersAcc.addSegmentHexahedron(
        [p0X, hStabY + offY, z0],
        [p1X, hStabY + offY * 0.6, z1],
        0.011,
        0.011
      );
      if (offY > 0) {
        hStringersAcc.addSegmentHexahedron(
          [p0X, hStabY - offY, z0],
          [p1X, hStabY - offY * 0.6, z1],
          0.011,
          0.011
        );
      }
    }

    // Elevator Spar & Ribs (aft of 68% chord)
    const xE0 = getHLeX(0.24) - getHChord(0.24) * 0.68;
    const xE1 = getHLeX(halfHSpan - 0.18) - getHChord(halfHSpan - 0.18) * 0.68;
    elevSparAcc.addSegmentHexahedron([xE0, hStabY, 0.24 * sign], [xE1, hStabY, (halfHSpan - 0.18) * sign], 0.02, 0.038);

    for (let r = 0; r < config.elevatorRibCount; r++) {
      const za = 0.30 + ((halfHSpan - 0.22 - 0.30) * r) / Math.max(1, config.elevatorRibCount - 1);
      buildTailAirfoilRibZ(
        elevRibsAcc,
        getHLeX(za),
        getHChord(za),
        hStabY,
        za * sign,
        0.016,
        0.69,
        0.99,
        5
      );
    }

    // Elevator Trim Tab
    const tz0 = 0.55 * sign;
    const tz1 = 1.25 * sign;
    const tx0 = getHLeX(0.55) - getHChord(0.55) * 0.98;
    const tx1 = getHLeX(1.25) - getHChord(1.25) * 0.98;
    elevTrimAcc.addHexahedron(
      [tx0 + 0.06, hStabY + 0.01, Math.min(tz0, tz1)],
      [tx0 - 0.08, hStabY + 0.004, Math.min(tz0, tz1)],
      [tx0 - 0.08, hStabY - 0.004, Math.min(tz0, tz1)],
      [tx0 + 0.06, hStabY - 0.01, Math.min(tz0, tz1)],
      [tx1 + 0.06, hStabY + 0.01, Math.max(tz0, tz1)],
      [tx1 - 0.08, hStabY + 0.004, Math.max(tz0, tz1)],
      [tx1 - 0.08, hStabY - 0.004, Math.max(tz0, tz1)],
      [tx1 + 0.06, hStabY - 0.01, Math.max(tz0, tz1)]
    );

    // Optional Horizontal Stabilizer Skin (Starboard & Port outer envelope)
    const segs = 8;
    for (let i = 0; i < segs; i++) {
      const za0 = 0.16 + ((halfHSpan - 0.12 - 0.16) * i) / segs;
      const za1 = 0.16 + ((halfHSpan - 0.12 - 0.16) * (i + 1)) / segs;
      const zs0 = za0 * sign;
      const zs1 = za1 * sign;
      const zMin = Math.min(zs0, zs1);
      const zMax = Math.max(zs0, zs1);
      const c0 = getHChord(za0);
      const c1 = getHChord(za1);
      const lx0 = getHLeX(za0);
      const lx1 = getHLeX(za1);
      hSkinAcc.addHexahedron(
        [lx0, hStabY + 0.04, zMin],
        [lx0 - c0 * 0.66, hStabY + 0.055, zMin],
        [lx0 - c0 * 0.66, hStabY - 0.055, zMin],
        [lx0, hStabY - 0.04, zMin],
        [lx1, hStabY + 0.03, zMax],
        [lx1 - c1 * 0.66, hStabY + 0.04, zMax],
        [lx1 - c1 * 0.66, hStabY - 0.04, zMax],
        [lx1, hStabY - 0.03, zMax]
      );
    }
  }

  components.push(
    {
      id: 'hstab_main_spar',
      name: 'Stabilizer Main Spar',
      groupId: 'hstab_assembly',
      category: 'horizontal_stabilizer',
      subCategory: 'Stabilizer Spar',
      materialId: 'spruce_spar',
      provenance: 'parametric_reconstructed',
      description: 'Continuous horizontal stabilizer front box spar.',
      stationInfo: `28% H-stab chord · Span ${config.hStabSpan.toFixed(2)}m`,
      explodeVector: [0, 0.45, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['hstab_ribs', 'fuselage_bulkheads'],
      mesh: hMainSparAcc.build(),
      side: 'center',
    },
    {
      id: 'hstab_aft_spar',
      name: 'Stabilizer Aft Spar',
      groupId: 'hstab_assembly',
      category: 'horizontal_stabilizer',
      subCategory: 'Stabilizer Rear Spar',
      materialId: 'spruce_spar',
      provenance: 'parametric_reconstructed',
      description: 'Rear horizontal stabilizer spar carrying elevator hinges.',
      stationInfo: '64% H-stab chord',
      explodeVector: [-0.3, 0.45, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['hstab_ribs', 'elevator_spar'],
      mesh: hAftSparAcc.build(),
      side: 'center',
    },
    {
      id: 'hstab_ribs',
      name: `Stabilizer Ribs (${config.hStabRibCount * 2})`,
      shortLabel: 'Stabilizer ribs',
      groupId: 'hstab_assembly',
      category: 'horizontal_stabilizer',
      subCategory: 'Stabilizer Airfoil Ribs',
      materialId: 'birch_ply',
      provenance: 'parametric_reconstructed',
      description: 'Symmetric airfoil birch plywood ribs of the horizontal tailplane.',
      stationInfo: `${config.hStabRibCount} ribs per side`,
      explodeVector: [0, 0.75, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['hstab_main_spar', 'hstab_aft_spar'],
      mesh: hRibsAcc.build(),
      annotationAnchor: [getHLeX(1.65) - getHChord(1.65) * 0.35, hStabY + 0.06, -1.65],
      side: 'center',
    },
    {
      id: 'hstab_stringers',
      name: 'Stabilizer Stringers',
      groupId: 'hstab_assembly',
      category: 'horizontal_stabilizer',
      subCategory: 'Stabilizer Stringers',
      materialId: 'spruce_stringer',
      provenance: 'parametric_reconstructed',
      description: 'Spanwise leading-edge and contour stringers along the horizontal stabilizer.',
      stationInfo: 'Upper/lower & LE members',
      explodeVector: [0, 0.95, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['hstab_ribs'],
      mesh: hStringersAcc.build(),
      side: 'center',
    },
    {
      id: 'elevator_spar',
      name: 'Elevator Spar',
      groupId: 'hstab_assembly',
      subGroupId: 'elevator_assembly',
      category: 'horizontal_stabilizer',
      subCategory: 'Elevator Structure',
      materialId: 'spruce_spar',
      provenance: 'parametric_reconstructed',
      description: 'Tubular/wooden leading-edge spar of the port and starboard elevators.',
      stationInfo: '68% H-stab chord hinge line',
      explodeVector: [-0.75, 0.3, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['hstab_aft_spar', 'elevator_ribs'],
      mesh: elevSparAcc.build(),
      side: 'center',
    },
    {
      id: 'elevator_ribs',
      name: `Elevator Ribs (${config.elevatorRibCount * 2})`,
      shortLabel: 'Elevator ribs',
      groupId: 'hstab_assembly',
      subGroupId: 'elevator_assembly',
      category: 'horizontal_stabilizer',
      subCategory: 'Elevator Structure',
      materialId: 'birch_ply',
      provenance: 'parametric_reconstructed',
      description: 'Tapered wooden trailing-edge ribs forming the elevator aerodynamic profile.',
      stationInfo: `${config.elevatorRibCount} ribs per side`,
      explodeVector: [-0.95, 0.3, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['elevator_spar', 'elevator_trim_tab'],
      mesh: elevRibsAcc.build(),
      annotationAnchor: [getHLeX(1.75) - getHChord(1.75) * 0.85, hStabY + 0.03, -1.75],
      side: 'center',
    },
    {
      id: 'elevator_trim_tab',
      name: 'Elevator Trim Tab',
      groupId: 'hstab_assembly',
      subGroupId: 'elevator_assembly',
      category: 'horizontal_stabilizer',
      subCategory: 'Elevator Trim Tab',
      materialId: 'hardwood_reinforce',
      provenance: 'parametric_reconstructed',
      description: 'Pitch trim tabs inset into the trailing edge of the elevators.',
      stationInfo: 'Inboard elevator trailing edge',
      explodeVector: [-1.25, 0.3, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['elevator_ribs'],
      mesh: elevTrimAcc.build(),
      side: 'center',
    },
    {
      id: 'hstab_skin',
      name: 'Horizontal Stabilizer Plywood Skin',
      groupId: 'hstab_assembly',
      category: 'horizontal_stabilizer',
      subCategory: 'External Tail Skin',
      materialId: 'camo_skin',
      provenance: 'parametric_reconstructed',
      description: 'External birch plywood skin over the horizontal stabilizer framework.',
      stationInfo: 'Tailplane outer envelope',
      explodeVector: [0, 1.45, 0],
      isExternalSkin: true,
      skinRegion: 'tail_skin',
      connectedIds: ['hstab_ribs'],
      mesh: hSkinAcc.build(),
      side: 'center',
    }
  );

  // =========================================================
  // D. VERTICAL STABILIZER & RUDDER
  // =========================================================
  const vSparAcc = new MeshAccumulator();
  const vRibsAcc = new MeshAccumulator();
  const rSparAcc = new MeshAccumulator();
  const rRibsAcc = new MeshAccumulator();
  const rStringersAcc = new MeshAccumulator();
  const rTrimAcc = new MeshAccumulator();
  const vSkinAcc = new MeshAccumulator();

  const vBaseY = 0.38;
  const vTopY = vBaseY + config.vStabHeight - 0.35;
  const vRootLeX = -4.25;
  const vTipLeX = -5.28;
  const vRootChord = 1.92;
  const vTipChord = 0.82;

  const getVChord = (y: number) => {
    const t = Math.max(0, Math.min(1, (y - vBaseY) / (vTopY - vBaseY)));
    return vRootChord + (vTipChord - vRootChord) * t;
  };
  const getVLeX = (y: number) => {
    const t = Math.max(0, Math.min(1, (y - vBaseY) / (vTopY - vBaseY)));
    return vRootLeX + (vTipLeX - vRootLeX) * t;
  };

  // Vertical Stabilizer Main Spar (~46% chord)
  const vSparX0 = getVLeX(vBaseY) - getVChord(vBaseY) * 0.46;
  const vSparX1 = getVLeX(vTopY) - getVChord(vTopY) * 0.46;
  vSparAcc.addSegmentHexahedron([vSparX0, vBaseY, 0], [vSparX1, vTopY, 0], 0.036, 0.048);

  // Vertical Stabilizer Horizontal Ribs (XZ plane ribs stacked vertically)
  for (let r = 0; r < config.vStabRibCount; r++) {
    const y = vBaseY + ((vTopY - 0.1 - vBaseY) * r) / Math.max(1, config.vStabRibCount - 1);
    const ch = getVChord(y);
    const lx = getVLeX(y);
    const ribHalfY = 0.012;
    const xFront = lx - ch * 0.04;
    const xBack = lx - ch * 0.50;
    const halfZ = ch * 0.052;
    vRibsAcc.addHexahedron(
      [xFront, y + ribHalfY, -halfZ * 0.45],
      [xBack, y + ribHalfY, -halfZ],
      [xBack, y - ribHalfY, -halfZ],
      [xFront, y - ribHalfY, -halfZ * 0.45],
      [xFront, y + ribHalfY, halfZ * 0.45],
      [xBack, y + ribHalfY, halfZ],
      [xBack, y - ribHalfY, halfZ],
      [xFront, y - ribHalfY, halfZ * 0.45]
    );
  }
  // Fin leading edge post
  vRibsAcc.addSegmentHexahedron([vRootLeX, vBaseY, 0], [vTipLeX, vTopY, 0], 0.022, 0.022);

  // Rudder Spar (~54% chord)
  const rSparX0 = getVLeX(vBaseY) - getVChord(vBaseY) * 0.54;
  const rSparX1 = getVLeX(vTopY) - getVChord(vTopY) * 0.54;
  rSparAcc.addSegmentHexahedron([rSparX0, vBaseY, 0], [rSparX1, vTopY, 0], 0.024, 0.034);

  // Rudder Ribs
  for (let r = 0; r < config.rudderRibCount; r++) {
    const y = vBaseY + ((vTopY - 0.12 - vBaseY) * r) / Math.max(1, config.rudderRibCount - 1);
    const ch = getVChord(y);
    const lx = getVLeX(y);
    const xFront = lx - ch * 0.56;
    const xBack = lx - ch * 0.98;
    const halfZ = ch * 0.048;
    rRibsAcc.addHexahedron(
      [xFront, y + 0.01, -halfZ],
      [xBack, y + 0.01, -0.008],
      [xBack, y - 0.01, -0.008],
      [xFront, y - 0.01, -halfZ],
      [xFront, y + 0.01, halfZ],
      [xBack, y + 0.01, 0.008],
      [xBack, y - 0.01, 0.008],
      [xFront, y - 0.01, halfZ]
    );
  }

  // Rudder Stringers (port & starboard trailing-edge longitudinal stringers)
  for (const zSign of [-1, 1]) {
    const p0x = getVLeX(vBaseY) - getVChord(vBaseY) * 0.76;
    const p1x = getVLeX(vTopY - 0.1) - getVChord(vTopY - 0.1) * 0.76;
    rStringersAcc.addSegmentHexahedron(
      [p0x, vBaseY, zSign * 0.038],
      [p1x, vTopY - 0.1, zSign * 0.02],
      0.01,
      0.01
    );
  }
  // Rudder trailing edge post
  rStringersAcc.addSegmentHexahedron(
    [vRootLeX - vRootChord * 0.99, vBaseY, 0],
    [vTipLeX - vTipChord * 0.99, vTopY - 0.06, 0],
    0.014,
    0.014
  );

  // Rudder Trim Tab (lower-mid trailing edge of rudder)
  const rtY0 = vBaseY + 0.25;
  const rtY1 = vBaseY + 0.95;
  const rtX0 = getVLeX(rtY0) - getVChord(rtY0) * 0.92;
  const rtX1 = getVLeX(rtY1) - getVChord(rtY1) * 0.92;
  rTrimAcc.addHexahedron(
    [rtX0 + 0.06, rtY0, -0.014],
    [rtX0 - 0.10, rtY0, -0.006],
    [rtX0 - 0.10, rtY0, 0.006],
    [rtX0 + 0.06, rtY0, 0.014],
    [rtX1 + 0.06, rtY1, -0.014],
    [rtX1 - 0.10, rtY1, -0.006],
    [rtX1 - 0.10, rtY1, 0.006],
    [rtX1 + 0.06, rtY1, 0.014]
  );

  // Vertical Stabilizer Skin
  const vSegs = 6;
  for (let i = 0; i < vSegs; i++) {
    const y0 = vBaseY + ((vTopY - vBaseY) * i) / vSegs;
    const y1 = vBaseY + ((vTopY - vBaseY) * (i + 1)) / vSegs;
    const c0 = getVChord(y0);
    const c1 = getVChord(y1);
    const lx0 = getVLeX(y0);
    const lx1 = getVLeX(y1);
    vSkinAcc.addHexahedron(
      [lx0, y0, -c0 * 0.02],
      [lx0 - c0 * 0.52, y0, -c0 * 0.056],
      [lx0 - c0 * 0.52, y0, c0 * 0.056],
      [lx0, y0, c0 * 0.02],
      [lx1, y1, -c1 * 0.02],
      [lx1 - c1 * 0.52, y1, -c1 * 0.056],
      [lx1 - c1 * 0.52, y1, c1 * 0.056],
      [lx1, y1, c1 * 0.02]
    );
  }

  components.push(
    {
      id: 'vstab_spar',
      name: 'Vertical Stabilizer Spar',
      groupId: 'vstab_assembly',
      category: 'vertical_stabilizer',
      subCategory: 'Fin Main Spar',
      materialId: 'spruce_spar',
      provenance: 'parametric_reconstructed',
      description: 'Vertical fin box spar anchored into the aft fuselage bulkhead.',
      stationInfo: `Height ${config.vStabHeight.toFixed(2)}m · 46% fin chord`,
      explodeVector: [0, 0.95, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['vstab_ribs', 'fuselage_bulkheads'],
      mesh: vSparAcc.build(),
      side: 'center',
    },
    {
      id: 'vstab_ribs',
      name: `Vertical Stabilizer Ribs (${config.vStabRibCount})`,
      groupId: 'vstab_assembly',
      category: 'vertical_stabilizer',
      subCategory: 'Fin Ribs',
      materialId: 'birch_ply',
      provenance: 'parametric_reconstructed',
      description: 'Horizontal airfoil ribs and swept leading-edge post of the vertical fin.',
      stationInfo: `${config.vStabRibCount} vertical stations`,
      explodeVector: [0.3, 1.15, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['vstab_spar'],
      mesh: vRibsAcc.build(),
      side: 'center',
    },
    {
      id: 'rudder_spar',
      name: 'Rudder Spar',
      groupId: 'vstab_assembly',
      subGroupId: 'rudder_assembly',
      category: 'vertical_stabilizer',
      subCategory: 'Rudder Post Spar',
      materialId: 'spruce_spar',
      provenance: 'parametric_reconstructed',
      description: 'Hinged wooden rudder post spar behind the fin spar.',
      stationInfo: '54% vertical tail chord',
      explodeVector: [-0.6, 0.95, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['vstab_spar', 'rudder_ribs'],
      mesh: rSparAcc.build(),
      side: 'center',
    },
    {
      id: 'rudder_ribs',
      name: `Rudder Ribs (${config.rudderRibCount})`,
      shortLabel: 'Rudder ribs',
      groupId: 'vstab_assembly',
      subGroupId: 'rudder_assembly',
      category: 'vertical_stabilizer',
      subCategory: 'Rudder Ribs',
      materialId: 'birch_ply',
      provenance: 'parametric_reconstructed',
      description: 'Tapered wooden ribs defining the rudder aerodynamic section.',
      stationInfo: `${config.rudderRibCount} stations`,
      explodeVector: [-0.85, 0.95, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['rudder_spar', 'rudder_stringers', 'rudder_trim_tab'],
      mesh: rRibsAcc.build(),
      annotationAnchor: [getVLeX(vTopY - 0.45) - getVChord(vTopY - 0.45) * 0.78, vTopY - 0.45, -0.05],
      side: 'center',
    },
    {
      id: 'rudder_stringers',
      name: 'Rudder Stringers',
      groupId: 'vstab_assembly',
      subGroupId: 'rudder_assembly',
      category: 'vertical_stabilizer',
      subCategory: 'Rudder Stringers',
      materialId: 'spruce_stringer',
      provenance: 'parametric_reconstructed',
      description: 'Diagonal/vertical spruce stringers and trailing-edge post stabilizing rudder ribs.',
      stationInfo: 'Port/starboard stringers + TE post',
      explodeVector: [-1.05, 1.05, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['rudder_ribs'],
      mesh: rStringersAcc.build(),
      side: 'center',
    },
    {
      id: 'rudder_trim_tab',
      name: 'Rudder Trim Tab',
      shortLabel: 'Rudder trim tab',
      groupId: 'vstab_assembly',
      subGroupId: 'rudder_assembly',
      category: 'vertical_stabilizer',
      subCategory: 'Rudder Trim Tab',
      materialId: 'hardwood_reinforce',
      provenance: 'parametric_reconstructed',
      description: 'Adjustable yaw trim tab mounted at the lower rudder trailing edge.',
      stationInfo: `Height ${rtY0.toFixed(2)}m to ${rtY1.toFixed(2)}m`,
      explodeVector: [-1.35, 0.95, 0],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: ['rudder_ribs'],
      mesh: rTrimAcc.build(),
      annotationAnchor: [rtX0 - 0.08, (rtY0 + rtY1) * 0.5, -0.03],
      side: 'center',
    },
    {
      id: 'vstab_skin',
      name: 'Vertical Stabilizer Skin',
      groupId: 'vstab_assembly',
      category: 'vertical_stabilizer',
      subCategory: 'External Tail Skin',
      materialId: 'camo_skin',
      provenance: 'parametric_reconstructed',
      description: 'External birch plywood skin covering the vertical stabilizer fin.',
      stationInfo: 'Fin outer envelope',
      explodeVector: [0, 1.65, 0],
      isExternalSkin: true,
      skinRegion: 'tail_skin',
      connectedIds: ['vstab_ribs'],
      mesh: vSkinAcc.build(),
      side: 'center',
    }
  );

  // =========================================================
  // E. TWIN ENGINE NACELLES, PROPELLERS & LANDING GEAR
  // (Contextual Airframe Matching Mosquito Reference)
  // =========================================================
  const nacelleZ = 2.42;
  for (const side of ['port', 'starboard'] as const) {
    const sign: -1 | 1 = side === 'port' ? -1 : 1;
    const zc = nacelleZ * sign;
    const label = side === 'port' ? 'Port' : 'Starboard';

    // Nacelle cowling / fairing (port nacelle partially open to show Merlin engine block, just like reference!)
    const cowlingAcc = new MeshAccumulator();
    if (side === 'starboard') {
      cowlingAcc.addCylinderX(2.95, 2.25, 0.30, 0.44, -0.14, zc, 18);
      cowlingAcc.addCylinderX(2.25, 0.65, 0.44, 0.42, -0.14, zc, 18);
      cowlingAcc.addCylinderX(0.65, -0.95, 0.42, 0.16, -0.18, zc, 16);
    } else {
      // Port nacelle: lower & aft fairing cutaway to show engine mount & block
      cowlingAcc.addCylinderX(2.95, 2.75, 0.28, 0.36, -0.14, zc, 16);
      cowlingAcc.addCylinderX(0.65, -0.95, 0.40, 0.16, -0.18, zc, 16);
    }
    components.push({
      id: `nacelle_${side}_cowling`,
      name: `${label} Engine Nacelle Cowling`,
      groupId: 'nacelle_gear_assembly',
      category: 'nacelle_gear',
      subCategory: 'Engine Nacelle',
      materialId: 'camo_skin',
      provenance: 'parametric_reconstructed',
      description:
        side === 'port'
          ? 'Cutaway port engine nacelle fairing exposing the Merlin V-12 engine block and bearer frame.'
          : 'Streamlined starboard engine nacelle housing.',
      stationInfo: `Span station Z = ${zc.toFixed(2)}m`,
      explodeVector: [0.9, 0.1, sign * 0.4],
      isExternalSkin: side === 'starboard',
      skinRegion: side === 'port' ? 'none' : 'wing_stbd_upper',
      connectedIds: [`wing_${side}_main_spar`],
      mesh: cowlingAcc.build(),
      side,
    });

    // Engine block & tubular bearer frame
    const engineAcc = new MeshAccumulator();
    engineAcc.addBoxFromBounds(1.15, 2.65, -0.34, 0.08, zc - 0.22, zc + 0.22);
    // Cylinder banks
    engineAcc.addBoxFromBounds(1.25, 2.55, 0.04, 0.20, zc - 0.24, zc - 0.04);
    engineAcc.addBoxFromBounds(1.25, 2.55, 0.04, 0.20, zc + 0.04, zc + 0.24);
    // Tubular mounts back to main spar
    engineAcc.addSegmentHexahedron([1.2, -0.05, zc - 0.2], [0.22, 0.05, zc - 0.28], 0.022, 0.022);
    engineAcc.addSegmentHexahedron([1.2, -0.05, zc + 0.2], [0.22, 0.05, zc + 0.28], 0.022, 0.022);
    components.push({
      id: `nacelle_${side}_engine`,
      name: `${label} Engine & Bearer Frame`,
      groupId: 'nacelle_gear_assembly',
      category: 'nacelle_gear',
      subCategory: 'Powerplant Assembly',
      materialId: 'metal_fitting',
      provenance: 'parametric_reconstructed',
      description: 'V-12 liquid-cooled engine block and tubular mount attached to the wing main spar.',
      stationInfo: `Nacelle station Z = ${zc.toFixed(2)}m`,
      explodeVector: [1.15, 0.1, sign * 0.4],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`wing_${side}_main_spar`],
      mesh: engineAcc.build(),
      side,
    });

    // 3-Blade Propeller & Spinner
    const propAcc = new MeshAccumulator();
    propAcc.addCylinderX(3.52, 2.95, 0.02, 0.27, -0.14, zc, 16);
    for (let b = 0; b < 3; b++) {
      const ang = (b * Math.PI * 2) / 3 + (side === 'port' ? 0.35 : -0.2);
      const tipY = -0.14 + Math.sin(ang) * 1.38;
      const tipZ = zc + Math.cos(ang) * 1.38;
      propAcc.addSegmentHexahedron([3.08, -0.14, zc], [3.08, tipY, tipZ], 0.075, 0.016);
    }
    components.push({
      id: `nacelle_${side}_propeller`,
      name: `${label} 3-Blade Propeller & Spinner`,
      groupId: 'nacelle_gear_assembly',
      category: 'nacelle_gear',
      subCategory: 'Propeller Assembly',
      materialId: 'hardwood_reinforce',
      provenance: 'parametric_reconstructed',
      description: 'Three-blade Hydromatic propeller and streamlined spinner.',
      stationInfo: 'Forward X = +3.08m',
      explodeVector: [1.65, 0, sign * 0.4],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`nacelle_${side}_engine`],
      mesh: propAcc.build(),
      side,
    });

    // Main Landing Gear Strut & Tire
    const strutAcc = new MeshAccumulator();
    strutAcc.addSegmentHexahedron([0.72, -0.35, zc - 0.16], [0.92, -1.42, zc - 0.16], 0.032, 0.032);
    strutAcc.addSegmentHexahedron([0.72, -0.35, zc + 0.16], [0.92, -1.42, zc + 0.16], 0.032, 0.032);
    strutAcc.addSegmentHexahedron([0.15, -0.28, zc], [0.92, -1.42, zc], 0.024, 0.024);
    components.push({
      id: `gear_${side}_strut`,
      name: `${label} Main Gear Strut`,
      groupId: 'nacelle_gear_assembly',
      category: 'nacelle_gear',
      subCategory: 'Landing Gear',
      materialId: 'metal_fitting',
      provenance: 'parametric_reconstructed',
      description: 'Twin-leg shock-absorbing main undercarriage oleo strut.',
      stationInfo: `Under nacelle Z = ${zc.toFixed(2)}m`,
      explodeVector: [0.2, -0.75, sign * 0.3],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`wing_${side}_main_spar`],
      mesh: strutAcc.build(),
      side,
    });

    const tireAcc = new MeshAccumulator();
    tireAcc.addCylinderZ(zc - 0.14, zc + 0.14, 0.42, 0.92, -1.42, 22);
    components.push({
      id: `gear_${side}_wheel`,
      name: `${label} Main Landing Wheel`,
      groupId: 'nacelle_gear_assembly',
      category: 'nacelle_gear',
      subCategory: 'Landing Gear Tire',
      materialId: 'rubber_tire',
      provenance: 'parametric_reconstructed',
      description: 'Main undercarriage pneumatic tire and hub.',
      stationInfo: 'Ground contact Y = -1.84m',
      explodeVector: [0.2, -1.05, sign * 0.3],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`gear_${side}_strut`],
      mesh: tireAcc.build(),
      side,
    });
  }

  // Tailwheel
  const tailWheelAcc = new MeshAccumulator();
  tailWheelAcc.addSegmentHexahedron([-4.85, -0.15, 0], [-5.05, -0.58, 0], 0.022, 0.022);
  tailWheelAcc.addCylinderZ(-0.06, 0.06, 0.16, -5.05, -0.58, 14);
  components.push({
    id: 'gear_tailwheel',
    name: 'Tailwheel Assembly',
    groupId: 'nacelle_gear_assembly',
    category: 'nacelle_gear',
    subCategory: 'Tail Undercarriage',
    materialId: 'rubber_tire',
    provenance: 'parametric_reconstructed',
    description: 'Retractable tailwheel strut and tire beneath aft fuselage bulkhead.',
    stationInfo: 'Aft station X = -5.05m',
    explodeVector: [-0.4, -0.65, 0],
    isExternalSkin: false,
    skinRegion: 'none',
    connectedIds: ['fuselage_bulkheads'],
    mesh: tailWheelAcc.build(),
    side: 'center',
  });

  return components;
}
