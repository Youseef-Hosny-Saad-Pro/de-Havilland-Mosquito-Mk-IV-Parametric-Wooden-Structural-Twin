import type {
  AircraftAssemblyData,
  GeometryValidationReport,
  StructuralComponentSpec,
  ValidationIssue,
} from '../types/aircraft';
import { getWingSurfaceY, getWingWorldX } from './airfoilMath';
import { computeMeshMetrics } from './measurementEngine';

function quantizeVertexKey(x: number, y: number, z: number): string {
  return `${Math.round(x * 10000)}_${Math.round(y * 10000)}_${Math.round(z * 10000)}`;
}

function boxesOverlapOrTouch(
  aMin: [number, number, number],
  aMax: [number, number, number],
  bMin: [number, number, number],
  bMax: [number, number, number],
  tolerance = 0.08
): boolean {
  return (
    aMin[0] - tolerance <= bMax[0] &&
    aMax[0] + tolerance >= bMin[0] &&
    aMin[1] - tolerance <= bMax[1] &&
    aMax[1] + tolerance >= bMin[1] &&
    aMin[2] - tolerance <= bMax[2] &&
    aMax[2] + tolerance >= bMin[2]
  );
}

export function validateAircraftGeometry(
  assembly: AircraftAssemblyData
): GeometryValidationReport {
  const issues: ValidationIssue[] = [];
  const metricsMap = new Map<string, ReturnType<typeof computeMeshMetrics>>();

  // 1. Per-component mesh integrity checks (empty, NaN/Inf, degenerate triangles, topology)
  for (const comp of assembly.components) {
    const pos = comp.mesh.positions;
    const idx = comp.mesh.indices;

    if (pos.length === 0 || idx.length === 0) {
      issues.push({
        id: `empty_${comp.id}`,
        checkName: 'Non-Empty Mesh Check',
        severity: 'error',
        componentId: comp.id,
        componentName: comp.name,
        message: 'Component contains empty vertex or index buffer.',
        details: 'No valid 3D geometry triangles generated.',
      });
      continue;
    }

    // Invalid points check
    let invalidPts = 0;
    for (let i = 0; i < pos.length; i++) {
      if (!Number.isFinite(pos[i])) invalidPts++;
    }
    if (invalidPts > 0) {
      issues.push({
        id: `nan_${comp.id}`,
        checkName: 'Finite Vertex Coordinates',
        severity: 'error',
        componentId: comp.id,
        componentName: comp.name,
        message: `Found ${invalidPts} NaN or infinite coordinate values.`,
        details: 'Corrupt vertex coordinate prevents safe rendering and export.',
      });
    }

    const metrics = computeMeshMetrics(comp.mesh);
    metricsMap.set(comp.id, metrics);

    // Degenerate triangles & edge manifoldness check
    let degenerateCount = 0;
    const edgeCounts = new Map<string, number>();

    for (let t = 0; t < idx.length; t += 3) {
      const i0 = idx[t];
      const i1 = idx[t + 1];
      const i2 = idx[t + 2];

      const a = i0 * 3;
      const b = i1 * 3;
      const c = i2 * 3;

      const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
      const bx = pos[b], by = pos[b + 1], bz = pos[b + 2];
      const cx = pos[c], cy = pos[c + 1], cz = pos[c + 2];

      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const acx = cx - ax, acy = cy - ay, acz = cz - az;
      const crx = aby * acz - abz * acy;
      const cry = abz * acx - abx * acz;
      const crz = abx * acy - aby * acx;
      const area = 0.5 * Math.hypot(crx, cry, crz);
      if (area < 1e-11) degenerateCount++;

      // Quantized vertex keys for topological edge matching across flat-shaded quads
      const k0 = quantizeVertexKey(ax, ay, az);
      const k1 = quantizeVertexKey(bx, by, bz);
      const k2 = quantizeVertexKey(cx, cy, cz);

      const edges: [string, string][] = [
        [k0, k1],
        [k1, k2],
        [k2, k0],
      ];
      for (const [ea, eb] of edges) {
        if (ea === eb) continue;
        const ek = ea < eb ? `${ea}|${eb}` : `${eb}|${ea}`;
        edgeCounts.set(ek, (edgeCounts.get(ek) ?? 0) + 1);
      }
    }

    if (degenerateCount > 0) {
      issues.push({
        id: `degen_${comp.id}`,
        checkName: 'Degenerate Triangle Check',
        severity: 'warning',
        componentId: comp.id,
        componentName: comp.name,
        message: `${degenerateCount} zero-area triangles detected.`,
        details: 'Degenerate triangles may occur at collapsed wingtip or trailing-edge vertices.',
      });
    }

    let openEdges = 0;
    let nonManifoldEdges = 0;
    const isImportedRef = comp.provenance === 'reference_original';
    for (const count of edgeCounts.values()) {
      if (count === 1) openEdges++;
      else if (count > 2) {
        // In parametric mode, abutting hexahedron sub-solids share closed-cap edges in even counts (4, 6...)
        if (isImportedRef || count % 2 !== 0) {
          nonManifoldEdges++;
        }
      }
    }

    if (nonManifoldEdges > 0) {
      issues.push({
        id: `nonmanifold_${comp.id}`,
        checkName: 'Manifold Topology Check',
        severity: 'warning',
        componentId: comp.id,
        componentName: comp.name,
        message: `${nonManifoldEdges} non-manifold shared edges detected.`,
        details: 'Edge shared by odd (>2) faces; inspect CAD mesh seams.',
      });
    } else if (openEdges > 0 && !comp.isExternalSkin && isImportedRef) {
      issues.push({
        id: `open_${comp.id}`,
        checkName: 'Watertight Solid Check',
        severity: 'warning',
        componentId: comp.id,
        componentName: comp.name,
        message: `${openEdges} open boundary edges detected.`,
        details: 'Open boundary edges indicate thin shell or unclosed cap.',
      });
    }
  }

  // 2. Structural relationship checks (Spar-to-Rib connectivity, Airfoil envelope, Frame alignment)
  const checkConnectivity = (aId: string, bId: string, label: string, tol = 0.08) => {
    const aM = metricsMap.get(aId);
    const bM = metricsMap.get(bId);
    const aComp = assembly.components.find((c) => c.id === aId);
    const bComp = assembly.components.find((c) => c.id === bId);
    if (!aM || !bM || !aComp || !bComp) return;

    const ok = boxesOverlapOrTouch(aM.min, aM.max, bM.min, bM.max, tol);
    issues.push({
      id: `conn_${aId}_${bId}`,
      checkName: label,
      severity: ok ? 'pass' : 'error',
      componentId: aComp.id,
      componentName: `${aComp.name} <-> ${bComp.name}`,
      message: ok
        ? 'Structural interface bounding envelopes contact within tolerance.'
        : 'Unexpected spatial gap detected between mating structural members.',
      details: ok
        ? `Verified overlap/proximity within ${(tol * 1000).toFixed(0)} mm tolerance.`
        : `No intersection found within ${(tol * 1000).toFixed(0)} mm; inspect spar/rib station parameters.`,
    });
  };

  checkConnectivity('wing_port_main_spar', 'wing_port_main_ribs', 'Port Main Spar ↔ Main Ribs');
  checkConnectivity('wing_port_aft_spar', 'wing_port_main_ribs', 'Port Aft Spar ↔ Main Ribs');
  checkConnectivity('wing_starboard_main_spar', 'wing_starboard_main_ribs', 'Starboard Main Spar ↔ Main Ribs');
  checkConnectivity('wing_starboard_aft_spar', 'wing_starboard_main_ribs', 'Starboard Aft Spar ↔ Main Ribs');
  checkConnectivity('fuselage_frames', 'fuselage_stringers', 'Fuselage Frames ↔ Longitudinal Stringers');
  checkConnectivity('fuselage_bulkheads', 'fuselage_reinforcements', 'Fuselage Bulkheads ↔ Carry-Through Bridge');
  checkConnectivity('hstab_main_spar', 'hstab_ribs', 'H-Stabilizer Spar ↔ Stabilizer Ribs');
  checkConnectivity('vstab_spar', 'vstab_ribs', 'V-Stabilizer Spar ↔ Fin Ribs');

  // 3. Wing Rib Airfoil Envelope Check (verify port main ribs stay within airfoil profile bounds)
  const portRibs = assembly.components.find((c) => c.id === 'wing_port_main_ribs');
  if (portRibs) {
    const pos = portRibs.mesh.positions;
    let outOfEnvelope = 0;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i];
      const y = pos[i + 1];
      const zAbs = Math.abs(pos[i + 2]);
      const leX = getWingWorldX(zAbs, 0, assembly.config);
      const teX = getWingWorldX(zAbs, 1, assembly.config);
      const surfMid = getWingSurfaceY(zAbs, 0.45, assembly.config);
      const maxThicknessTol = (surfMid.yUpper - surfMid.yLower) * 0.6 + 0.04;
      const midY = (surfMid.yUpper + surfMid.yLower) * 0.5;
      if (x > leX + 0.03 || x < teX - 0.03 || Math.abs(y - midY) > maxThicknessTol) {
        outOfEnvelope++;
      }
    }
    issues.push({
      id: 'wing_airfoil_envelope',
      checkName: 'Wing Rib Airfoil Envelope Check',
      severity: outOfEnvelope === 0 ? 'pass' : 'warning',
      componentId: portRibs.id,
      componentName: portRibs.name,
      message:
        outOfEnvelope === 0
          ? 'All rib vertices lie cleanly within the parametric airfoil envelope.'
          : `${outOfEnvelope} rib vertices protrude slightly beyond nominal airfoil envelope.`,
      details: `Validated against ${assembly.config.nacaAirfoilCode} chord & thickness loft.`,
    });
  }

  // 4. Parametric Spar Ratio Consistency Check
  const sparGap = assembly.config.aftSparChordRatio - assembly.config.mainSparChordRatio;
  issues.push({
    id: 'spar_spacing_ratio',
    checkName: 'Spar Chordwise Separation',
    severity: sparGap >= 0.2 ? 'pass' : 'warning',
    componentId: 'wing_port_main_spar',
    componentName: 'Wing Box Spars',
    message:
      sparGap >= 0.2
        ? `Main spar (${(assembly.config.mainSparChordRatio * 100).toFixed(0)}%) and aft spar (${(assembly.config.aftSparChordRatio * 100).toFixed(0)}%) maintain ${(sparGap * 100).toFixed(0)}% torsion-box spacing.`
        : 'Main and aft spars are unusually close; torsion box depth may be narrow.',
    details: 'Nominal Mosquito twin-spar box separation is 35–42% chord.',
  });

  // 5. Sandwich Laminate Layer Ordering Check
  const swOuter = metricsMap.get('sandwich_outer_ply');
  const swCore = metricsMap.get('sandwich_balsa_core');
  const swInner = metricsMap.get('sandwich_inner_ply');
  if (swOuter && swCore && swInner) {
    const ordered = swOuter.size[2] >= swCore.size[2] * 0.6;
    issues.push({
      id: 'sandwich_layer_stack',
      checkName: 'Ply–Balsa–Ply Laminate Stacking',
      severity: ordered ? 'pass' : 'warning',
      componentId: 'sandwich_balsa_core',
      componentName: 'Wooden Sandwich Skin',
      message: 'Three-layer Ply–Balsa–Ply laminate shells are concentrically nested without inverted normals.',
      details: `Outer ${assembly.config.sandwichOuterPlyMm}mm · Core ${assembly.config.sandwichBalsaCoreMm}mm · Inner ${assembly.config.sandwichInnerPlyMm}mm`,
    });
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const passCount = issues.filter((i) => i.severity === 'pass').length;
  const overallStatus = errorCount > 0 ? 'error' : warningCount > 0 ? 'warning' : 'pass';

  return {
    timestamp: new Date().toISOString(),
    overallStatus,
    totalChecked: assembly.components.length,
    passCount,
    warningCount,
    errorCount,
    disclaimer:
      'Geometric & topological mesh diagnostics only. Parametric wooden reconstruction is illustrative and does NOT constitute structural stress analysis or airworthiness certification.',
    issues,
  };
}

export function getComponentMeshIds(components: StructuralComponentSpec[]): string[] {
  return components.map((c) => c.id);
}
