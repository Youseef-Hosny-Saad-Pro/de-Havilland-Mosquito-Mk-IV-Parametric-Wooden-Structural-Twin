import type { ParametricAircraftConfig } from '../types/aircraft';

export interface AirfoilPoint {
  xNorm: number; // 0 (leading edge) to 1 (trailing edge)
  yUpper: number; // normalized thickness/camber above chord
  yLower: number; // normalized thickness/camber below chord
}

/**
 * Evaluates a NACA 4-digit modified RAF-34 style airfoil at normalized chord x in [0, 1].
 * Returns upper and lower Y offsets normalized by chord length.
 */
export function evaluateAirfoilAt(
  xNorm: number,
  maxCamber = 0.02,
  camberPos = 0.38,
  maxThickness = 0.14
): AirfoilPoint {
  const x = Math.max(0, Math.min(1, xNorm));
  // NACA thickness distribution (closed trailing edge coefficient -0.1036)
  const yt =
    5 *
    maxThickness *
    (0.2969 * Math.sqrt(x) -
      0.126 * x -
      0.3516 * x * x +
      0.2843 * x * x * x -
      0.1036 * x * x * x * x);

  let yc = 0;
  let dycDx = 0;
  if (maxCamber > 0 && camberPos > 0 && camberPos < 1) {
    if (x < camberPos) {
      yc = (maxCamber / (camberPos * camberPos)) * (2 * camberPos * x - x * x);
      dycDx = ((2 * maxCamber) / (camberPos * camberPos)) * (camberPos - x);
    } else {
      const denom = (1 - camberPos) * (1 - camberPos);
      yc = (maxCamber / denom) * (1 - 2 * camberPos + 2 * camberPos * x - x * x);
      dycDx = ((2 * maxCamber) / denom) * (camberPos - x);
    }
  }

  const theta = Math.atan(dycDx);
  const yUpper = yc + yt * Math.cos(theta);
  const yLower = yc - yt * Math.cos(theta);
  return { xNorm: x, yUpper, yLower };
}

/**
 * Returns wing half-span in meters.
 */
export function getWingHalfSpan(config: ParametricAircraftConfig): number {
  return config.wingSpan * 0.5;
}

/**
 * Evaluates local chord length at spanwise distance |z| from aircraft centerline.
 * Uses Mosquito-style straight leading-edge/tapered trailing-edge planform with elliptical tip rounding.
 */
export function getWingChordAtSpan(zAbs: number, config: ParametricAircraftConfig): number {
  const halfSpan = getWingHalfSpan(config);
  const t = Math.max(0, Math.min(1, zAbs / halfSpan));
  // Smooth Mosquito taper with gentle tip rounding in the last 10%
  const baseChord = config.wingRootChord + (config.wingTipChord - config.wingRootChord) * t;
  if (t > 0.92) {
    const tipT = (t - 0.92) / 0.08;
    const roundFactor = Math.sqrt(Math.max(0.08, 1 - tipT * tipT * 0.72));
    return baseChord * roundFactor;
  }
  return baseChord;
}

/**
 * Evaluates airfoil thickness-to-chord ratio along span (15% at root -> 10% at tip).
 */
export function getWingThicknessRatioAtSpan(zAbs: number, config: ParametricAircraftConfig): number {
  const halfSpan = getWingHalfSpan(config);
  const t = Math.max(0, Math.min(1, zAbs / halfSpan));
  return 0.15 - 0.05 * t;
}

/**
 * Evaluates leading-edge X coordinate (+X forward) at spanwise distance |z|.
 * Mosquito wing has slight leading edge sweepback from root to tip and strong trailing-edge forward taper.
 */
export function getWingLeadingEdgeX(zAbs: number, config: ParametricAircraftConfig): number {
  const halfSpan = getWingHalfSpan(config);
  const t = Math.max(0, Math.min(1, zAbs / halfSpan));
  const rootLeX = 1.05;
  const tipLeSweep = -0.32; // slight sweepback
  return rootLeX + tipLeSweep * t;
}

/**
 * Converts normalized chord station u in [0, 1] (0=LE, 1=TE) at span |z| to world X (+X forward).
 */
export function getWingWorldX(zAbs: number, uNorm: number, config: ParametricAircraftConfig): number {
  const leX = getWingLeadingEdgeX(zAbs, config);
  const chord = getWingChordAtSpan(zAbs, config);
  return leX - uNorm * chord;
}

/**
 * Evaluates wing centerline Y height (mid-shoulder wing + dihedral) at spanwise distance |z|.
 */
export function getWingDihedralY(zAbs: number, config: ParametricAircraftConfig): number {
  const dihedralRad = (config.wingDihedralDeg * Math.PI) / 180;
  const rootY = -0.06; // mid-wing shoulder mount
  return rootY + Math.max(0, zAbs - 0.55) * Math.tan(dihedralRad);
}

/**
 * Evaluates world Y (upper/lower surface) at span |z| and normalized chord uNorm in [0, 1].
 */
export function getWingSurfaceY(
  zAbs: number,
  uNorm: number,
  config: ParametricAircraftConfig
): { yUpper: number; yLower: number; yCamber: number } {
  const chord = getWingChordAtSpan(zAbs, config);
  const tc = getWingThicknessRatioAtSpan(zAbs, config);
  const pt = evaluateAirfoilAt(uNorm, 0.02, 0.38, tc);
  const baseY = getWingDihedralY(zAbs, config);
  return {
    yUpper: baseY + pt.yUpper * chord,
    yLower: baseY + pt.yLower * chord,
    yCamber: baseY + ((pt.yUpper + pt.yLower) * 0.5) * chord,
  };
}

export interface FuselageCrossSection {
  x: number;
  ry: number; // vertical half-height
  rz: number; // lateral half-width
  yc: number; // vertical centerline offset
}

/**
 * Evaluates Mosquito wooden monocoque oval fuselage cross-section at world X.
 * Nose is at +fuselageLength*0.5 (+6.17m), tailcone end at -fuselageLength*0.5 (-6.17m).
 */
export function getFuselageCrossSection(
  xWorld: number,
  config: ParametricAircraftConfig
): FuselageCrossSection {
  const halfLen = config.fuselageLength * 0.5;
  // s = 0 at nose (+halfLen), s = 1 at tail (-halfLen)
  const s = Math.max(0, Math.min(1, (halfLen - xWorld) / config.fuselageLength));

  let scaleY = 1;
  let scaleZ = 1;
  let yc = 0;

  if (s < 0.16) {
    // Streamlined nose cone from s=0..0.16
    const u = s / 0.16;
    const profile = Math.pow(Math.sin(u * Math.PI * 0.5), 0.72);
    scaleY = Math.max(0.08, profile * 0.88);
    scaleZ = Math.max(0.08, profile * 0.86);
    yc = -0.14 * (1 - u);
  } else if (s < 0.44) {
    // Cockpit & main wing carry-through bay
    const u = (s - 0.16) / 0.28;
    scaleY = 0.88 + 0.12 * Math.sin(u * Math.PI * 0.65);
    scaleZ = 0.86 + 0.14 * Math.sin(u * Math.PI * 0.65);
    yc = 0.02 * Math.sin(u * Math.PI);
  } else {
    // Graceful monocoque aft taper from mid-fuselage to tailpost
    const u = (s - 0.44) / 0.56;
    scaleY = Math.max(0.14, 1.0 - 0.82 * Math.pow(u, 1.25));
    scaleZ = Math.max(0.10, 1.0 - 0.88 * Math.pow(u, 1.22));
    yc = 0.20 * Math.pow(u, 1.35);
  }

  return {
    x: xWorld,
    ry: config.fuselageMaxRadiusY * scaleY,
    rz: config.fuselageMaxRadiusZ * scaleZ,
    yc,
  };
}
