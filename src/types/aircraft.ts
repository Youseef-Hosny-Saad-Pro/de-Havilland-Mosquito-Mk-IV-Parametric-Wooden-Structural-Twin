export type MaterialId =
  | 'spruce_spar'
  | 'birch_ply'
  | 'spruce_stringer'
  | 'balsa_core'
  | 'hardwood_reinforce'
  | 'ply_skin_outer'
  | 'ply_skin_inner'
  | 'camo_skin'
  | 'metal_fitting'
  | 'canopy_glass'
  | 'rubber_tire'
  | 'adhesive_joint';

export type ProvenanceMode = 'parametric_reconstructed' | 'reference_original';

export type StructuralCategory =
  | 'wing'
  | 'fuselage'
  | 'horizontal_stabilizer'
  | 'vertical_stabilizer'
  | 'sandwich_laminate'
  | 'nacelle_gear';

export type SkinRegion =
  | 'none'
  | 'wing_port_upper'
  | 'wing_port_lower'
  | 'wing_stbd_upper'
  | 'wing_stbd_lower'
  | 'fuselage_port'
  | 'fuselage_top'
  | 'fuselage_stbd'
  | 'tail_skin'
  | 'sandwich_outer'
  | 'sandwich_core'
  | 'sandwich_inner';

export interface MeshBufferData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

export interface StructuralComponentSpec {
  id: string;
  name: string;
  shortLabel?: string;
  groupId: string;
  subGroupId?: string;
  category: StructuralCategory;
  subCategory: string;
  materialId: MaterialId;
  provenance: ProvenanceMode;
  description: string;
  stationInfo: string;
  explodeVector: [number, number, number];
  isExternalSkin: boolean;
  skinRegion: SkinRegion;
  connectedIds: string[];
  mesh: MeshBufferData;
  annotationAnchor?: [number, number, number];
  side?: 'port' | 'starboard' | 'center';
}

export interface StructuralTreeGroup {
  id: string;
  label: string;
  category: StructuralCategory;
  childrenIds: string[];
  subGroups?: {
    id: string;
    label: string;
    childrenIds: string[];
  }[];
}

export interface ParametricAircraftConfig {
  aircraftName: string;
  nacaAirfoilCode: string;
  wingSpan: number; // total span in meters
  wingRootChord: number;
  wingTipChord: number;
  wingDihedralDeg: number;
  mainSparChordRatio: number; // 0.20 - 0.40
  aftSparChordRatio: number; // 0.55 - 0.80
  wingMainRibCount: number; // per side
  wingLeRibCount: number; // per side
  wingStubRibCount: number; // per side
  wingStringerCount: number; // per surface (upper/lower)
  aileronRibCount: number; // per side
  ribThickness: number;
  sparFlangeThickness: number;
  fuselageLength: number;
  fuselageMaxRadiusY: number;
  fuselageMaxRadiusZ: number;
  fuselageFrameCount: number;
  fuselageBulkheadCount: number;
  fuselageStringerCount: number;
  hStabSpan: number;
  hStabRibCount: number; // per side
  elevatorRibCount: number; // per side
  vStabHeight: number;
  vStabRibCount: number;
  rudderRibCount: number;
  sandwichOuterPlyMm: number;
  sandwichBalsaCoreMm: number;
  sandwichInnerPlyMm: number;
}

export const DEFAULT_AIRCRAFT_CONFIG: ParametricAircraftConfig = {
  aircraftName: 'de Havilland Mosquito Mk IV (Parametric Wooden Structural Twin)',
  nacaAirfoilCode: 'RAF-34 Modified (15% Root / 10% Tip)',
  wingSpan: 16.5,
  wingRootChord: 3.25,
  wingTipChord: 1.18,
  wingDihedralDeg: 3.2,
  mainSparChordRatio: 0.30,
  aftSparChordRatio: 0.68,
  wingMainRibCount: 15,
  wingLeRibCount: 15,
  wingStubRibCount: 7,
  wingStringerCount: 5,
  aileronRibCount: 9,
  ribThickness: 0.026,
  sparFlangeThickness: 0.048,
  fuselageLength: 12.34,
  fuselageMaxRadiusY: 0.90,
  fuselageMaxRadiusZ: 0.66,
  fuselageFrameCount: 13,
  fuselageBulkheadCount: 5,
  fuselageStringerCount: 14,
  hStabSpan: 5.8,
  hStabRibCount: 7,
  elevatorRibCount: 6,
  vStabHeight: 2.55,
  vStabRibCount: 6,
  rudderRibCount: 6,
  sandwichOuterPlyMm: 2.0,
  sandwichBalsaCoreMm: 11.0,
  sandwichInnerPlyMm: 2.0,
};

export type ViewingMode =
  | 'complete'
  | 'external'
  | 'skeleton'
  | 'group'
  | 'component'
  | 'exploded';

export type ExplodeAxis = 'radial' | 'vertical' | 'spanwise' | 'longitudinal';

export interface CutawayState {
  viewMode: ViewingMode;
  skinGlobalOpacity: number;
  wingPortUpperSkin: boolean;
  wingPortLowerSkin: boolean;
  wingStbdUpperSkin: boolean;
  wingStbdLowerSkin: boolean;
  fuselagePortSkin: boolean;
  fuselageTopSkin: boolean;
  fuselageStbdSkin: boolean;
  tailSkin: boolean;
  sandwichOuterVisible: boolean;
  sandwichCoreVisible: boolean;
  sandwichInnerVisible: boolean;
  sandwichOpacity: number;
  sandwichExplode: number;
  explodeIntensity: number;
  explodeAxis: ExplodeAxis;
}

export const DEFAULT_CUTAWAY_STATE: CutawayState = {
  viewMode: 'complete',
  skinGlobalOpacity: 0.92,
  wingPortUpperSkin: false,
  wingPortLowerSkin: false,
  wingStbdUpperSkin: true,
  wingStbdLowerSkin: true,
  fuselagePortSkin: false,
  fuselageTopSkin: false,
  fuselageStbdSkin: true,
  tailSkin: false,
  sandwichOuterVisible: true,
  sandwichCoreVisible: true,
  sandwichInnerVisible: true,
  sandwichOpacity: 1.0,
  sandwichExplode: 0.12,
  explodeIntensity: 0.0,
  explodeAxis: 'radial',
};

export type RenderMode = 'surface' | 'surface_edges' | 'wireframe';
export type ProjectionMode = 'perspective' | 'orthographic';
export type BackgroundTheme = 'studio_light' | 'blueprint_slate' | 'dark_cad' | 'hangar_warm';

export interface RenderSettings {
  renderMode: RenderMode;
  projection: ProjectionMode;
  bgTheme: BackgroundTheme;
  showAxes: boolean;
  showBoundingBox: boolean;
  showAnnotations: boolean;
  edgeVisibility: boolean;
  textureScale: number;
}

export const DEFAULT_RENDER_SETTINGS: RenderSettings = {
  renderMode: 'surface_edges',
  projection: 'perspective',
  bgTheme: 'studio_light',
  showAxes: true,
  showBoundingBox: false,
  showAnnotations: true,
  edgeVisibility: true,
  textureScale: 1.0,
};

export interface MaterialOverride {
  color?: string;
  roughness?: number;
  opacity?: number;
}

export type CameraPresetId = '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08';

export interface CameraPreset {
  id: CameraPresetId;
  code: string;
  title: string;
  subtitle: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface ComponentMeasurement {
  componentId: string;
  name: string;
  category: StructuralCategory;
  provenance: ProvenanceMode;
  length: number;
  width: number;
  thickness: number;
  boundingBox: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
    center: [number, number, number];
  };
  surfaceArea: number;
  volume: number;
  vertexCount: number;
  triangleCount: number;
  connectedCount: number;
  position: [number, number, number];
  orientationDesc: string;
  wingMetrics?: {
    wingSpan: number;
    ribSpacing: number;
    mainSparPercent: number;
    aftSparPercent: number;
    rootChord: number;
    tipChord: number;
    airfoilCode: string;
  };
  fuselageMetrics?: {
    fuselageLength: number;
    frameSpacing: number;
    frameCount: number;
    bulkheadCount: number;
    stringerCount: number;
    maxCrossSection: string;
  };
}

export type ValidationSeverity = 'pass' | 'warning' | 'error';

export interface ValidationIssue {
  id: string;
  checkName: string;
  severity: ValidationSeverity;
  componentId?: string;
  componentName?: string;
  message: string;
  details: string;
}

export interface GeometryValidationReport {
  timestamp: string;
  overallStatus: ValidationSeverity;
  totalChecked: number;
  passCount: number;
  warningCount: number;
  errorCount: number;
  disclaimer: string;
  issues: ValidationIssue[];
}

export interface AircraftAssemblyData {
  config: ParametricAircraftConfig;
  components: StructuralComponentSpec[];
  tree: StructuralTreeGroup[];
  builtAt: string;
}
