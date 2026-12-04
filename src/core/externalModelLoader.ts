import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import type {
  AircraftAssemblyData,
  MaterialId,
  ParametricAircraftConfig,
  StructuralCategory,
  StructuralComponentSpec,
} from '../types/aircraft';
import { DEFAULT_AIRCRAFT_CONFIG } from '../types/aircraft';

function inferCategoryAndMaterial(name: string): {
  category: StructuralCategory;
  materialId: MaterialId;
  isExternalSkin: boolean;
} {
  const lower = name.toLowerCase();
  if (lower.includes('balsa') || lower.includes('sandwich') || lower.includes('laminate')) {
    return { category: 'sandwich_laminate', materialId: 'balsa_core', isExternalSkin: false };
  }
  if (lower.includes('skin') || lower.includes('shell')) {
    return {
      category: lower.includes('wing') ? 'wing' : 'fuselage',
      materialId: 'camo_skin',
      isExternalSkin: true,
    };
  }
  if (lower.includes('rudder') || lower.includes('vstab') || lower.includes('vertical')) {
    return {
      category: 'vertical_stabilizer',
      materialId: lower.includes('spar') ? 'spruce_spar' : 'birch_ply',
      isExternalSkin: false,
    };
  }
  if (lower.includes('elev') || lower.includes('hstab') || lower.includes('horizontal') || lower.includes('stab')) {
    return {
      category: 'horizontal_stabilizer',
      materialId: lower.includes('spar') ? 'spruce_spar' : 'birch_ply',
      isExternalSkin: false,
    };
  }
  if (lower.includes('frame') || lower.includes('bulkhead') || lower.includes('fuselage')) {
    return {
      category: 'fuselage',
      materialId: lower.includes('stringer') ? 'spruce_stringer' : 'birch_ply',
      isExternalSkin: false,
    };
  }
  return {
    category: 'wing',
    materialId: lower.includes('spar')
      ? 'spruce_spar'
      : lower.includes('stringer')
      ? 'spruce_stringer'
      : 'birch_ply',
    isExternalSkin: false,
  };
}

function bufferGeometryToSpec(
  geom: THREE.BufferGeometry,
  id: string,
  name: string,
  config: ParametricAircraftConfig
): StructuralComponentSpec {
  const nonIndexed = geom.index ? geom : geom;
  if (!nonIndexed.attributes.normal) {
    nonIndexed.computeVertexNormals();
  }
  const posAttr = nonIndexed.attributes.position;
  const normAttr = nonIndexed.attributes.normal;
  const uvAttr = nonIndexed.attributes.uv;

  const positions = new Float32Array(posAttr.array);
  const normals = normAttr
    ? new Float32Array(normAttr.array)
    : new Float32Array(positions.length);
  const vCount = positions.length / 3;
  const uvs = uvAttr
    ? new Float32Array(uvAttr.array)
    : new Float32Array(vCount * 2);

  let indices: Uint32Array;
  if (nonIndexed.index) {
    indices = new Uint32Array(nonIndexed.index.array);
  } else {
    indices = new Uint32Array(vCount);
    for (let i = 0; i < vCount; i++) indices[i] = i;
  }

  const inferred = inferCategoryAndMaterial(name);
  void config;
  return {
    id,
    name,
    groupId: `${inferred.category}_imported`,
    category: inferred.category,
    subCategory: 'Imported Reference Geometry',
    materialId: inferred.materialId,
    provenance: 'reference_original',
    description: `Original imported mesh component "${name}" preserved with structural material mapping.`,
    stationInfo: `Imported · ${vCount} vertices`,
    explodeVector: [0, 0.5, 0],
    isExternalSkin: inferred.isExternalSkin,
    skinRegion: 'none',
    connectedIds: [],
    mesh: { positions, normals, uvs, indices },
  };
}

export async function loadExternalModelFile(
  file: File
): Promise<{ assembly?: AircraftAssemblyData; config?: ParametricAircraftConfig }> {
  const ext = file.name.split('.').pop()?.toLowerCase();

  if (ext === 'json') {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (parsed && parsed.config) {
      return { config: { ...DEFAULT_AIRCRAFT_CONFIG, ...parsed.config } };
    }
    throw new Error('Invalid project JSON format.');
  }

  if (ext === 'stl') {
    const buffer = await file.arrayBuffer();
    const loader = new STLLoader();
    const geom = loader.parse(buffer);
    geom.center();
    const cfg = { ...DEFAULT_AIRCRAFT_CONFIG, aircraftName: file.name };
    const comp = bufferGeometryToSpec(geom, 'imported_stl_root', file.name.replace(/\.stl$/i, ''), cfg);
    return {
      assembly: {
        config: cfg,
        components: [comp],
        tree: [
          {
            id: comp.groupId,
            label: 'Imported STL Geometry',
            category: comp.category,
            childrenIds: [comp.id],
          },
        ],
        builtAt: new Date().toISOString(),
      },
    };
  }

  if (ext === 'obj') {
    const text = await file.text();
    const loader = new OBJLoader();
    const grp = loader.parse(text);
    const cfg = { ...DEFAULT_AIRCRAFT_CONFIG, aircraftName: file.name };
    const comps: StructuralComponentSpec[] = [];
    let idx = 0;
    grp.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const name = mesh.name || `Imported_Part_${++idx}`;
        const id = `obj_${idx}_${name.replace(/[^a-zA-Z0-9_]/g, '_')}`;
        comps.push(bufferGeometryToSpec(mesh.geometry, id, name, cfg));
      }
    });
    if (comps.length === 0) {
      throw new Error('No mesh geometry found in OBJ file.');
    }
    return {
      assembly: {
        config: cfg,
        components: comps,
        tree: [
          {
            id: 'imported_obj_assembly',
            label: `Imported OBJ (${comps.length} parts)`,
            category: 'wing',
            childrenIds: comps.map((c) => c.id),
          },
        ],
        builtAt: new Date().toISOString(),
      },
    };
  }

  throw new Error('Unsupported file format. Please load .json, .stl, or .obj');
}
