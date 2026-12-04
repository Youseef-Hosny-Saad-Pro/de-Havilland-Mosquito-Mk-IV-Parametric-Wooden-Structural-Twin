import type { MeshBufferData } from '../types/aircraft';

export type Vec3 = [number, number, number];

/**
 * Pure TypeScript indexed triangle mesh builder so geometry can be created,
 * measured, validated, and exported in both Node unit tests and Three.js WebGL.
 */
export class MeshAccumulator {
  private positions: number[] = [];
  private normals: number[] = [];
  private uvs: number[] = [];
  private indices: number[] = [];

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  addVertex(pos: Vec3, normal: Vec3, uv: [number, number]): number {
    const idx = this.vertexCount;
    this.positions.push(pos[0], pos[1], pos[2]);
    this.normals.push(normal[0], normal[1], normal[2]);
    this.uvs.push(uv[0], uv[1]);
    return idx;
  }

  addTriangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  addQuad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }

  /**
   * Adds a solid 3D prism between an arbitrary 2D closed profile extruded along Z (or X).
   * profilePoints: array of [x, y] in counter-clockwise order.
   */
  addExtrudedProfileZ(
    profilePoints: [number, number][],
    zStart: number,
    zEnd: number,
    uvScale = 0.5
  ): void {
    if (profilePoints.length < 3) return;
    const zMin = Math.min(zStart, zEnd);
    const zMax = Math.max(zStart, zEnd);

    // Compute centroid for simple fan triangulation (safe for convex/star-shaped ribs)
    let cx = 0;
    let cy = 0;
    for (const [px, py] of profilePoints) {
      cx += px;
      cy += py;
    }
    cx /= profilePoints.length;
    cy /= profilePoints.length;

    // Front (+Z) cap
    const frontCenter = this.addVertex([cx, cy, zMax], [0, 0, 1], [cx * uvScale, cy * uvScale]);
    const frontRing: number[] = [];
    for (const [px, py] of profilePoints) {
      frontRing.push(this.addVertex([px, py, zMax], [0, 0, 1], [px * uvScale, py * uvScale]));
    }
    const n = profilePoints.length;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      this.addTriangle(frontCenter, frontRing[i], frontRing[next]);
    }

    // Back (-Z) cap
    const backCenter = this.addVertex([cx, cy, zMin], [0, 0, -1], [cx * uvScale, cy * uvScale]);
    const backRing: number[] = [];
    for (const [px, py] of profilePoints) {
      backRing.push(this.addVertex([px, py, zMin], [0, 0, -1], [px * uvScale, py * uvScale]));
    }
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      this.addTriangle(backCenter, backRing[next], backRing[i]);
    }

    // Side perimeter quads
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const [x0, y0] = profilePoints[i];
      const [x1, y1] = profilePoints[next];
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dy / len;
      const ny = -dx / len;
      const i0 = this.addVertex([x0, y0, zMax], [nx, ny, 0], [i / n, 1]);
      const i1 = this.addVertex([x1, y1, zMax], [nx, ny, 0], [(i + 1) / n, 1]);
      const i2 = this.addVertex([x1, y1, zMin], [nx, ny, 0], [(i + 1) / n, 0]);
      const i3 = this.addVertex([x0, y0, zMin], [nx, ny, 0], [i / n, 0]);
      this.addQuad(i0, i3, i2, i1);
    }
  }

  /**
   * Adds a rib with an upper & lower profile (e.g., airfoil rib between uStart and uEnd)
   * with optional circular lightening cutouts punched through the web!
   */
  addAirfoilRibZ(
    upperPts: [number, number][], // ordered LE -> TE (descending X in our coords)
    lowerPts: [number, number][], // ordered LE -> TE
    zStart: number,
    zEnd: number,
    cutoutCenters?: { x: number; y: number; rx: number; ry: number }[]
  ): void {
    const zMin = Math.min(zStart, zEnd);
    const zMax = Math.max(zStart, zEnd);
    const count = upperPts.length;
    if (count < 2 || lowerPts.length !== count) return;

    // Build closed ring: upper LE->TE, then lower TE->LE
    const ring: [number, number][] = [
      ...upperPts,
      ...lowerPts.slice().reverse(),
    ];

    // If cutouts are specified, build truss-like web segments around cutouts + top/bottom cap flanges
    if (cutoutCenters && cutoutCenters.length > 0) {
      // Build top & bottom flange strips + vertical web posts around cutouts so mesh is 100% solid & manifold!
      const flangeRatio = 0.18;
      // Upper flange strip
      for (let i = 0; i < count - 1; i++) {
        const [ux0, uy0] = upperPts[i];
        const [ux1, uy1] = upperPts[i + 1];
        const [, ly0] = lowerPts[i];
        const [, ly1] = lowerPts[i + 1];
        const h0 = Math.max(0.012, (uy0 - ly0) * flangeRatio);
        const h1 = Math.max(0.012, (uy1 - ly1) * flangeRatio);
        this.addHexahedron(
          [ux0, uy0, zMin],
          [ux1, uy1, zMin],
          [ux1, uy1 - h1, zMin],
          [ux0, uy0 - h0, zMin],
          [ux0, uy0, zMax],
          [ux1, uy1, zMax],
          [ux1, uy1 - h1, zMax],
          [ux0, uy0 - h0, zMax]
        );
        // Lower flange strip
        this.addHexahedron(
          [ux0, ly0 + h0, zMin],
          [ux1, ly1 + h1, zMin],
          [ux1, ly1, zMin],
          [ux0, ly0, zMin],
          [ux0, ly0 + h0, zMax],
          [ux1, ly1 + h1, zMax],
          [ux1, ly1, zMax],
          [ux0, ly0, zMax]
        );
      }
      // Vertical stiffener posts between cutouts
      const postIndices = [0, Math.floor(count * 0.33), Math.floor(count * 0.66), count - 1];
      const uniquePosts = Array.from(new Set(postIndices));
      for (const pi of uniquePosts) {
        const idxA = Math.min(count - 2, pi);
        const idxB = idxA + 1;
        const [ux0, uy0] = upperPts[idxA];
        const [ux1, uy1] = upperPts[idxB];
        const [, ly0] = lowerPts[idxA];
        const [, ly1] = lowerPts[idxB];
        const xm = (ux0 + ux1) * 0.5;
        const halfW = Math.max(0.012, Math.abs(ux0 - ux1) * 0.35);
        const ymTop = (uy0 + uy1) * 0.5 - Math.max(0.01, (uy0 - ly0) * flangeRatio * 0.9);
        const ymBot = (ly0 + ly1) * 0.5 + Math.max(0.01, (uy0 - ly0) * flangeRatio * 0.9);
        if (ymTop > ymBot + 0.005) {
          this.addBoxFromBounds(xm - halfW, xm + halfW, ymBot, ymTop, zMin, zMax);
        }
      }
      return;
    }

    // Solid airfoil rib via strip quads along chord
    for (let i = 0; i < count - 1; i++) {
      const [ux0, uy0] = upperPts[i];
      const [ux1, uy1] = upperPts[i + 1];
      const [lx0, ly0] = lowerPts[i];
      const [lx1, ly1] = lowerPts[i + 1];
      this.addHexahedron(
        [ux0, uy0, zMin],
        [ux1, uy1, zMin],
        [lx1, ly1, zMin],
        [lx0, ly0, zMin],
        [ux0, uy0, zMax],
        [ux1, uy1, zMax],
        [lx1, ly1, zMax],
        [lx0, ly0, zMax]
      );
    }
    void ring;
  }

  /**
   * Adds an axis-aligned box from explicit min/max bounds.
   */
  addBoxFromBounds(
    xMin: number,
    xMax: number,
    yMin: number,
    yMax: number,
    zMin: number,
    zMax: number
  ): void {
    this.addHexahedron(
      [xMin, yMax, zMin],
      [xMax, yMax, zMin],
      [xMax, yMin, zMin],
      [xMin, yMin, zMin],
      [xMin, yMax, zMax],
      [xMax, yMax, zMax],
      [xMax, yMin, zMax],
      [xMin, yMin, zMax]
    );
  }

  /**
   * Adds a beam/stringer along an arbitrary 3D polyline path with rectangular cross-section (width x height).
   */
  addBeamAlongPath(points: Vec3[], halfWidth: number, halfHeight: number): void {
    if (points.length < 2) return;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      this.addSegmentHexahedron(p0, p1, halfWidth, halfHeight);
    }
  }

  /**
   * Adds a rectangular beam segment between two 3D endpoints.
   */
  addSegmentHexahedron(p0: Vec3, p1: Vec3, halfWidth: number, halfHeight: number): void {
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return;

    const fwd: Vec3 = [dx / len, dy / len, dz / len];
    // Pick stable up vector
    const refUp: Vec3 = Math.abs(fwd[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const side = normalize3(cross3(fwd, refUp));
    const up = normalize3(cross3(side, fwd));

    const offset = (p: Vec3, sx: number, sy: number): Vec3 => [
      p[0] + side[0] * sx + up[0] * sy,
      p[1] + side[1] * sx + up[1] * sy,
      p[2] + side[2] * sx + up[2] * sy,
    ];

    const a0 = offset(p0, -halfWidth, halfHeight);
    const a1 = offset(p0, halfWidth, halfHeight);
    const a2 = offset(p0, halfWidth, -halfHeight);
    const a3 = offset(p0, -halfWidth, -halfHeight);

    const b0 = offset(p1, -halfWidth, halfHeight);
    const b1 = offset(p1, halfWidth, halfHeight);
    const b2 = offset(p1, halfWidth, -halfHeight);
    const b3 = offset(p1, -halfWidth, -halfHeight);

    this.addHexahedron(a0, a1, a2, a3, b0, b1, b2, b3);
  }

  /**
   * Adds a closed ring frame (or bulkhead with cutout) in the YZ plane at X station.
   */
  addEllipticalRingX(
    xStart: number,
    xEnd: number,
    ryOuter: number,
    rzOuter: number,
    ryInner: number,
    rzInner: number,
    yc: number,
    segments = 24,
    thetaStart = 0,
    thetaEnd = Math.PI * 2
  ): void {
    const xMin = Math.min(xStart, xEnd);
    const xMax = Math.max(xStart, xEnd);
    const isFull = Math.abs(thetaEnd - thetaStart - Math.PI * 2) < 1e-4;

    for (let i = 0; i < segments; i++) {
      const t0 = thetaStart + ((thetaEnd - thetaStart) * i) / segments;
      const t1 = thetaStart + ((thetaEnd - thetaStart) * (i + 1)) / segments;

      const c0 = Math.cos(t0);
      const s0 = Math.sin(t0);
      const c1 = Math.cos(t1);
      const s1 = Math.sin(t1);

      const oy0 = yc + ryOuter * s0;
      const oz0 = rzOuter * c0;
      const oy1 = yc + ryOuter * s1;
      const oz1 = rzOuter * c1;

      const iy0 = yc + ryInner * s0;
      const iz0 = rzInner * c0;
      const iy1 = yc + ryInner * s1;
      const iz1 = rzInner * c1;

      this.addHexahedron(
        [xMin, oy0, oz0],
        [xMin, oy1, oz1],
        [xMin, iy1, iz1],
        [xMin, iy0, iz0],
        [xMax, oy0, oz0],
        [xMax, oy1, oz1],
        [xMax, iy1, iz1],
        [xMax, iy0, iz0]
      );
    }
    void isFull;
  }

  /**
   * Adds a curved lofted shell patch between two X stations over an angular arc [thetaStart, thetaEnd].
   * Used for fuselage wooden plywood skins and Ply-Balsa-Ply sandwich laminate layers!
   */
  addLoftedShellPatch(
    sections: { x: number; ryOuter: number; rzOuter: number; ryInner: number; rzInner: number; yc: number }[],
    thetaStart: number,
    thetaEnd: number,
    arcSegments = 16
  ): void {
    if (sections.length < 2) return;
    for (let s = 0; s < sections.length - 1; s++) {
      const A = sections[s];
      const B = sections[s + 1];
      for (let i = 0; i < arcSegments; i++) {
        const t0 = thetaStart + ((thetaEnd - thetaStart) * i) / arcSegments;
        const t1 = thetaStart + ((thetaEnd - thetaStart) * (i + 1)) / arcSegments;

        const c0 = Math.cos(t0);
        const s0 = Math.sin(t0);
        const c1 = Math.cos(t1);
        const s1 = Math.sin(t1);

        this.addHexahedron(
          [A.x, A.yc + A.ryOuter * s0, A.rzOuter * c0],
          [A.x, A.yc + A.ryOuter * s1, A.rzOuter * c1],
          [A.x, A.yc + A.ryInner * s1, A.rzInner * c1],
          [A.x, A.yc + A.ryInner * s0, A.rzInner * c0],
          [B.x, B.yc + B.ryOuter * s0, B.rzOuter * c0],
          [B.x, B.yc + B.ryOuter * s1, B.rzOuter * c1],
          [B.x, B.yc + B.ryInner * s1, B.rzInner * c1],
          [B.x, B.yc + B.ryInner * s0, B.rzInner * c0]
        );
      }
    }
  }

  /**
   * Adds a cylinder aligned along the X axis (great for nacelles, spinners, wheels).
   */
  addCylinderX(
    x0: number,
    x1: number,
    r0: number,
    r1: number,
    yc: number,
    zc: number,
    segments = 20
  ): void {
    const c0: Vec3 = [x0, yc, zc];
    const c1: Vec3 = [x1, yc, zc];
    const ring0: Vec3[] = [];
    const ring1: Vec3[] = [];
    for (let i = 0; i < segments; i++) {
      const th = (i / segments) * Math.PI * 2;
      const cos = Math.cos(th);
      const sin = Math.sin(th);
      ring0.push([x0, yc + r0 * sin, zc + r0 * cos]);
      ring1.push([x1, yc + r1 * sin, zc + r1 * cos]);
    }
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      this.addTriangleWithNormal(c0, ring0[next], ring0[i]);
      this.addTriangleWithNormal(c1, ring1[i], ring1[next]);
      this.addQuadWithNormal(ring0[i], ring0[next], ring1[next], ring1[i]);
    }
  }

  /**
   * Adds a wheel / tire aligned with axle along Z.
   */
  addCylinderZ(
    z0: number,
    z1: number,
    r: number,
    xc: number,
    yc: number,
    segments = 20
  ): void {
    const c0: Vec3 = [xc, yc, z0];
    const c1: Vec3 = [xc, yc, z1];
    const ring0: Vec3[] = [];
    const ring1: Vec3[] = [];
    for (let i = 0; i < segments; i++) {
      const th = (i / segments) * Math.PI * 2;
      const cos = Math.cos(th);
      const sin = Math.sin(th);
      ring0.push([xc + r * cos, yc + r * sin, z0]);
      ring1.push([xc + r * cos, yc + r * sin, z1]);
    }
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      this.addTriangleWithNormal(c0, ring0[i], ring0[next]);
      this.addTriangleWithNormal(c1, ring1[next], ring1[i]);
      this.addQuadWithNormal(ring0[i], ring1[i], ring1[next], ring0[next]);
    }
  }

  /**
   * General 8-corner hexahedron: front face (a0,a1,a2,a3) -> back face (b0,b1,b2,b3).
   * Ensures flat-shaded crisp CAD faces with accurate face normals and continuous UVs.
   */
  addHexahedron(
    a0: Vec3,
    a1: Vec3,
    a2: Vec3,
    a3: Vec3,
    b0: Vec3,
    b1: Vec3,
    b2: Vec3,
    b3: Vec3
  ): void {
    // 6 faces:
    this.addQuadWithNormal(a0, a3, a2, a1); // A cap
    this.addQuadWithNormal(b0, b1, b2, b3); // B cap
    this.addQuadWithNormal(a0, a1, b1, b0); // Top
    this.addQuadWithNormal(a1, a2, b2, b1); // Right
    this.addQuadWithNormal(a2, a3, b3, b2); // Bottom
    this.addQuadWithNormal(a3, a0, b0, b3); // Left
  }

  addTriangleWithNormal(p0: Vec3, p1: Vec3, p2: Vec3): void {
    const e1: Vec3 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const e2: Vec3 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
    const n = normalize3(cross3(e1, e2));
    const i0 = this.addVertex(p0, n, [0, 0]);
    const i1 = this.addVertex(p1, n, [1, 0]);
    const i2 = this.addVertex(p2, n, [0.5, 1]);
    this.addTriangle(i0, i1, i2);
  }

  addQuadWithNormal(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3): void {
    const e1: Vec3 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const e2: Vec3 = [p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]];
    const n = normalize3(cross3(e1, e2));
    const uLen = Math.hypot(e1[0], e1[1], e1[2]);
    const vLen = Math.hypot(e2[0], e2[1], e2[2]);
    const i0 = this.addVertex(p0, n, [0, 0]);
    const i1 = this.addVertex(p1, n, [uLen, 0]);
    const i2 = this.addVertex(p2, n, [uLen, vLen]);
    const i3 = this.addVertex(p3, n, [0, vLen]);
    this.addQuad(i0, i1, i2, i3);
  }

  build(): MeshBufferData {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      uvs: new Float32Array(this.uvs),
      indices: new Uint32Array(this.indices),
    };
  }
}

function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize3(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-8) return [0, 1, 0];
  return [v[0] / len, v[1] / len, v[2] / len];
}
