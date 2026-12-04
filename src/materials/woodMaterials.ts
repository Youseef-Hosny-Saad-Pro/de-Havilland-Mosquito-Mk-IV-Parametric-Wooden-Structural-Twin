import * as THREE from 'three';
import type { MaterialId, MaterialOverride } from '../types/aircraft';
import { createWoodGrainTextures, type WoodTextureSet } from './woodTextures';

export interface MaterialMeta {
  id: MaterialId;
  label: string;
  specDescription: string;
  defaultColor: string;
  defaultRoughness: number;
  metalness: number;
  bumpScale: number;
  textureVariant?: 'birch_ply' | 'spruce' | 'balsa' | 'hardwood' | 'camo_skin' | 'ply_edge';
}

export const MATERIAL_CATALOG: Record<MaterialId, MaterialMeta> = {
  spruce_spar: {
    id: 'spruce_spar',
    label: 'Sitka Spruce Spar Laminate',
    specDescription: 'Laminated structural Sitka spruce flanges & birch shear webs',
    defaultColor: '#D6AF72',
    defaultRoughness: 0.58,
    metalness: 0.0,
    bumpScale: 0.008,
    textureVariant: 'spruce',
  },
  birch_ply: {
    id: 'birch_ply',
    label: 'Natural Birch Plywood',
    specDescription: '3-ply / 5-ply aeronautical birch plywood for ribs & frames',
    defaultColor: '#E5CA99',
    defaultRoughness: 0.64,
    metalness: 0.0,
    bumpScale: 0.006,
    textureVariant: 'birch_ply',
  },
  spruce_stringer: {
    id: 'spruce_stringer',
    label: 'Light Pine / Spruce Stringer',
    specDescription: 'Longitudinal straight-grain spruce strips',
    defaultColor: '#EBD3A2',
    defaultRoughness: 0.56,
    metalness: 0.0,
    bumpScale: 0.006,
    textureVariant: 'spruce',
  },
  balsa_core: {
    id: 'balsa_core',
    label: 'Ecuadorian Balsa Wood Core',
    specDescription: 'Ultra-lightweight pale balsa sandwich core',
    defaultColor: '#F3E7CC',
    defaultRoughness: 0.84,
    metalness: 0.0,
    bumpScale: 0.012,
    textureVariant: 'balsa',
  },
  hardwood_reinforce: {
    id: 'hardwood_reinforce',
    label: 'Laminated Hardwood (Ash / Mahogany)',
    specDescription: 'High-density hardwood reinforcement blocks, tabs & bracing',
    defaultColor: '#8B5934',
    defaultRoughness: 0.50,
    metalness: 0.0,
    bumpScale: 0.009,
    textureVariant: 'hardwood',
  },
  ply_skin_outer: {
    id: 'ply_skin_outer',
    label: 'Outer Layered Plywood Skin',
    specDescription: 'Diagonal-grain outer birch plywood laminate sheet',
    defaultColor: '#D8B782',
    defaultRoughness: 0.55,
    metalness: 0.0,
    bumpScale: 0.005,
    textureVariant: 'ply_edge',
  },
  ply_skin_inner: {
    id: 'ply_skin_inner',
    label: 'Inner Birch Plywood Liner',
    specDescription: 'Inner birch plywood sandwich skin layer',
    defaultColor: '#DFC597',
    defaultRoughness: 0.62,
    metalness: 0.0,
    bumpScale: 0.005,
    textureVariant: 'birch_ply',
  },
  camo_skin: {
    id: 'camo_skin',
    label: 'RAF Camouflage Plywood Skin',
    specDescription: 'Doped Madapolam-covered birch plywood exterior skin',
    defaultColor: '#FFFFFF',
    defaultRoughness: 0.72,
    metalness: 0.04,
    bumpScale: 0.004,
    textureVariant: 'camo_skin',
  },
  metal_fitting: {
    id: 'metal_fitting',
    label: 'Forged Alloy / Steel Fittings',
    specDescription: 'Anisotropic machined spar brackets & engine mounts',
    defaultColor: '#98A2B0',
    defaultRoughness: 0.26,
    metalness: 0.88,
    bumpScale: 0.002,
  },
  canopy_glass: {
    id: 'canopy_glass',
    label: 'Molded Perspex Canopy Glazing',
    specDescription: 'Clear optical acrylic canopy & nose cone glazing',
    defaultColor: '#CFE5F5',
    defaultRoughness: 0.08,
    metalness: 0.05,
    bumpScale: 0.0,
  },
  rubber_tire: {
    id: 'rubber_tire',
    label: 'Pneumatic Rubber Tire',
    specDescription: 'Matte vulcanized tire rubber',
    defaultColor: '#2B3038',
    defaultRoughness: 0.90,
    metalness: 0.02,
    bumpScale: 0.005,
  },
  adhesive_joint: {
    id: 'adhesive_joint',
    label: 'Aerolite Casein / Resin Joint',
    specDescription: 'Contrasting phenolic/casein structural adhesive fillet',
    defaultColor: '#693D26',
    defaultRoughness: 0.45,
    metalness: 0.0,
    bumpScale: 0.003,
  },
};

export function getMaterialColorHex(id: MaterialId): number {
  const hexStr =
    id === 'camo_skin' ? '#586748' : MATERIAL_CATALOG[id].defaultColor;
  return parseInt(hexStr.replace('#', ''), 16);
}

export class WoodMaterialLibrary {
  private textures = new Map<string, WoodTextureSet>();
  private materials = new Map<MaterialId, THREE.MeshPhysicalMaterial>();

  constructor(maxAnisotropy = 4) {
    const variants = ['birch_ply', 'spruce', 'balsa', 'hardwood', 'camo_skin', 'ply_edge'] as const;
    for (const v of variants) {
      this.textures.set(v, createWoodGrainTextures(v, maxAnisotropy));
    }

    (Object.keys(MATERIAL_CATALOG) as MaterialId[]).forEach((matId) => {
      const meta = MATERIAL_CATALOG[matId];
      const texSet = meta.textureVariant ? this.textures.get(meta.textureVariant) : undefined;

      const mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(meta.defaultColor),
        roughness: meta.defaultRoughness,
        metalness: meta.metalness,
        map: texSet ? texSet.colorMap : null,
        bumpMap: texSet ? texSet.bumpMap : null,
        bumpScale: meta.bumpScale,
        side: meta.id === 'camo_skin' || meta.id === 'ply_skin_outer' || meta.id === 'ply_skin_inner'
          ? THREE.DoubleSide
          : THREE.FrontSide,
        clearcoat: matId === 'canopy_glass' ? 1.0 : 0.0,
        clearcoatRoughness: 0.08,
        transparent: matId === 'canopy_glass',
        opacity: matId === 'canopy_glass' ? 0.34 : 1.0,
        depthWrite: matId !== 'canopy_glass',
      });

      this.materials.set(matId, mat);
    });
  }

  getBaseMaterial(id: MaterialId): THREE.MeshPhysicalMaterial {
    return this.materials.get(id)!;
  }

  createMaterialInstance(
    id: MaterialId,
    override?: MaterialOverride,
    textureScale = 1.0
  ): THREE.MeshPhysicalMaterial {
    const base = this.getBaseMaterial(id);
    const mat = base.clone();

    if (override?.color) {
      mat.color = new THREE.Color(override.color);
    }
    if (override?.roughness !== undefined) {
      mat.roughness = override.roughness;
    }
    if (mat.map) {
      mat.map.repeat.set(textureScale, textureScale);
    }
    if (mat.bumpMap) {
      mat.bumpMap.repeat.set(textureScale, textureScale);
    }

    return mat;
  }

  setTextureScale(scale: number): void {
    for (const tex of this.textures.values()) {
      tex.colorMap.repeat.set(scale, scale);
      tex.bumpMap.repeat.set(scale, scale);
    }
  }

  dispose(): void {
    for (const tex of this.textures.values()) {
      tex.colorMap.dispose();
      tex.bumpMap.dispose();
    }
    for (const mat of this.materials.values()) {
      mat.dispose();
    }
    this.textures.clear();
    this.materials.clear();
  }
}
