import type {
  AircraftAssemblyData,
  ParametricAircraftConfig,
  StructuralComponentSpec,
  StructuralTreeGroup,
} from '../types/aircraft';
import { buildFuselageStructure } from './fuselageStructure';
import { buildTailAndNacelleStructure } from './tailStructure';
import { buildWingStructure } from './wingStructure';

export function buildAircraftAssembly(config: ParametricAircraftConfig): AircraftAssemblyData {
  const wingComponents = buildWingStructure(config);
  const fuselageComponents = buildFuselageStructure(config);
  const tailAndNacelleComponents = buildTailAndNacelleStructure(config);

  const components: StructuralComponentSpec[] = [
    ...wingComponents,
    ...fuselageComponents,
    ...tailAndNacelleComponents,
  ];

  const byGroup = (groupId: string, subGroupId?: string) =>
    components
      .filter((c) => c.groupId === groupId && (!subGroupId || c.subGroupId === subGroupId))
      .map((c) => c.id);

  const tree: StructuralTreeGroup[] = [
    {
      id: 'wing_assembly',
      label: 'Wing Assembly',
      category: 'wing',
      childrenIds: byGroup('wing_assembly'),
      subGroups: [
        {
          id: 'wing_port_group',
          label: 'Port Wing Structure',
          childrenIds: components
            .filter(
              (c) =>
                c.groupId === 'wing_assembly' &&
                c.side === 'port' &&
                !c.subGroupId?.includes('aileron') &&
                !c.isExternalSkin
            )
            .map((c) => c.id),
        },
        {
          id: 'wing_port_aileron',
          label: 'Port Aileron Assembly',
          childrenIds: byGroup('wing_assembly', 'wing_port_aileron'),
        },
        {
          id: 'wing_starboard_group',
          label: 'Starboard Wing Structure',
          childrenIds: components
            .filter(
              (c) =>
                c.groupId === 'wing_assembly' &&
                c.side === 'starboard' &&
                !c.subGroupId?.includes('aileron') &&
                !c.isExternalSkin
            )
            .map((c) => c.id),
        },
        {
          id: 'wing_starboard_aileron',
          label: 'Starboard Aileron Assembly',
          childrenIds: byGroup('wing_assembly', 'wing_starboard_aileron'),
        },
        {
          id: 'wing_skins',
          label: 'Wing Plywood Skins',
          childrenIds: components
            .filter((c) => c.groupId === 'wing_assembly' && c.isExternalSkin)
            .map((c) => c.id),
        },
      ],
    },
    {
      id: 'fuselage_assembly',
      label: 'Fuselage Assembly',
      category: 'fuselage',
      childrenIds: byGroup('fuselage_assembly'),
    },
    {
      id: 'sandwich_laminate_assembly',
      label: 'Wooden Sandwich Skin (Ply–Balsa–Ply)',
      category: 'sandwich_laminate',
      childrenIds: byGroup('sandwich_laminate_assembly'),
    },
    {
      id: 'hstab_assembly',
      label: 'Horizontal Stabilizer',
      category: 'horizontal_stabilizer',
      childrenIds: byGroup('hstab_assembly'),
      subGroups: [
        {
          id: 'hstab_core',
          label: 'Stabilizer Structure',
          childrenIds: components
            .filter((c) => c.groupId === 'hstab_assembly' && c.subGroupId !== 'elevator_assembly')
            .map((c) => c.id),
        },
        {
          id: 'elevator_assembly',
          label: 'Elevator Assembly',
          childrenIds: byGroup('hstab_assembly', 'elevator_assembly'),
        },
      ],
    },
    {
      id: 'vstab_assembly',
      label: 'Vertical Stabilizer & Rudder',
      category: 'vertical_stabilizer',
      childrenIds: byGroup('vstab_assembly'),
      subGroups: [
        {
          id: 'vstab_core',
          label: 'Vertical Fin Structure',
          childrenIds: components
            .filter((c) => c.groupId === 'vstab_assembly' && c.subGroupId !== 'rudder_assembly')
            .map((c) => c.id),
        },
        {
          id: 'rudder_assembly',
          label: 'Rudder Assembly',
          childrenIds: byGroup('vstab_assembly', 'rudder_assembly'),
        },
      ],
    },
    {
      id: 'nacelle_gear_assembly',
      label: 'Nacelles & Undercarriage',
      category: 'nacelle_gear',
      childrenIds: byGroup('nacelle_gear_assembly'),
    },
  ];

  return {
    config,
    components,
    tree,
    builtAt: new Date().toISOString(),
  };
}
