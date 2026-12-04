import type { CameraPreset, ParametricAircraftConfig } from '../types/aircraft';
import { getWingDihedralY, getWingHalfSpan, getWingWorldX } from './airfoilMath';

export function buildCameraPresets(config: ParametricAircraftConfig): CameraPreset[] {
  const halfSpan = getWingHalfSpan(config);
  const fHalf = config.fuselageLength * 0.5;
  const wingMidZ = -halfSpan * 0.52;
  const wingMidX = getWingWorldX(Math.abs(wingMidZ), 0.45, config);
  const wingMidY = getWingDihedralY(Math.abs(wingMidZ), config);

  const crossZ = -halfSpan * 0.48;
  const crossX = getWingWorldX(Math.abs(crossZ), 0.42, config);
  const crossY = getWingDihedralY(Math.abs(crossZ), config);

  return [
    {
      id: '01',
      code: '01',
      title: 'Complete Wooden Airframe',
      subtitle: 'Three-quarter cutaway matching Mosquito reference view',
      position: [fHalf * 1.85, 5.4, -halfSpan * 1.72],
      target: [-0.4, 0.15, -0.75],
    },
    {
      id: '02',
      code: '02',
      title: 'Wing Structural Assembly',
      subtitle: 'Port wing spars, main/LE/stub ribs, stringers & aileron',
      position: [wingMidX + 3.2, wingMidY + 3.1, wingMidZ - 4.4],
      target: [wingMidX - 0.3, wingMidY, wingMidZ],
    },
    {
      id: '03',
      code: '03',
      title: 'Fuselage Internal Framework',
      subtitle: 'Port three-quarter view of frames, bulkheads & longerons',
      position: [2.6, 2.0, -5.2],
      target: [0.2, 0.05, 0.0],
    },
    {
      id: '04',
      code: '04',
      title: 'Horizontal Stabilizer',
      subtitle: 'Stabilizer spars, ribs, elevator & pitch trim tab',
      position: [-3.4, 1.85, -3.7],
      target: [-5.1, 0.25, -0.9],
    },
    {
      id: '05',
      code: '05',
      title: 'Vertical Stabilizer & Rudder',
      subtitle: 'Fin spar, rudder ribs, stringers & rudder trim tab',
      position: [-3.6, 2.1, -3.4],
      target: [-5.15, 1.35, 0.0],
    },
    {
      id: '06',
      code: '06',
      title: 'Wing Cross-Section',
      subtitle: 'Airfoil profile showing D-box LE, box spars & stringers',
      position: [crossX + 0.15, crossY + 0.55, crossZ - 3.9],
      target: [crossX - 0.1, crossY, crossZ + 0.8],
    },
    {
      id: '07',
      code: '07',
      title: 'Wooden Sandwich Laminate',
      subtitle: 'Stepped Ply–Balsa–Ply laminate close-up on aft fuselage',
      position: [-1.85, 1.25, -2.55],
      target: [-3.25, 0.18, -0.32],
    },
    {
      id: '08',
      code: '08',
      title: 'Isometric Exploded Assembly',
      subtitle: 'Separated primary structural groups for full inspection',
      position: [12.8, 7.6, -13.8],
      target: [-0.3, 0.3, 0.0],
    },
  ];
}
