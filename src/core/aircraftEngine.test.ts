import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_AIRCRAFT_CONFIG,
  DEFAULT_CUTAWAY_STATE,
} from '../types/aircraft';
import {
  evaluateAirfoilAt,
  getFuselageCrossSection,
  getWingChordAtSpan,
} from './airfoilMath';
import { buildCameraPresets } from './cameraPresets';
import { resolveComponentVisual } from './componentVisibility';
import {
  serializeBinarySTL,
  serializeComponentToVTP,
  serializeOBJAndMTL,
} from './exportManager';
import { validateAircraftGeometry } from './geometryValidator';
import { computeMeshMetrics, measureComponent } from './measurementEngine';
import { buildAircraftAssembly } from './structuralReconstructor';

test('airfoil profile has positive thickness and closed trailing edge', () => {
  const le = evaluateAirfoilAt(0.0);
  const mid = evaluateAirfoilAt(0.3);
  const te = evaluateAirfoilAt(1.0);

  assert.equal(le.yUpper, 0);
  assert.equal(le.yLower, 0);
  assert.ok(mid.yUpper > mid.yLower, 'mid-chord upper surface must exceed lower');
  assert.ok(Math.abs(te.yUpper - te.yLower) < 0.005, 'trailing edge should taper closed');
});

test('wing chord tapers smoothly from root to tip and fuselage cross section narrows at ends', () => {
  const rootC = getWingChordAtSpan(0, DEFAULT_AIRCRAFT_CONFIG);
  const tipC = getWingChordAtSpan(DEFAULT_AIRCRAFT_CONFIG.wingSpan * 0.5, DEFAULT_AIRCRAFT_CONFIG);
  assert.ok(rootC > tipC, 'root chord must exceed tip chord');

  const midSec = getFuselageCrossSection(0.5, DEFAULT_AIRCRAFT_CONFIG);
  const tailSec = getFuselageCrossSection(-5.8, DEFAULT_AIRCRAFT_CONFIG);
  assert.ok(midSec.ry > tailSec.ry && midSec.rz > tailSec.rz);
});

test('structural reconstructor builds complete wooden aircraft hierarchy', () => {
  const assembly = buildAircraftAssembly(DEFAULT_AIRCRAFT_CONFIG);
  assert.ok(assembly.components.length >= 40, 'should generate all wing, fuselage, tail, sandwich & nacelle parts');

  const ids = new Set(assembly.components.map((c) => c.id));
  for (const required of [
    'wing_port_main_spar',
    'wing_port_aft_spar',
    'wing_port_main_ribs',
    'wing_port_le_ribs',
    'wing_port_stub_ribs',
    'wing_port_stringers',
    'wing_port_aileron_ribs',
    'wing_port_aileron_trim_tab',
    'fuselage_frames',
    'fuselage_bulkheads',
    'fuselage_stringers',
    'fuselage_reinforcements',
    'sandwich_outer_ply',
    'sandwich_balsa_core',
    'sandwich_inner_ply',
    'hstab_main_spar',
    'hstab_ribs',
    'elevator_ribs',
    'elevator_trim_tab',
    'vstab_spar',
    'rudder_ribs',
    'rudder_trim_tab',
  ]) {
    assert.ok(ids.has(required), `Missing required structural component: ${required}`);
  }

  for (const comp of assembly.components) {
    assert.ok(comp.mesh.positions.length > 0, `${comp.id} must have vertices`);
    assert.ok(comp.mesh.indices.length > 0, `${comp.id} must have triangles`);
  }
});

test('measurement engine computes positive dimensions, surface area, and volume', () => {
  const assembly = buildAircraftAssembly(DEFAULT_AIRCRAFT_CONFIG);
  const spar = assembly.components.find((c) => c.id === 'wing_port_main_spar')!;
  const raw = computeMeshMetrics(spar.mesh);
  assert.ok(raw.surfaceArea > 1.0, 'main spar surface area should be > 1 m^2');
  assert.ok(raw.volume > 0.01, 'main spar volume should be positive');

  const measured = measureComponent(spar, DEFAULT_AIRCRAFT_CONFIG);
  assert.ok(measured.length > 6.0, 'port main spar span length should exceed 6m');
  assert.ok(measured.wingMetrics !== undefined);
  assert.equal(measured.wingMetrics?.mainSparPercent, 30);
});

test('geometry validator verifies structural connectivity and airfoil envelope without errors', () => {
  const assembly = buildAircraftAssembly(DEFAULT_AIRCRAFT_CONFIG);
  const report = validateAircraftGeometry(assembly);
  assert.equal(report.errorCount, 0, `Expected 0 structural errors, got: ${JSON.stringify(report.issues.filter((i) => i.severity === 'error'))}`);
  assert.ok(report.passCount >= 8, 'expected passing connectivity & envelope checks');
});

test('visibility resolver respects cutaway defaults, skeleton mode, and explode offsets', () => {
  const assembly = buildAircraftAssembly(DEFAULT_AIRCRAFT_CONFIG);
  const portUpperSkin = assembly.components.find((c) => c.id === 'wing_port_skin_upper')!;
  const stbdUpperSkin = assembly.components.find((c) => c.id === 'wing_starboard_skin_upper')!;
  const mainSpar = assembly.components.find((c) => c.id === 'wing_port_main_spar')!;

  const defPort = resolveComponentVisual(portUpperSkin, DEFAULT_CUTAWAY_STATE, new Set(), null);
  const defStbd = resolveComponentVisual(stbdUpperSkin, DEFAULT_CUTAWAY_STATE, new Set(), null);
  assert.equal(defPort.visible, false, 'port wing upper skin should be cutaway by default');
  assert.equal(defStbd.visible, true, 'starboard wing upper skin should be visible by default');

  const skelStbd = resolveComponentVisual(
    stbdUpperSkin,
    { ...DEFAULT_CUTAWAY_STATE, viewMode: 'skeleton' },
    new Set(),
    null
  );
  assert.equal(skelStbd.visible, false, 'skeleton mode must hide all external skins');

  const explodedSpar = resolveComponentVisual(
    mainSpar,
    { ...DEFAULT_CUTAWAY_STATE, viewMode: 'exploded', explodeIntensity: 0.8 },
    new Set(),
    null
  );
  assert.ok(
    Math.hypot(...explodedSpar.explodeOffset) > 0.1,
    'exploded mode must offset structural groups'
  );
});

test('camera presets generate 8 distinct presets derived from aircraft geometry', () => {
  const presets = buildCameraPresets(DEFAULT_AIRCRAFT_CONFIG);
  assert.equal(presets.length, 8);
  const codes = presets.map((p) => p.code);
  assert.deepEqual(codes, ['01', '02', '03', '04', '05', '06', '07', '08']);
});

test('STL, OBJ/MTL, and VTP exporters produce valid non-empty formats', () => {
  const assembly = buildAircraftAssembly(DEFAULT_AIRCRAFT_CONFIG);
  const subset = assembly.components.slice(0, 3);

  const stlBuf = serializeBinarySTL(subset);
  const view = new DataView(stlBuf);
  const triCount = view.getUint32(80, true);
  assert.ok(triCount > 0);
  assert.equal(stlBuf.byteLength, 84 + triCount * 50);

  const { obj, mtl } = serializeOBJAndMTL(subset);
  assert.ok(obj.includes('o wing_port_main_spar'));
  assert.ok(mtl.includes('newmtl spruce_spar'));

  const vtp = serializeComponentToVTP(subset[0]);
  assert.ok(vtp.includes('<VTKFile type="PolyData"'));
  assert.ok(vtp.includes('NumberOfPolys='));
});
