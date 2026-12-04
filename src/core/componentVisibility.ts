import type { CutawayState, StructuralComponentSpec } from '../types/aircraft';

export interface ResolvedComponentVisual {
  visible: boolean;
  opacity: number;
  explodeOffset: [number, number, number];
}

export function resolveComponentVisual(
  comp: StructuralComponentSpec,
  cutaway: CutawayState,
  hiddenIds: Set<string>,
  isolatedIds: string[] | null,
  materialOpacityOverride?: number
): ResolvedComponentVisual {
  // 1. Explicit isolation or user hide
  if (isolatedIds && isolatedIds.length > 0 && !isolatedIds.includes(comp.id)) {
    return { visible: false, opacity: 0, explodeOffset: [0, 0, 0] };
  }
  if (hiddenIds.has(comp.id)) {
    return { visible: false, opacity: 0, explodeOffset: [0, 0, 0] };
  }

  // 2. Sandwich Laminate independent layer controls
  if (comp.category === 'sandwich_laminate') {
    let swVis = true;
    let swLayerFactor = 0;
    if (comp.skinRegion === 'sandwich_inner') {
      swVis = cutaway.sandwichInnerVisible;
      swLayerFactor = 0.0;
    } else if (comp.skinRegion === 'sandwich_core') {
      swVis = cutaway.sandwichCoreVisible;
      swLayerFactor = 0.22;
    } else if (comp.skinRegion === 'sandwich_outer') {
      swVis = cutaway.sandwichOuterVisible;
      swLayerFactor = 0.45;
    }
    if (cutaway.viewMode === 'external') {
      // In pure external mode, hide cutaway sandwich step unless outer skin
      swVis = comp.skinRegion === 'sandwich_outer';
      swLayerFactor = 0;
    }

    const baseExplode = computeExplodeOffset(comp, cutaway);
    const swSpread = cutaway.sandwichExplode * swLayerFactor;
    return {
      visible: swVis,
      opacity: materialOpacityOverride ?? cutaway.sandwichOpacity,
      explodeOffset: [
        baseExplode[0],
        baseExplode[1] + swSpread * 0.2,
        baseExplode[2] - swSpread,
      ],
    };
  }

  // 3. External Skin visibility & transparency
  if (comp.isExternalSkin) {
    if (cutaway.viewMode === 'skeleton') {
      return { visible: false, opacity: 0, explodeOffset: [0, 0, 0] };
    }

    let regionVisible = true;
    if (cutaway.viewMode !== 'external') {
      switch (comp.skinRegion) {
        case 'wing_port_upper':
          regionVisible = cutaway.wingPortUpperSkin;
          break;
        case 'wing_port_lower':
          regionVisible = cutaway.wingPortLowerSkin;
          break;
        case 'wing_stbd_upper':
          regionVisible = cutaway.wingStbdUpperSkin;
          break;
        case 'wing_stbd_lower':
          regionVisible = cutaway.wingStbdLowerSkin;
          break;
        case 'fuselage_port':
          regionVisible = cutaway.fuselagePortSkin;
          break;
        case 'fuselage_top':
          regionVisible = cutaway.fuselageTopSkin;
          break;
        case 'fuselage_stbd':
          regionVisible = cutaway.fuselageStbdSkin;
          break;
        case 'tail_skin':
          regionVisible = cutaway.tailSkin;
          break;
        default:
          regionVisible = true;
      }
    }

    const skinOpacity =
      cutaway.viewMode === 'external'
        ? 1.0
        : materialOpacityOverride ?? cutaway.skinGlobalOpacity;

    return {
      visible: regionVisible && skinOpacity > 0.01,
      opacity: skinOpacity,
      explodeOffset: computeExplodeOffset(comp, cutaway),
    };
  }

  // 4. Internal wooden & structural components
  const baseOpacity =
    comp.materialId === 'canopy_glass'
      ? 0.34
      : materialOpacityOverride ?? 1.0;

  return {
    visible: true,
    opacity: baseOpacity,
    explodeOffset: computeExplodeOffset(comp, cutaway),
  };
}

export function computeExplodeOffset(
  comp: StructuralComponentSpec,
  cutaway: CutawayState
): [number, number, number] {
  const intensity =
    cutaway.viewMode === 'exploded'
      ? Math.max(0.55, cutaway.explodeIntensity)
      : cutaway.explodeIntensity;
  if (intensity <= 0.001) return [0, 0, 0];

  const [vx, vy, vz] = comp.explodeVector;
  switch (cutaway.explodeAxis) {
    case 'vertical':
      return [0, vy * intensity * 1.4, 0];
    case 'spanwise':
      return [0, 0, vz * intensity * 1.5];
    case 'longitudinal':
      return [vx * intensity * 1.5, 0, 0];
    case 'radial':
    default:
      return [vx * intensity, vy * intensity, vz * intensity];
  }
}
