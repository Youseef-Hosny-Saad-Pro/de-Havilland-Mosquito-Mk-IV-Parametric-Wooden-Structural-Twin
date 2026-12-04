import type {
  ComponentMeasurement,
  MeshBufferData,
  ParametricAircraftConfig,
  StructuralComponentSpec,
} from '../types/aircraft';
import { getWingHalfSpan } from './airfoilMath';

export interface RawMeshMetrics {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
  center: [number, number, number];
  surfaceArea: number;
  volume: number;
  vertexCount: number;
  triangleCount: number;
}

export function computeMeshMetrics(mesh: MeshBufferData): RawMeshMetrics {
  const pos = mesh.positions;
  const idx = mesh.indices;
  const vertexCount = pos.length / 3;
  const triangleCount = idx.length / 3;

  if (vertexCount === 0 || triangleCount === 0) {
    return {
      min: [0, 0, 0],
      max: [0, 0, 0],
      size: [0, 0, 0],
      center: [0, 0, 0],
      surfaceArea: 0,
      volume: 0,
      vertexCount,
      triangleCount,
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i];
    const y = pos[i + 1];
    const z = pos[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  let surfaceArea = 0;
  let signedVolume6 = 0;

  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3;
    const b = idx[t + 1] * 3;
    const c = idx[t + 2] * 3;

    const ax = pos[a];
    const ay = pos[a + 1];
    const az = pos[a + 2];
    const bx = pos[b];
    const by = pos[b + 1];
    const bz = pos[b + 2];
    const cx = pos[c];
    const cy = pos[c + 1];
    const cz = pos[c + 2];

    // Cross product (b - a) x (c - a)
    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const acx = cx - ax;
    const acy = cy - ay;
    const acz = cz - az;

    const crx = aby * acz - abz * acy;
    const cry = abz * acx - abx * acz;
    const crz = abx * acy - aby * acx;
    surfaceArea += 0.5 * Math.hypot(crx, cry, crz);

    // Signed tetrahedron volume * 6
    const bcx = by * cz - bz * cy;
    const bcy = bz * cx - bx * cz;
    const bcz = bx * cy - by * cx;
    signedVolume6 += ax * bcx + ay * bcy + az * bcz;
  }

  const sx = maxX - minX;
  const sy = maxY - minY;
  const sz = maxZ - minZ;

  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    size: [sx, sy, sz],
    center: [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5],
    surfaceArea,
    volume: Math.abs(signedVolume6) / 6,
    vertexCount,
    triangleCount,
  };
}

export function measureComponent(
  component: StructuralComponentSpec,
  config: ParametricAircraftConfig
): ComponentMeasurement {
  const m = computeMeshMetrics(component.mesh);
  const sortedDims = [...m.size].sort((a, b) => b - a);
  const length = sortedDims[0];
  const width = sortedDims[1];
  const thickness = sortedDims[2];

  let orientationDesc = 'Aligned to airframe axes';
  if (m.size[2] > m.size[0] * 1.5 && m.size[2] > m.size[1] * 1.5) {
    orientationDesc = 'Spanwise (Z-dominant)';
  } else if (m.size[0] > m.size[1] * 1.5 && m.size[0] > m.size[2] * 1.5) {
    orientationDesc = 'Longitudinal / Chordwise (X-dominant)';
  } else if (m.size[1] > m.size[0] * 1.4 && m.size[1] > m.size[2] * 1.4) {
    orientationDesc = 'Vertical (Y-dominant)';
  }

  const result: ComponentMeasurement = {
    componentId: component.id,
    name: component.name,
    category: component.category,
    provenance: component.provenance,
    length,
    width,
    thickness,
    boundingBox: {
      min: m.min,
      max: m.max,
      size: m.size,
      center: m.center,
    },
    surfaceArea: m.surfaceArea,
    volume: m.volume,
    vertexCount: m.vertexCount,
    triangleCount: m.triangleCount,
    connectedCount: component.connectedIds.length,
    position: m.center,
    orientationDesc,
  };

  if (component.category === 'wing') {
    const halfSpan = getWingHalfSpan(config);
    const ribSpacing = (halfSpan * 0.95 - 0.56) / Math.max(1, config.wingMainRibCount - 1);
    result.wingMetrics = {
      wingSpan: config.wingSpan,
      ribSpacing,
      mainSparPercent: Math.round(config.mainSparChordRatio * 100),
      aftSparPercent: Math.round(config.aftSparChordRatio * 100),
      rootChord: config.wingRootChord,
      tipChord: config.wingTipChord,
      airfoilCode: config.nacaAirfoilCode,
    };
  }

  if (component.category === 'fuselage' || component.category === 'sandwich_laminate') {
    const frameSpacing =
      (config.fuselageLength - 0.7) / Math.max(1, config.fuselageFrameCount - 1);
    result.fuselageMetrics = {
      fuselageLength: config.fuselageLength,
      frameSpacing,
      frameCount: config.fuselageFrameCount,
      bulkheadCount: config.fuselageBulkheadCount,
      stringerCount: config.fuselageStringerCount,
      maxCrossSection: `${(config.fuselageMaxRadiusZ * 2).toFixed(2)}m × ${(config.fuselageMaxRadiusY * 2).toFixed(2)}m`,
    };
  }

  return result;
}
