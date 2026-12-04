import type { ParametricAircraftConfig, StructuralComponentSpec } from '../types/aircraft';
import {
  getWingChordAtSpan,
  getWingHalfSpan,
  getWingSurfaceY,
  getWingWorldX,
} from './airfoilMath';
import { MeshAccumulator } from './meshDataBuilder';

function buildAirfoilSegmentPts(
  zAbs: number,
  uStart: number,
  uEnd: number,
  samples: number,
  config: ParametricAircraftConfig,
  insetScale = 1.0
): { upper: [number, number][]; lower: [number, number][] } {
  const upper: [number, number][] = [];
  const lower: [number, number][] = [];
  for (let i = 0; i <= samples; i++) {
    const u = uStart + ((uEnd - uStart) * i) / samples;
    const x = getWingWorldX(zAbs, u, config);
    const { yUpper, yLower, yCamber } = getWingSurfaceY(zAbs, u, config);
    const yu = yCamber + (yUpper - yCamber) * insetScale;
    const yl = yCamber + (yLower - yCamber) * insetScale;
    upper.push([x, yu]);
    lower.push([x, yl]);
  }
  return { upper, lower };
}

function buildBoxSparMesh(
  sideSign: -1 | 1,
  uChord: number,
  zStartAbs: number,
  zEndAbs: number,
  flangeThickness: number,
  webThickness: number,
  config: ParametricAircraftConfig
): MeshAccumulator {
  const acc = new MeshAccumulator();
  const segments = 20;
  for (let i = 0; i < segments; i++) {
    const z0 = (zStartAbs + ((zEndAbs - zStartAbs) * i) / segments) * sideSign;
    const z1 = (zStartAbs + ((zEndAbs - zStartAbs) * (i + 1)) / segments) * sideSign;
    const zMin = Math.min(z0, z1);
    const zMax = Math.max(z0, z1);

    const za0 = Math.abs(z0);
    const za1 = Math.abs(z1);

    const x0 = getWingWorldX(za0, uChord, config);
    const x1 = getWingWorldX(za1, uChord, config);
    const s0 = getWingSurfaceY(za0, uChord, config);
    const s1 = getWingSurfaceY(za1, uChord, config);

    const flangeW = flangeThickness * 1.15;
    const flangeH = flangeThickness * 0.55;
    const webW = webThickness * 0.55;

    // Upper spruce flange
    acc.addHexahedron(
      [x0 + flangeW, s0.yUpper, zMin],
      [x0 - flangeW, s0.yUpper, zMin],
      [x0 - flangeW, s0.yUpper - flangeH, zMin],
      [x0 + flangeW, s0.yUpper - flangeH, zMin],
      [x1 + flangeW, s1.yUpper, zMax],
      [x1 - flangeW, s1.yUpper, zMax],
      [x1 - flangeW, s1.yUpper - flangeH, zMax],
      [x1 + flangeW, s1.yUpper - flangeH, zMax]
    );

    // Lower spruce flange
    acc.addHexahedron(
      [x0 + flangeW, s0.yLower + flangeH, zMin],
      [x0 - flangeW, s0.yLower + flangeH, zMin],
      [x0 - flangeW, s0.yLower, zMin],
      [x0 + flangeW, s0.yLower, zMin],
      [x1 + flangeW, s1.yLower + flangeH, zMax],
      [x1 - flangeW, s1.yLower + flangeH, zMax],
      [x1 - flangeW, s1.yLower, zMax],
      [x1 + flangeW, s1.yLower, zMax]
    );

    // Central birch plywood shear web
    acc.addHexahedron(
      [x0 + webW, s0.yUpper - flangeH, zMin],
      [x0 - webW, s0.yUpper - flangeH, zMin],
      [x0 - webW, s0.yLower + flangeH, zMin],
      [x0 + webW, s0.yLower + flangeH, zMin],
      [x1 + webW, s1.yUpper - flangeH, zMax],
      [x1 - webW, s1.yUpper - flangeH, zMax],
      [x1 - webW, s1.yLower + flangeH, zMax],
      [x1 + webW, s1.yLower + flangeH, zMax]
    );
  }
  return acc;
}

function buildWingSkinShell(
  sideSign: -1 | 1,
  isUpper: boolean,
  zStartAbs: number,
  zEndAbs: number,
  config: ParametricAircraftConfig
): MeshAccumulator {
  const acc = new MeshAccumulator();
  const spanSegs = 16;
  const chordSegs = 16;
  const skinThick = 0.011;

  for (let si = 0; si < spanSegs; si++) {
    const za0 = zStartAbs + ((zEndAbs - zStartAbs) * si) / spanSegs;
    const za1 = zStartAbs + ((zEndAbs - zStartAbs) * (si + 1)) / spanSegs;
    const z0 = za0 * sideSign;
    const z1 = za1 * sideSign;
    const zMin = Math.min(z0, z1);
    const zMax = Math.max(z0, z1);

    for (let ci = 0; ci < chordSegs; ci++) {
      const u0 = (ci / chordSegs) * 0.96;
      const u1 = ((ci + 1) / chordSegs) * 0.96;

      const x00 = getWingWorldX(za0, u0, config);
      const x01 = getWingWorldX(za0, u1, config);
      const x10 = getWingWorldX(za1, u0, config);
      const x11 = getWingWorldX(za1, u1, config);

      const s00 = getWingSurfaceY(za0, u0, config);
      const s01 = getWingSurfaceY(za0, u1, config);
      const s10 = getWingSurfaceY(za1, u0, config);
      const s11 = getWingSurfaceY(za1, u1, config);

      const y00 = isUpper ? s00.yUpper : s00.yLower;
      const y01 = isUpper ? s01.yUpper : s01.yLower;
      const y10 = isUpper ? s10.yUpper : s10.yLower;
      const y11 = isUpper ? s11.yUpper : s11.yLower;

      const dy = isUpper ? skinThick : -skinThick;

      acc.addHexahedron(
        [x00, y00 + dy, zMin],
        [x01, y01 + dy, zMin],
        [x01, y01, zMin],
        [x00, y00, zMin],
        [x10, y10 + dy, zMax],
        [x11, y11 + dy, zMax],
        [x11, y11, zMax],
        [x10, y10, zMax]
      );
    }
  }
  return acc;
}

export function buildWingStructure(config: ParametricAircraftConfig): StructuralComponentSpec[] {
  const components: StructuralComponentSpec[] = [];
  const halfSpan = getWingHalfSpan(config);
  const rootZ = 0.56;
  const tipZ = halfSpan - 0.12;
  const mainU = config.mainSparChordRatio;
  const aftU = config.aftSparChordRatio;
  const aileronStartZ = halfSpan * 0.50;
  const aileronEndZ = halfSpan * 0.92;

  for (const side of ['port', 'starboard'] as const) {
    const sign: -1 | 1 = side === 'port' ? -1 : 1;
    const sideLabel = side === 'port' ? 'Port' : 'Starboard';
    const prefix = `wing_${side}`;
    const explodeZ = sign * 0.8;

    // 1. Main Spar
    const mainSparAcc = buildBoxSparMesh(
      sign,
      mainU,
      0.0,
      tipZ,
      config.sparFlangeThickness,
      config.ribThickness * 1.15,
      config
    );
    const midSpan = halfSpan * 0.45;
    const mainSparMidX = getWingWorldX(midSpan, mainU, config);
    const mainSparMidY = getWingSurfaceY(midSpan, mainU, config).yUpper;

    components.push({
      id: `${prefix}_main_spar`,
      name: `${sideLabel} Main Spar`,
      shortLabel: side === 'port' ? 'Main spar' : undefined,
      groupId: 'wing_assembly',
      subGroupId: `wing_${side}_group`,
      category: 'wing',
      subCategory: 'Primary Spar',
      materialId: 'spruce_spar',
      provenance: 'parametric_reconstructed',
      description:
        'Laminated Sitka spruce flange and birch plywood box spar extending continuously across center-section to wingtip.',
      stationInfo: `${(mainU * 100).toFixed(0)}% local chord · Span 0.00m to ${tipZ.toFixed(2)}m`,
      explodeVector: [0, 0.35, explodeZ * 0.6],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`${prefix}_main_ribs`, `${prefix}_le_ribs`, `${prefix}_reinforcements`],
      mesh: mainSparAcc.build(),
      annotationAnchor: side === 'port' ? [mainSparMidX, mainSparMidY + 0.05, -midSpan] : undefined,
      side,
    });

    // 2. Aft Spar
    const aftSparAcc = buildBoxSparMesh(
      sign,
      aftU,
      0.0,
      tipZ * 0.97,
      config.sparFlangeThickness * 0.85,
      config.ribThickness,
      config
    );
    const aftMidZ = halfSpan * 0.56;
    const aftMidX = getWingWorldX(aftMidZ, aftU, config);
    const aftMidY = getWingSurfaceY(aftMidZ, aftU, config).yUpper;

    components.push({
      id: `${prefix}_aft_spar`,
      name: `${sideLabel} Aft Spar`,
      shortLabel: side === 'port' ? 'Aft spar' : undefined,
      groupId: 'wing_assembly',
      subGroupId: `wing_${side}_group`,
      category: 'wing',
      subCategory: 'Rear Spar',
      materialId: 'spruce_spar',
      provenance: 'parametric_reconstructed',
      description:
        'Rear wing box spar carrying torsion and aileron/flap hinge loads.',
      stationInfo: `${(aftU * 100).toFixed(0)}% local chord · Span 0.00m to ${(tipZ * 0.97).toFixed(2)}m`,
      explodeVector: [-0.35, 0.3, explodeZ * 0.6],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`${prefix}_main_ribs`, `${prefix}_stub_ribs`, `${prefix}_aileron_spar`],
      mesh: aftSparAcc.build(),
      annotationAnchor: side === 'port' ? [aftMidX, aftMidY + 0.04, -aftMidZ] : undefined,
      side,
    });

    // 3. Main Ribs (between Main Spar and Aft Spar, with truss lightening cutouts)
    const mainRibsAcc = new MeshAccumulator();
    const ribCount = config.wingMainRibCount;
    for (let r = 0; r < ribCount; r++) {
      const zAbs = rootZ + ((tipZ * 0.95 - rootZ) * r) / Math.max(1, ribCount - 1);
      const zCenter = zAbs * sign;
      const halfT = config.ribThickness * 0.5;
      const pts = buildAirfoilSegmentPts(zAbs, mainU + 0.012, aftU - 0.012, 9, config, 0.93);
      mainRibsAcc.addAirfoilRibZ(pts.upper, pts.lower, zCenter - halfT, zCenter + halfT, [
        { x: 0, y: 0, rx: 0.1, ry: 0.05 },
      ]);
    }
    const ribSampleZ = halfSpan * 0.52;
    const ribSampleU = (mainU + aftU) * 0.5;
    components.push({
      id: `${prefix}_main_ribs`,
      name: `${sideLabel} Main Ribs (${ribCount})`,
      shortLabel: side === 'port' ? 'Main ribs' : undefined,
      groupId: 'wing_assembly',
      subGroupId: `wing_${side}_group`,
      category: 'wing',
      subCategory: 'Inter-Spar Ribs',
      materialId: 'birch_ply',
      provenance: 'parametric_reconstructed',
      description:
        'Contoured birch plywood airfoil ribs between main and aft spars with lightening truss cutouts.',
      stationInfo: `${ribCount} stations · Avg spacing ${((tipZ * 0.95 - rootZ) / Math.max(1, ribCount - 1)).toFixed(2)}m`,
      explodeVector: [0, 0.75, explodeZ],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`${prefix}_main_spar`, `${prefix}_aft_spar`, `${prefix}_stringers`],
      mesh: mainRibsAcc.build(),
      annotationAnchor:
        side === 'port'
          ? [
              getWingWorldX(ribSampleZ, ribSampleU, config),
              getWingSurfaceY(ribSampleZ, ribSampleU, config).yUpper + 0.03,
              -ribSampleZ,
            ]
          : undefined,
      side,
    });

    // 4. Leading Edge Ribs (LE Ribs)
    const leRibsAcc = new MeshAccumulator();
    const leCount = config.wingLeRibCount;
    for (let r = 0; r < leCount; r++) {
      const zAbs = rootZ + ((tipZ * 0.95 - rootZ) * r) / Math.max(1, leCount - 1);
      const zCenter = zAbs * sign;
      const halfT = config.ribThickness * 0.42;
      const pts = buildAirfoilSegmentPts(zAbs, 0.015, mainU - 0.012, 8, config, 0.92);
      leRibsAcc.addAirfoilRibZ(pts.upper, pts.lower, zCenter - halfT, zCenter + halfT);
    }
    const leSampleZ = halfSpan * 0.72;
    components.push({
      id: `${prefix}_le_ribs`,
      name: `${sideLabel} Leading Edge Ribs (${leCount})`,
      shortLabel: side === 'port' ? 'LE ribs' : undefined,
      groupId: 'wing_assembly',
      subGroupId: `wing_${side}_group`,
      category: 'wing',
      subCategory: 'D-Box Nose Ribs',
      materialId: 'birch_ply',
      provenance: 'parametric_reconstructed',
      description: 'Forward D-box nose ribs shaping the wing leading edge ahead of the main spar.',
      stationInfo: `0% to ${(mainU * 100).toFixed(0)}% chord · ${leCount} stations`,
      explodeVector: [0.65, 0.45, explodeZ],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`${prefix}_main_spar`, `${prefix}_stringers`],
      mesh: leRibsAcc.build(),
      annotationAnchor:
        side === 'port'
          ? [
              getWingWorldX(leSampleZ, mainU * 0.45, config),
              getWingSurfaceY(leSampleZ, mainU * 0.45, config).yUpper + 0.02,
              -leSampleZ,
            ]
          : undefined,
      side,
    });

    // 5. Stub Ribs (trailing edge / inboard aft-of-aft-spar supporting ribs)
    const stubAcc = new MeshAccumulator();
    const stubCount = config.wingStubRibCount;
    for (let r = 0; r < stubCount; r++) {
      const zAbs = rootZ + ((aileronStartZ - 0.15 - rootZ) * r) / Math.max(1, stubCount - 1);
      const zCenter = zAbs * sign;
      const halfT = config.ribThickness * 0.38;
      const pts = buildAirfoilSegmentPts(zAbs, aftU + 0.012, 0.95, 6, config, 0.88);
      stubAcc.addAirfoilRibZ(pts.upper, pts.lower, zCenter - halfT, zCenter + halfT);
    }
    // Plus 3 short outboard tip stub ribs behind aft spar near wingtip
    for (let r = 0; r < 3; r++) {
      const zAbs = aileronEndZ + 0.1 + r * 0.18;
      if (zAbs < tipZ) {
        const zCenter = zAbs * sign;
        const pts = buildAirfoilSegmentPts(zAbs, aftU + 0.012, 0.94, 5, config, 0.88);
        stubAcc.addAirfoilRibZ(pts.upper, pts.lower, zCenter - 0.01, zCenter + 0.01);
      }
    }
    const stubSampleZ = halfSpan * 0.36;
    components.push({
      id: `${prefix}_stub_ribs`,
      name: `${sideLabel} Stub Ribs (${stubCount + 3})`,
      shortLabel: side === 'port' ? 'Stub ribs' : undefined,
      groupId: 'wing_assembly',
      subGroupId: `wing_${side}_group`,
      category: 'wing',
      subCategory: 'Trailing Stub Ribs',
      materialId: 'birch_ply',
      provenance: 'parametric_reconstructed',
      description: 'Short trailing-edge stub ribs aft of the aft spar supporting flaps and tip fairing.',
      stationInfo: `${(aftU * 100).toFixed(0)}% to 95% chord`,
      explodeVector: [-0.55, 0.3, explodeZ],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`${prefix}_aft_spar`],
      mesh: stubAcc.build(),
      annotationAnchor:
        side === 'port'
          ? [
              getWingWorldX(stubSampleZ, 0.82, config),
              getWingSurfaceY(stubSampleZ, 0.82, config).yUpper + 0.02,
              -stubSampleZ,
            ]
          : undefined,
      side,
    });

    // 6. Wing Wooden Stringers (upper & lower spanwise stringers + leading edge nose member)
    const stringerAcc = new MeshAccumulator();
    const sCount = config.wingStringerCount;
    const spanSteps = 18;
    for (let si = 0; si < sCount; si++) {
      const u = mainU + 0.06 + ((aftU - mainU - 0.12) * si) / Math.max(1, sCount - 1);
      const upperPath: [number, number, number][] = [];
      const lowerPath: [number, number, number][] = [];
      for (let k = 0; k <= spanSteps; k++) {
        const za = rootZ + ((tipZ * 0.95 - rootZ) * k) / spanSteps;
        const x = getWingWorldX(za, u, config);
        const surf = getWingSurfaceY(za, u, config);
        upperPath.push([x, surf.yUpper - 0.014, za * sign]);
        lowerPath.push([x, surf.yLower + 0.014, za * sign]);
      }
      stringerAcc.addBeamAlongPath(upperPath, 0.013, 0.013);
      stringerAcc.addBeamAlongPath(lowerPath, 0.013, 0.013);
    }
    // Leading edge wooden nose spar/stringer
    const lePath: [number, number, number][] = [];
    for (let k = 0; k <= spanSteps; k++) {
      const za = rootZ + ((tipZ * 0.96 - rootZ) * k) / spanSteps;
      const x = getWingWorldX(za, 0.02, config);
      const surf = getWingSurfaceY(za, 0.02, config);
      lePath.push([x, surf.yCamber, za * sign]);
    }
    stringerAcc.addBeamAlongPath(lePath, 0.018, 0.018);

    const strSampleZ = halfSpan * 0.64;
    const strSampleU = (mainU + aftU) * 0.5;
    components.push({
      id: `${prefix}_stringers`,
      name: `${sideLabel} Wooden Stringers`,
      shortLabel: side === 'port' ? 'Stringers' : undefined,
      groupId: 'wing_assembly',
      subGroupId: `wing_${side}_group`,
      category: 'wing',
      subCategory: 'Spanwise Stringers',
      materialId: 'spruce_stringer',
      provenance: 'parametric_reconstructed',
      description: 'Longitudinal spruce stringers running spanwise across upper and lower rib contours.',
      stationInfo: `${sCount} upper + ${sCount} lower + LE nose member`,
      explodeVector: [0, 1.05, explodeZ],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`${prefix}_main_ribs`, `${prefix}_le_ribs`],
      mesh: stringerAcc.build(),
      annotationAnchor:
        side === 'port'
          ? [
              getWingWorldX(strSampleZ, strSampleU, config),
              getWingSurfaceY(strSampleZ, strSampleU, config).yUpper,
              -strSampleZ,
            ]
          : undefined,
      side,
    });

    // 7. Aileron Assembly (Aileron Spar, Aileron Ribs, Aileron Trim Tab)
    const aileronSparAcc = buildBoxSparMesh(
      sign,
      aftU + 0.045,
      aileronStartZ,
      aileronEndZ,
      config.sparFlangeThickness * 0.52,
      config.ribThickness * 0.65,
      config
    );
    components.push({
      id: `${prefix}_aileron_spar`,
      name: `${sideLabel} Aileron Spar`,
      groupId: 'wing_assembly',
      subGroupId: `wing_${side}_aileron`,
      category: 'wing',
      subCategory: 'Control Surface Spar',
      materialId: 'spruce_spar',
      provenance: 'parametric_reconstructed',
      description: 'Forward D-nose spar of the outboard aileron control surface.',
      stationInfo: `Span ${aileronStartZ.toFixed(2)}m to ${aileronEndZ.toFixed(2)}m`,
      explodeVector: [-0.85, 0.2, explodeZ * 1.1],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`${prefix}_aft_spar`, `${prefix}_aileron_ribs`],
      mesh: aileronSparAcc.build(),
      side,
    });

    const aileronRibsAcc = new MeshAccumulator();
    const ailCount = config.aileronRibCount;
    for (let r = 0; r < ailCount; r++) {
      const zAbs = aileronStartZ + ((aileronEndZ - aileronStartZ) * r) / Math.max(1, ailCount - 1);
      const zc = zAbs * sign;
      const pts = buildAirfoilSegmentPts(zAbs, aftU + 0.055, 0.98, 5, config, 0.86);
      aileronRibsAcc.addAirfoilRibZ(pts.upper, pts.lower, zc - 0.01, zc + 0.01);
    }
    const ailSampleZ = (aileronStartZ + aileronEndZ) * 0.52;
    components.push({
      id: `${prefix}_aileron_ribs`,
      name: `${sideLabel} Aileron Ribs (${ailCount})`,
      shortLabel: side === 'port' ? 'Aileron ribs' : undefined,
      groupId: 'wing_assembly',
      subGroupId: `wing_${side}_aileron`,
      category: 'wing',
      subCategory: 'Control Surface Ribs',
      materialId: 'birch_ply',
      provenance: 'parametric_reconstructed',
      description: 'Internal wooden ribs forming the outboard aileron aerodynamic profile.',
      stationInfo: `${ailCount} ribs · Span ${(aileronEndZ - aileronStartZ).toFixed(2)}m`,
      explodeVector: [-0.95, 0.25, explodeZ * 1.15],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`${prefix}_aileron_spar`, `${prefix}_aileron_trim_tab`],
      mesh: aileronRibsAcc.build(),
      annotationAnchor:
        side === 'port'
          ? [
              getWingWorldX(ailSampleZ, 0.84, config),
              getWingSurfaceY(ailSampleZ, 0.84, config).yUpper + 0.01,
              -ailSampleZ,
            ]
          : undefined,
      side,
    });

    // Aileron Trim Tab (inboard section of aileron trailing edge)
    const trimAcc = new MeshAccumulator();
    const trimZ0 = aileronStartZ + 0.12;
    const trimZ1 = aileronStartZ + (aileronEndZ - aileronStartZ) * 0.36;
    const trimSegments = 6;
    for (let i = 0; i < trimSegments; i++) {
      const za0 = trimZ0 + ((trimZ1 - trimZ0) * i) / trimSegments;
      const za1 = trimZ0 + ((trimZ1 - trimZ0) * (i + 1)) / trimSegments;
      const z0 = za0 * sign;
      const z1 = za1 * sign;
      const zMin = Math.min(z0, z1);
      const zMax = Math.max(z0, z1);

      const xFront0 = getWingWorldX(za0, 0.90, config);
      const xBack0 = getWingWorldX(za0, 1.03, config);
      const xFront1 = getWingWorldX(za1, 0.90, config);
      const xBack1 = getWingWorldX(za1, 1.03, config);
      const y0 = getWingSurfaceY(za0, 0.95, config).yCamber;
      const y1 = getWingSurfaceY(za1, 0.95, config).yCamber;
      const halfH = 0.012;

      trimAcc.addHexahedron(
        [xFront0, y0 + halfH, zMin],
        [xBack0, y0 + halfH * 0.4, zMin],
        [xBack0, y0 - halfH * 0.4, zMin],
        [xFront0, y0 - halfH, zMin],
        [xFront1, y1 + halfH, zMax],
        [xBack1, y1 + halfH * 0.4, zMax],
        [xBack1, y1 - halfH * 0.4, zMax],
        [xFront1, y1 - halfH, zMax]
      );
    }
    const trimMidZ = (trimZ0 + trimZ1) * 0.5;
    components.push({
      id: `${prefix}_aileron_trim_tab`,
      name: `${sideLabel} Aileron Trim Tab`,
      shortLabel: side === 'port' ? 'Aileron trim tab' : undefined,
      groupId: 'wing_assembly',
      subGroupId: `wing_${side}_aileron`,
      category: 'wing',
      subCategory: 'Trim Tab',
      materialId: 'hardwood_reinforce',
      provenance: 'parametric_reconstructed',
      description: 'Hinged trailing-edge roll trim tab mounted on the inboard aileron.',
      stationInfo: `Span ${trimZ0.toFixed(2)}m to ${trimZ1.toFixed(2)}m`,
      explodeVector: [-1.25, 0.25, explodeZ * 1.15],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`${prefix}_aileron_ribs`],
      mesh: trimAcc.build(),
      annotationAnchor:
        side === 'port'
          ? [getWingWorldX(trimMidZ, 0.97, config), getWingSurfaceY(trimMidZ, 0.97, config).yCamber, -trimMidZ]
          : undefined,
      side,
    });

    // 8. Wing Structural Reinforcements (Nacelle bay box gussets & root spar fittings)
    const reinfAcc = new MeshAccumulator();
    const nacelleZ = 2.42;
    for (const zStation of [rootZ + 0.05, nacelleZ - 0.36, nacelleZ + 0.36]) {
      const zc = zStation * sign;
      const xMain = getWingWorldX(zStation, mainU, config);
      const xAft = getWingWorldX(zStation, aftU, config);
      const sMain = getWingSurfaceY(zStation, mainU, config);
      const sAft = getWingSurfaceY(zStation, aftU, config);
      reinfAcc.addSegmentHexahedron(
        [xMain, sMain.yLower + 0.03, zc],
        [xAft, sAft.yUpper - 0.03, zc],
        0.025,
        0.025
      );
      reinfAcc.addSegmentHexahedron(
        [xMain, sMain.yUpper - 0.03, zc],
        [xAft, sAft.yLower + 0.03, zc],
        0.025,
        0.025
      );
    }
    components.push({
      id: `${prefix}_reinforcements`,
      name: `${sideLabel} Wing Reinforcements`,
      groupId: 'wing_assembly',
      subGroupId: `wing_${side}_group`,
      category: 'wing',
      subCategory: 'Hardwood Gussets & Nacelle Mounts',
      materialId: 'hardwood_reinforce',
      provenance: 'parametric_reconstructed',
      description: 'Diagonal ash/hardwood box gussets reinforcing wing root and engine nacelle bays.',
      stationInfo: `Root station + Engine nacelle bay at |z|=${nacelleZ.toFixed(2)}m`,
      explodeVector: [0, 0.55, explodeZ * 0.5],
      isExternalSkin: false,
      skinRegion: 'none',
      connectedIds: [`${prefix}_main_spar`, `${prefix}_aft_spar`],
      mesh: reinfAcc.build(),
      side,
    });

    // 9. Wing Plywood Skins (Upper & Lower)
    const upperSkinAcc = buildWingSkinShell(sign, true, rootZ, tipZ, config);
    components.push({
      id: `${prefix}_skin_upper`,
      name: `${sideLabel} Upper Plywood Skin`,
      groupId: 'wing_assembly',
      subGroupId: `wing_${side}_skin`,
      category: 'wing',
      subCategory: 'External Plywood Skin',
      materialId: 'camo_skin',
      provenance: 'parametric_reconstructed',
      description: 'Upper stressed birch plywood airfoil skin with RAF camouflage finish.',
      stationInfo: `Upper airfoil envelope · Chord ${getWingChordAtSpan(rootZ, config).toFixed(2)}m -> ${getWingChordAtSpan(tipZ, config).toFixed(2)}m`,
      explodeVector: [0, 1.8, explodeZ],
      isExternalSkin: true,
      skinRegion: side === 'port' ? 'wing_port_upper' : 'wing_stbd_upper',
      connectedIds: [`${prefix}_main_ribs`, `${prefix}_stringers`],
      mesh: upperSkinAcc.build(),
      side,
    });

    const lowerSkinAcc = buildWingSkinShell(sign, false, rootZ, tipZ, config);
    components.push({
      id: `${prefix}_skin_lower`,
      name: `${sideLabel} Lower Plywood Skin`,
      groupId: 'wing_assembly',
      subGroupId: `wing_${side}_skin`,
      category: 'wing',
      subCategory: 'External Plywood Skin',
      materialId: 'ply_skin_outer',
      provenance: 'parametric_reconstructed',
      description: 'Lower stressed birch plywood wing skin shell.',
      stationInfo: `Lower airfoil envelope · Span ${rootZ.toFixed(2)}m to ${tipZ.toFixed(2)}m`,
      explodeVector: [0, -1.5, explodeZ],
      isExternalSkin: true,
      skinRegion: side === 'port' ? 'wing_port_lower' : 'wing_stbd_lower',
      connectedIds: [`${prefix}_main_ribs`, `${prefix}_stringers`],
      mesh: lowerSkinAcc.build(),
      side,
    });
  }

  return components;
}
