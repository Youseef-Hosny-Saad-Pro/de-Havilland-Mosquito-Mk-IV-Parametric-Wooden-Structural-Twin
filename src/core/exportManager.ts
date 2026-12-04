import JSZip from 'jszip';
import type {
  AircraftAssemblyData,
  CutawayState,
  MaterialId,
  StructuralComponentSpec,
} from '../types/aircraft';
import { getMaterialColorHex } from '../materials/woodMaterials';

export type ExportScope =
  | 'complete'
  | 'skeleton'
  | 'wing'
  | 'fuselage'
  | 'tail'
  | 'selected';

export type ExportFormat = 'stl' | 'obj' | 'vtp' | 'vtm' | 'glb' | 'json';

export function filterComponentsForScope(
  assembly: AircraftAssemblyData,
  scope: ExportScope,
  selectedIds: string[]
): StructuralComponentSpec[] {
  switch (scope) {
    case 'complete':
      return assembly.components;
    case 'skeleton':
      return assembly.components.filter((c) => !c.isExternalSkin);
    case 'wing':
      return assembly.components.filter((c) => c.category === 'wing');
    case 'fuselage':
      return assembly.components.filter(
        (c) => c.category === 'fuselage' || c.category === 'sandwich_laminate'
      );
    case 'tail':
      return assembly.components.filter(
        (c) =>
          c.category === 'horizontal_stabilizer' ||
          c.category === 'vertical_stabilizer'
      );
    case 'selected':
      return assembly.components.filter((c) => selectedIds.includes(c.id));
  }
}

function getExplodeOffset(
  comp: StructuralComponentSpec,
  cutaway?: CutawayState
): [number, number, number] {
  if (!cutaway) return [0, 0, 0];
  const factor =
    cutaway.viewMode === 'exploded'
      ? Math.max(0.45, cutaway.explodeIntensity)
      : cutaway.explodeIntensity;
  if (factor <= 0.001) return [0, 0, 0];
  return [
    comp.explodeVector[0] * factor,
    comp.explodeVector[1] * factor,
    comp.explodeVector[2] * factor,
  ];
}

/**
 * Generates a Binary STL ArrayBuffer for any set of structural components.
 */
export function serializeBinarySTL(
  components: StructuralComponentSpec[],
  cutaway?: CutawayState
): ArrayBuffer {
  let totalTriangles = 0;
  for (const c of components) {
    totalTriangles += c.mesh.indices.length / 3;
  }

  const bufferLength = 84 + totalTriangles * 50;
  const buffer = new ArrayBuffer(bufferLength);
  const view = new DataView(buffer);

  // 80-byte ASCII header
  const header = 'AeroTimber CAD Wooden Aircraft Structure Binary STL';
  for (let i = 0; i < 80; i++) {
    view.setUint8(i, i < header.length ? header.charCodeAt(i) : 32);
  }
  view.setUint32(80, totalTriangles, true);

  let offset = 84;
  for (const comp of components) {
    const pos = comp.mesh.positions;
    const idx = comp.mesh.indices;
    const [ox, oy, oz] = getExplodeOffset(comp, cutaway);

    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3;
      const b = idx[t + 1] * 3;
      const c = idx[t + 2] * 3;

      const ax = pos[a] + ox, ay = pos[a + 1] + oy, az = pos[a + 2] + oz;
      const bx = pos[b] + ox, by = pos[b + 1] + oy, bz = pos[b + 2] + oz;
      const cx = pos[c] + ox, cy = pos[c + 1] + oy, cz = pos[c + 2] + oz;

      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const acx = cx - ax, acy = cy - ay, acz = cz - az;
      let nx = aby * acz - abz * acy;
      let ny = abz * acx - abx * acz;
      let nz = abx * acy - aby * acx;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      view.setFloat32(offset, nx, true);
      view.setFloat32(offset + 4, ny, true);
      view.setFloat32(offset + 8, nz, true);

      view.setFloat32(offset + 12, ax, true);
      view.setFloat32(offset + 16, ay, true);
      view.setFloat32(offset + 20, az, true);

      view.setFloat32(offset + 24, bx, true);
      view.setFloat32(offset + 28, by, true);
      view.setFloat32(offset + 32, bz, true);

      view.setFloat32(offset + 36, cx, true);
      view.setFloat32(offset + 40, cy, true);
      view.setFloat32(offset + 44, cz, true);

      view.setUint16(offset + 48, 0, true);
      offset += 50;
    }
  }

  return buffer;
}

/**
 * Generates Wavefront OBJ + MTL strings preserving object names and wooden materials.
 */
export function serializeOBJAndMTL(
  components: StructuralComponentSpec[],
  mtlFilename = 'aircraft_materials.mtl',
  cutaway?: CutawayState
): { obj: string; mtl: string } {
  const usedMaterials = new Set<MaterialId>();
  const objLines: string[] = [
    '# AeroTimber CAD — Wooden Aircraft Structural Assembly',
    `mtllib ${mtlFilename}`,
  ];

  let vOffset = 1;
  let vnOffset = 1;
  let vtOffset = 1;

  for (const comp of components) {
    usedMaterials.add(comp.materialId);
    const safeName = comp.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    objLines.push(`o ${safeName}`);
    objLines.push(`g ${comp.groupId}`);
    objLines.push(`usemtl ${comp.materialId}`);

    const pos = comp.mesh.positions;
    const norm = comp.mesh.normals;
    const uvs = comp.mesh.uvs;
    const idx = comp.mesh.indices;
    const [ox, oy, oz] = getExplodeOffset(comp, cutaway);

    const vCount = pos.length / 3;
    for (let i = 0; i < vCount; i++) {
      objLines.push(
        `v ${(pos[i * 3] + ox).toFixed(5)} ${(pos[i * 3 + 1] + oy).toFixed(5)} ${(pos[i * 3 + 2] + oz).toFixed(5)}`
      );
    }
    for (let i = 0; i < vCount; i++) {
      objLines.push(
        `vn ${norm[i * 3].toFixed(4)} ${norm[i * 3 + 1].toFixed(4)} ${norm[i * 3 + 2].toFixed(4)}`
      );
    }
    for (let i = 0; i < vCount; i++) {
      objLines.push(`vt ${uvs[i * 2].toFixed(4)} ${uvs[i * 2 + 1].toFixed(4)}`);
    }

    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] + vOffset;
      const b = idx[t + 1] + vOffset;
      const c = idx[t + 2] + vOffset;
      const ta = idx[t] + vtOffset;
      const tb = idx[t + 1] + vtOffset;
      const tc = idx[t + 2] + vtOffset;
      const na = idx[t] + vnOffset;
      const nb = idx[t + 1] + vnOffset;
      const nc = idx[t + 2] + vnOffset;
      objLines.push(`f ${a}/${ta}/${na} ${b}/${tb}/${nb} ${c}/${tc}/${nc}`);
    }

    vOffset += vCount;
    vnOffset += vCount;
    vtOffset += vCount;
  }

  const mtlLines: string[] = ['# AeroTimber CAD Wooden Aircraft Materials'];
  for (const matId of usedMaterials) {
    const hex = getMaterialColorHex(matId);
    const r = ((hex >> 16) & 255) / 255;
    const g = ((hex >> 8) & 255) / 255;
    const b = (hex & 255) / 255;
    mtlLines.push(`newmtl ${matId}`);
    mtlLines.push(`Ka ${(r * 0.25).toFixed(4)} ${(g * 0.25).toFixed(4)} ${(b * 0.25).toFixed(4)}`);
    mtlLines.push(`Kd ${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)}`);
    mtlLines.push(`Ks 0.1200 0.1200 0.1200`);
    mtlLines.push(`Ns 32.0`);
    mtlLines.push(`d ${matId === 'canopy_glass' ? '0.38' : '1.00'}`);
  }

  return { obj: objLines.join('\n'), mtl: mtlLines.join('\n') };
}

/**
 * Generates VTK XML PolyData (.vtp) ASCII format readable by PyVista, VTK & ParaView.
 */
export function serializeComponentToVTP(
  comp: StructuralComponentSpec,
  cutaway?: CutawayState
): string {
  const pos = comp.mesh.positions;
  const norm = comp.mesh.normals;
  const idx = comp.mesh.indices;
  const numPts = pos.length / 3;
  const numPolys = idx.length / 3;
  const [ox, oy, oz] = getExplodeOffset(comp, cutaway);

  const ptsStr: string[] = [];
  const normStr: string[] = [];
  for (let i = 0; i < numPts; i++) {
    ptsStr.push(
      `${(pos[i * 3] + ox).toFixed(5)} ${(pos[i * 3 + 1] + oy).toFixed(5)} ${(pos[i * 3 + 2] + oz).toFixed(5)}`
    );
    normStr.push(
      `${norm[i * 3].toFixed(4)} ${norm[i * 3 + 1].toFixed(4)} ${norm[i * 3 + 2].toFixed(4)}`
    );
  }

  const connStr: string[] = [];
  const offsetStr: string[] = [];
  for (let t = 0; t < numPolys; t++) {
    connStr.push(`${idx[t * 3]} ${idx[t * 3 + 1]} ${idx[t * 3 + 2]}`);
    offsetStr.push(`${(t + 1) * 3}`);
  }

  return `<?xml version="1.0"?>
<VTKFile type="PolyData" version="0.1" byte_order="LittleEndian">
  <PolyData>
    <Piece NumberOfPoints="${numPts}" NumberOfVerts="0" NumberOfLines="0" NumberOfStrips="0" NumberOfPolys="${numPolys}">
      <PointData Normals="Normals">
        <DataArray type="Float32" Name="Normals" NumberOfComponents="3" format="ascii">
          ${normStr.join(' ')}
        </DataArray>
      </PointData>
      <Points>
        <DataArray type="Float32" NumberOfComponents="3" format="ascii">
          ${ptsStr.join(' ')}
        </DataArray>
      </Points>
      <Polys>
        <DataArray type="Int32" Name="connectivity" format="ascii">
          ${connStr.join(' ')}
        </DataArray>
        <DataArray type="Int32" Name="offsets" format="ascii">
          ${offsetStr.join(' ')}
        </DataArray>
      </Polys>
    </Piece>
  </PolyData>
</VTKFile>
`;
}

/**
 * Generates VTK MultiBlock (.vtm) manifest + individual .vtp blocks packaged in a zip archive.
 */
export async function buildVTMZipBlob(
  components: StructuralComponentSpec[],
  cutaway?: CutawayState
): Promise<Blob> {
  const zip = new JSZip();
  const blocksFolder = zip.folder('blocks');
  const datasetEntries: string[] = [];

  components.forEach((comp, i) => {
    const filename = `${comp.id}.vtp`;
    blocksFolder?.file(filename, serializeComponentToVTP(comp, cutaway));
    datasetEntries.push(
      `    <DataSet index="${i}" name="${escapeXml(comp.name)}" file="blocks/${filename}"/>`
    );
  });

  const vtmManifest = `<?xml version="1.0"?>
<VTKFile type="vtkMultiBlockDataSet" version="1.0" byte_order="LittleEndian">
  <vtkMultiBlockDataSet>
${datasetEntries.join('\n')}
  </vtkMultiBlockDataSet>
</VTKFile>
`;
  zip.file('aircraft_structural_assembly.vtm', vtmManifest);
  return zip.generateAsync({ type: 'blob' });
}

export async function buildOBJMTLZipBlob(
  components: StructuralComponentSpec[],
  cutaway?: CutawayState
): Promise<Blob> {
  const zip = new JSZip();
  const { obj, mtl } = serializeOBJAndMTL(components, 'aircraft_materials.mtl', cutaway);
  zip.file('aircraft_wooden_structure.obj', obj);
  zip.file('aircraft_materials.mtl', mtl);
  return zip.generateAsync({ type: 'blob' });
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
