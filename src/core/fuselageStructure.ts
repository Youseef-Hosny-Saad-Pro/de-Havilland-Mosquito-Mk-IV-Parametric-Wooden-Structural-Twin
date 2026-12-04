import type { ParametricAircraftConfig, StructuralComponentSpec } from '../types/aircraft';
import { getFuselageCrossSection } from './airfoilMath';
import { MeshAccumulator } from './meshDataBuilder';

export function buildFuselageStructure(config: ParametricAircraftConfig): StructuralComponentSpec[] {
  const components: StructuralComponentSpec[] = [];
  const halfLen = config.fuselageLength * 0.5;
  const xNose = halfLen - 0.35;
  const xTail = -halfLen + 0.35;

  // 1. Fuselage Bulkheads (heavy structural stations)
  const bulkheadStations = [
    halfLen - 1.75, // Forward cockpit bulkhead
    1.10, // Main wing spar carry-through bulkhead
    -0.55, // Aft wing spar carry-through bulkhead
    -2.55, // Mid-aft sandwich transition bulkhead
    -4.65, // Empennage pickup bulkhead
  ].slice(0, Math.max(2, config.fuselageBulkheadCount));

  const bulkheadAcc = new MeshAccumulator();
  for (let i = 0; i < bulkheadStations.length; i++) {
    const x = bulkheadStations[i];
    const sec = getFuselageCrossSection(x, config);
    const thick = 0.055;
    // Solid outer ring + inner stiffening flange
    bulkheadAcc.addEllipticalRingX(
      x - thick * 0.5,
      x + thick * 0.5,
      sec.ry * 0.96,
      sec.rz * 0.96,
      sec.ry * 0.42,
      sec.rz * 0.42,
      sec.yc,
      24
    );
  }

  const bhAnnotX = bulkheadStations[1] ?? 1.0;
  const bhAnnotSec = getFuselageCrossSection(bhAnnotX, config);
  components.push({
    id: 'fuselage_bulkheads',
    name: `Fuselage Bulkheads (${bulkheadStations.length})`,
    shortLabel: 'Fuselage bulkhead',
    groupId: 'fuselage_assembly',
    category: 'fuselage',
    subCategory: 'Primary Structural Bulkheads',
    materialId: 'birch_ply',
    provenance: 'parametric_reconstructed',
    description:
      'Heavy laminated birch-plywood structural bulkheads at cockpit, wing carry-through, and tail stations.',
    stationInfo: `Stations X = [${bulkheadStations.map((x) => x.toFixed(2)).join(', ')}]m`,
    explodeVector: [0, 0.75, 0],
    isExternalSkin: false,
    skinRegion: 'none',
    connectedIds: ['fuselage_stringers', 'fuselage_reinforcements', 'fuselage_frames'],
    mesh: bulkheadAcc.build(),
    annotationAnchor: [bhAnnotX, bhAnnotSec.yc + bhAnnotSec.ry * 0.95, -bhAnnotSec.rz * 0.25],
    side: 'center',
  });

  // 2. Fuselage Frames (transverse ring frames along longitudinal axis)
  const frameAcc = new MeshAccumulator();
  const frameCount = config.fuselageFrameCount;
  const frameXs: number[] = [];
  for (let i = 0; i < frameCount; i++) {
    const x = xNose - ((xNose - xTail) * i) / Math.max(1, frameCount - 1);
    frameXs.push(x);
    const sec = getFuselageCrossSection(x, config);
    const ringDepth = 0.032;
    const radialW = Math.max(0.035, sec.ry * 0.11);
    frameAcc.addEllipticalRingX(
      x - ringDepth * 0.5,
      x + ringDepth * 0.5,
      sec.ry * 0.97,
      sec.rz * 0.97,
      Math.max(0.05, sec.ry * 0.97 - radialW),
      Math.max(0.04, sec.rz * 0.97 - radialW),
      sec.yc,
      24
    );
  }
  const frameAnnotX = frameXs[Math.floor(frameCount * 0.48)] ?? -0.5;
  const frameAnnotSec = getFuselageCrossSection(frameAnnotX, config);
  components.push({
    id: 'fuselage_frames',
    name: `Fuselage Frames (${frameCount})`,
    shortLabel: 'Fuselage frame',
    groupId: 'fuselage_assembly',
    category: 'fuselage',
    subCategory: 'Transverse Ring Frames',
    materialId: 'birch_ply',
    provenance: 'parametric_reconstructed',
    description:
      'Oval birch plywood transverse ring frames contoured to the monocoque fuselage loft.',
    stationInfo: `${frameCount} frames · Avg spacing ${((xNose - xTail) / Math.max(1, frameCount - 1)).toFixed(2)}m`,
    explodeVector: [0, 0.5, 0],
    isExternalSkin: false,
    skinRegion: 'none',
    connectedIds: ['fuselage_stringers', 'fuselage_bulkheads'],
    mesh: frameAcc.build(),
    annotationAnchor: [frameAnnotX, frameAnnotSec.yc + frameAnnotSec.ry * 0.96, -frameAnnotSec.rz * 0.25],
    side: 'center',
  });

  // 3. Longitudinal Stringers & Longerons
  const fStrAcc = new MeshAccumulator();
  const strCount = config.fuselageStringerCount;
  const xSteps = 26;
  for (let s = 0; s < strCount; s++) {
    const theta = (s / strCount) * Math.PI * 2;
    const path: [number, number, number][] = [];
    for (let k = 0; k <= xSteps; k++) {
      const x = xNose - ((xNose - xTail) * k) / xSteps;
      const sec = getFuselageCrossSection(x, config);
      const y = sec.yc + sec.ry * 0.95 * Math.sin(theta);
      const z = sec.rz * 0.95 * Math.cos(theta);
      path.push([x, y, z]);
    }
    fStrAcc.addBeamAlongPath(path, 0.015, 0.015);
  }
  components.push({
    id: 'fuselage_stringers',
    name: `Fuselage Longitudinal Stringers (${strCount})`,
    groupId: 'fuselage_assembly',
    category: 'fuselage',
    subCategory: 'Longitudinal Longerons & Stringers',
    materialId: 'spruce_stringer',
    provenance: 'parametric_reconstructed',
    description:
      'Continuous Sitka spruce stringers and longerons tying transverse fuselage frames and bulkheads together.',
    stationInfo: `${strCount} circumferential stringers · Length ${(xNose - xTail).toFixed(2)}m`,
    explodeVector: [0, 0.95, 0],
    isExternalSkin: false,
    skinRegion: 'none',
    connectedIds: ['fuselage_frames', 'fuselage_bulkheads'],
    mesh: fStrAcc.build(),
    side: 'center',
  });

  // 4. Internal Bulkhead Reinforcements & Cockpit Floor/Truss Members
  const fReinfAcc = new MeshAccumulator();
  // Cockpit floor longeron beams
  for (const zSide of [-0.34, 0.34]) {
    fReinfAcc.addSegmentHexahedron([4.2, -0.35, zSide], [1.1, -0.38, zSide], 0.03, 0.035);
    // Diagonal truss struts in cockpit & wing bay
    fReinfAcc.addSegmentHexahedron([4.0, -0.35, zSide], [2.8, 0.45, zSide * 0.9], 0.022, 0.022);
    fReinfAcc.addSegmentHexahedron([2.8, 0.45, zSide * 0.9], [1.1, -0.35, zSide], 0.022, 0.022);
  }
  // Wing carry-through center spar bridge across fuselage
  fReinfAcc.addBoxFromBounds(0.05, 0.32, -0.45, 0.16, -0.58, 0.58);
  fReinfAcc.addBoxFromBounds(-1.12, -0.92, -0.38, 0.12, -0.56, 0.56);
  // Metal spar-to-fuselage pickup brackets
  const metalAcc = new MeshAccumulator();
  for (const zSign of [-1, 1]) {
    metalAcc.addBoxFromBounds(0.02, 0.35, -0.3, 0.12, zSign * 0.54, zSign * 0.62);
    metalAcc.addBoxFromBounds(-1.15, -0.89, -0.28, 0.08, zSign * 0.52, zSign * 0.60);
  }

  components.push({
    id: 'fuselage_reinforcements',
    name: 'Internal Bulkhead Reinforcements',
    groupId: 'fuselage_assembly',
    category: 'fuselage',
    subCategory: 'Hardwood Members & Truss Bracing',
    materialId: 'hardwood_reinforce',
    provenance: 'parametric_reconstructed',
    description:
      'Hardwood cockpit floor longerons, diagonal truss bracing, and wing-spar carry-through bridges.',
    stationInfo: 'Cockpit bay (X=+4.2m..+1.1m) & Wing center-section',
    explodeVector: [0, 0.25, 0],
    isExternalSkin: false,
    skinRegion: 'none',
    connectedIds: ['fuselage_bulkheads', 'wing_port_main_spar', 'wing_starboard_main_spar'],
    mesh: fReinfAcc.build(),
    side: 'center',
  });

  components.push({
    id: 'fuselage_metal_fittings',
    name: 'Spar Pickup Metal Fittings',
    groupId: 'fuselage_assembly',
    category: 'fuselage',
    subCategory: 'Metallic Attachment Brackets',
    materialId: 'metal_fitting',
    provenance: 'parametric_reconstructed',
    description: 'Forged steel/aluminum attachment brackets joining wing box spars to fuselage bulkheads.',
    stationInfo: 'Wing root stations Z = ±0.56m',
    explodeVector: [0, 0.15, 0],
    isExternalSkin: false,
    skinRegion: 'none',
    connectedIds: ['fuselage_reinforcements'],
    mesh: metalAcc.build(),
    side: 'center',
  });

  // 5. Fuselage Plywood Skins (Port, Top Crown, Starboard) + Canopy & Nose Cone
  const makeSkinSections = (xA: number, xB: number, steps: number, offsetOut: number, thick: number) => {
    const secs = [];
    for (let i = 0; i <= steps; i++) {
      const x = xA + ((xB - xA) * i) / steps;
      const s = getFuselageCrossSection(x, config);
      secs.push({
        x,
        ryOuter: s.ry + offsetOut + thick,
        rzOuter: s.rz + offsetOut + thick,
        ryInner: s.ry + offsetOut,
        rzInner: s.rz + offsetOut,
        yc: s.yc,
      });
    }
    return secs;
  };

  // Port side skin (theta from 0.65*PI to 1.45*PI -> negative Z side)
  const fPortSkinAcc = new MeshAccumulator();
  fPortSkinAcc.addLoftedShellPatch(makeSkinSections(xNose - 0.5, xTail, 20, 0.0, 0.015), Math.PI * 0.65, Math.PI * 1.45, 10);
  components.push({
    id: 'fuselage_skin_port',
    name: 'Fuselage Port Plywood Skin',
    groupId: 'fuselage_assembly',
    category: 'fuselage',
    subCategory: 'External Monocoque Skin',
    materialId: 'camo_skin',
    provenance: 'parametric_reconstructed',
    description: 'Port-side fuselage plywood skin shell (toggled off by default for cutaway view).',
    stationInfo: 'Port arc (117° to 261°)',
    explodeVector: [0, 0.2, -1.6],
    isExternalSkin: true,
    skinRegion: 'fuselage_port',
    connectedIds: ['fuselage_frames'],
    mesh: fPortSkinAcc.build(),
    side: 'port',
  });

  // Top crown skin (theta from 0.25*PI to 0.75*PI)
  const fTopSkinAcc = new MeshAccumulator();
  fTopSkinAcc.addLoftedShellPatch(makeSkinSections(2.3, xTail, 16, 0.0, 0.015), Math.PI * 0.25, Math.PI * 0.75, 8);
  components.push({
    id: 'fuselage_skin_top',
    name: 'Fuselage Top Crown Skin',
    groupId: 'fuselage_assembly',
    category: 'fuselage',
    subCategory: 'External Monocoque Skin',
    materialId: 'camo_skin',
    provenance: 'parametric_reconstructed',
    description: 'Upper dorsal fuselage plywood skin shell.',
    stationInfo: 'Dorsal arc (45° to 135°)',
    explodeVector: [0, 1.75, 0],
    isExternalSkin: true,
    skinRegion: 'fuselage_top',
    connectedIds: ['fuselage_frames'],
    mesh: fTopSkinAcc.build(),
    side: 'center',
  });

  // Starboard + lower belly skin (theta from -0.55*PI to 0.35*PI)
  const fStbdSkinAcc = new MeshAccumulator();
  fStbdSkinAcc.addLoftedShellPatch(makeSkinSections(xNose - 0.5, xTail, 20, 0.0, 0.015), -Math.PI * 0.55, Math.PI * 0.35, 12);
  components.push({
    id: 'fuselage_skin_stbd',
    name: 'Fuselage Starboard & Belly Skin',
    groupId: 'fuselage_assembly',
    category: 'fuselage',
    subCategory: 'External Monocoque Skin',
    materialId: 'camo_skin',
    provenance: 'parametric_reconstructed',
    description: 'Starboard and lower fuselage laminated plywood skin.',
    stationInfo: 'Starboard arc (-99° to 63°)',
    explodeVector: [0, 0.1, 1.5],
    isExternalSkin: true,
    skinRegion: 'fuselage_stbd',
    connectedIds: ['fuselage_frames'],
    mesh: fStbdSkinAcc.build(),
    side: 'starboard',
  });

  // Cockpit Canopy & Nose Glazing Frame (gives authentic Mosquito silhouette!)
  const canopyFrameAcc = new MeshAccumulator();
  for (const xPost of [3.95, 3.35, 2.75, 2.25]) {
    const s = getFuselageCrossSection(xPost, config);
    const canopyTop = s.yc + s.ry + 0.36 * Math.sin(((xPost - 2.1) / 2.0) * Math.PI * 0.65 + 0.3);
    canopyFrameAcc.addEllipticalRingX(
      xPost - 0.02,
      xPost + 0.02,
      canopyTop - s.yc,
      s.rz * 0.72,
      canopyTop - s.yc - 0.028,
      s.rz * 0.72 - 0.028,
      s.yc + 0.06,
      10,
      Math.PI * 0.12,
      Math.PI * 0.88
    );
  }
  canopyFrameAcc.addSegmentHexahedron([4.15, 0.65, -0.22], [2.25, 0.85, -0.20], 0.018, 0.018);
  canopyFrameAcc.addSegmentHexahedron([4.15, 0.65, 0.22], [2.25, 0.85, 0.20], 0.018, 0.018);
  canopyFrameAcc.addSegmentHexahedron([4.25, 0.56, 0], [2.25, 0.90, 0], 0.02, 0.02);

  components.push({
    id: 'fuselage_canopy_frame',
    name: 'Cockpit Canopy Framing',
    groupId: 'fuselage_assembly',
    category: 'fuselage',
    subCategory: 'Cockpit Framing',
    materialId: 'hardwood_reinforce',
    provenance: 'parametric_reconstructed',
    description: 'Multi-pane framed cockpit enclosure over the forward crew stations.',
    stationInfo: 'Cockpit X = +4.25m to +2.25m',
    explodeVector: [0.3, 1.4, 0],
    isExternalSkin: false,
    skinRegion: 'none',
    connectedIds: ['fuselage_bulkheads'],
    mesh: canopyFrameAcc.build(),
    side: 'center',
  });

  const canopyGlassAcc = new MeshAccumulator();
  canopyGlassAcc.addLoftedShellPatch(
    [
      { x: 4.15, ryOuter: 0.78, rzOuter: 0.42, ryInner: 0.76, rzInner: 0.40, yc: 0.14 },
      { x: 3.30, ryOuter: 0.95, rzOuter: 0.46, ryInner: 0.93, rzInner: 0.44, yc: 0.18 },
      { x: 2.25, ryOuter: 0.84, rzOuter: 0.44, ryInner: 0.82, rzInner: 0.42, yc: 0.15 },
    ],
    Math.PI * 0.14,
    Math.PI * 0.86,
    10
  );
  // Perspex nose cone glazing
  canopyGlassAcc.addLoftedShellPatch(
    [
      { x: halfLen, ryOuter: 0.14, rzOuter: 0.12, ryInner: 0.12, rzInner: 0.10, yc: -0.14 },
      { x: halfLen - 0.65, ryOuter: 0.48, rzOuter: 0.36, ryInner: 0.46, rzInner: 0.34, yc: -0.08 },
    ],
    0,
    Math.PI * 2,
    14
  );
  components.push({
    id: 'fuselage_canopy_glass',
    name: 'Cockpit & Nose Perspex Glazing',
    groupId: 'fuselage_assembly',
    category: 'fuselage',
    subCategory: 'Transparent Glazing',
    materialId: 'canopy_glass',
    provenance: 'parametric_reconstructed',
    description: 'Molded Perspex cockpit canopy and transparent bombardier nose cone.',
    stationInfo: 'Nose cone & Crew canopy',
    explodeVector: [0.4, 1.65, 0],
    isExternalSkin: false,
    skinRegion: 'none',
    connectedIds: ['fuselage_canopy_frame'],
    mesh: canopyGlassAcc.build(),
    side: 'center',
  });

  // 6. DEDICATED WOODEN SANDWICH SKIN (Ply-Balsa-Plywood Laminate) in Aft Fuselage Bay
  // Positioned right where the Mosquito diagram points: X = -2.4m to -4.1m on Port side!
  const swX0 = -2.35;
  const swX1 = -4.15;
  const swSteps = 8;
  const tInner = (config.sandwichInnerPlyMm / 1000) * 4.5; // scaled slightly for crisp visual layer legibility at aircraft scale
  const tCore = (config.sandwichBalsaCoreMm / 1000) * 3.8;
  const tOuter = (config.sandwichOuterPlyMm / 1000) * 4.5;

  const makeSandwichSections = (offsetFromHull: number, thick: number, xStart: number, xEnd: number) => {
    const secs = [];
    for (let i = 0; i <= swSteps; i++) {
      const x = xStart + ((xEnd - xStart) * i) / swSteps;
      const s = getFuselageCrossSection(x, config);
      secs.push({
        x,
        ryOuter: s.ry + offsetFromHull + thick,
        rzOuter: s.rz + offsetFromHull + thick,
        ryInner: s.ry + offsetFromHull,
        rzInner: s.rz + offsetFromHull,
        yc: s.yc,
      });
    }
    return secs;
  };

  // Inner Plywood Layer (longest cutaway window so all 3 stepped layers are visible like a real engineering cutaway!)
  const swInnerAcc = new MeshAccumulator();
  swInnerAcc.addLoftedShellPatch(
    makeSandwichSections(0.002, tInner, swX0, swX1),
    Math.PI * 0.62,
    Math.PI * 1.38,
    10
  );
  components.push({
    id: 'sandwich_inner_ply',
    name: 'Inner Plywood Layer',
    groupId: 'sandwich_laminate_assembly',
    category: 'sandwich_laminate',
    subCategory: 'Ply–Balsa–Ply Laminate',
    materialId: 'ply_skin_inner',
    provenance: 'parametric_reconstructed',
    description: `Inner birch plywood face sheet (${config.sandwichInnerPlyMm.toFixed(1)} mm nominal thickness) bonded to balsa core.`,
    stationInfo: `Aft fuselage bay X = ${swX0.toFixed(2)}m to ${swX1.toFixed(2)}m`,
    explodeVector: [0, 0.15, -0.55],
    isExternalSkin: false,
    skinRegion: 'sandwich_inner',
    connectedIds: ['sandwich_balsa_core', 'fuselage_frames'],
    mesh: swInnerAcc.build(),
    side: 'port',
  });

  // Balsa Core Layer (stepped back slightly at forward edge to reveal inner ply)
  const swCoreAcc = new MeshAccumulator();
  swCoreAcc.addLoftedShellPatch(
    makeSandwichSections(0.002 + tInner, tCore, swX0 - 0.25, swX1 + 0.08),
    Math.PI * 0.65,
    Math.PI * 1.35,
    10
  );
  const swMidX = (swX0 + swX1) * 0.5;
  const swMidSec = getFuselageCrossSection(swMidX, config);
  components.push({
    id: 'sandwich_balsa_core',
    name: 'Balsa Wood Core',
    shortLabel: 'Ply-balsa-plywood laminate',
    groupId: 'sandwich_laminate_assembly',
    category: 'sandwich_laminate',
    subCategory: 'Ply–Balsa–Ply Laminate',
    materialId: 'balsa_core',
    provenance: 'parametric_reconstructed',
    description: `Lightweight end-grain/longitudinal balsa core (${config.sandwichBalsaCoreMm.toFixed(1)} mm nominal) separating plywood skins to resist buckling.`,
    stationInfo: `Core thickness ${config.sandwichBalsaCoreMm.toFixed(1)} mm · Aft monocoque shell`,
    explodeVector: [0, 0.28, -1.05],
    isExternalSkin: false,
    skinRegion: 'sandwich_core',
    connectedIds: ['sandwich_inner_ply', 'sandwich_outer_ply'],
    mesh: swCoreAcc.build(),
    annotationAnchor: [swMidX, swMidSec.yc + swMidSec.ry * 0.55, -swMidSec.rz * 0.85],
    side: 'port',
  });

  // Outer Plywood Layer (stepped back slightly more to reveal balsa core cross-section!)
  const swOuterAcc = new MeshAccumulator();
  swOuterAcc.addLoftedShellPatch(
    makeSandwichSections(0.002 + tInner + tCore, tOuter, swX0 - 0.50, swX1 + 0.16),
    Math.PI * 0.68,
    Math.PI * 1.32,
    10
  );
  components.push({
    id: 'sandwich_outer_ply',
    name: 'Outer Plywood Layer',
    groupId: 'sandwich_laminate_assembly',
    category: 'sandwich_laminate',
    subCategory: 'Ply–Balsa–Ply Laminate',
    materialId: 'ply_skin_outer',
    provenance: 'parametric_reconstructed',
    description: `Outer aerodynamic birch plywood face sheet (${config.sandwichOuterPlyMm.toFixed(1)} mm nominal) laminated over balsa core.`,
    stationInfo: `Outer face sheet · Aft fuselage laminate band`,
    explodeVector: [0, 0.42, -1.55],
    isExternalSkin: false,
    skinRegion: 'sandwich_outer',
    connectedIds: ['sandwich_balsa_core'],
    mesh: swOuterAcc.build(),
    side: 'port',
  });

  return components;
}
