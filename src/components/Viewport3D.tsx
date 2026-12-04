import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { resolveComponentVisual } from '../core/componentVisibility';
import { WoodMaterialLibrary } from '../materials/woodMaterials';
import type {
  AircraftAssemblyData,
  BackgroundTheme,
  CameraPreset,
  CutawayState,
  MaterialId,
  MaterialOverride,
  RenderSettings,
  StructuralComponentSpec,
} from '../types/aircraft';

export interface Viewport3DHandle {
  flyToPreset: (preset: CameraPreset) => void;
  resetCamera: () => void;
  focusComponent: (componentId: string) => void;
  captureScreenshotBlob: (width: number, height: number) => Promise<Blob>;
  captureBatchPresetsZip: (
    presets: CameraPreset[],
    width: number,
    height: number,
    onProgress?: (idx: number, total: number, title: string) => void
  ) => Promise<{ name: string; blob: Blob }[]>;
  exportGLBBlob: (componentIds?: string[]) => Promise<Blob>;
}

interface Viewport3DProps {
  assembly: AircraftAssemblyData;
  selectedIds: string[];
  hiddenIds: Set<string>;
  isolatedIds: string[] | null;
  cutaway: CutawayState;
  renderSettings: RenderSettings;
  materialOverrides: Partial<Record<MaterialId, MaterialOverride>>;
  activePreset: CameraPreset;
  onSelectComponent: (id: string | null, additive: boolean) => void;
  onCameraUserMove?: () => void;
}

const THEME_CONFIG: Record<
  BackgroundTheme,
  { bg: number; fog: number; gridPrimary: number; gridSecondary: number; labelDark: boolean }
> = {
  studio_light: {
    bg: 0xeef1f5,
    fog: 0xeef1f5,
    gridPrimary: 0x94a3b8,
    gridSecondary: 0xcbd5e1,
    labelDark: false,
  },
  blueprint_slate: {
    bg: 0xdbe5f0,
    fog: 0xdbe5f0,
    gridPrimary: 0x64748b,
    gridSecondary: 0x94a3b8,
    labelDark: false,
  },
  dark_cad: {
    bg: 0x131820,
    fog: 0x131820,
    gridPrimary: 0x475569,
    gridSecondary: 0x263142,
    labelDark: true,
  },
  hangar_warm: {
    bg: 0xe9e4da,
    fog: 0xe9e4da,
    gridPrimary: 0x8c7b65,
    gridSecondary: 0xcbc2b3,
    labelDark: false,
  },
};

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _box3 = new THREE.Box3();

interface LabelProjection {
  id: string;
  label: string;
  anchorX: number;
  anchorY: number;
  x: number;
  y: number;
  selected: boolean;
}

export const Viewport3D = forwardRef<Viewport3DHandle, Viewport3DProps>(
  function Viewport3D(
    {
      assembly,
      selectedIds,
      hiddenIds,
      isolatedIds,
      cutaway,
      renderSettings,
      materialOverrides,
      activePreset,
      onSelectComponent,
      onCameraUserMove,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [labels, setLabels] = useState<LabelProjection[]>([]);
    const [webglFailed, setWebglFailed] = useState(false);

    // Refs to keep latest React state accessible in imperative / RAF callbacks without remounting WebGL
    const propsRef = useRef({
      assembly,
      selectedIds,
      hiddenIds,
      isolatedIds,
      cutaway,
      renderSettings,
      materialOverrides,
      onSelectComponent,
      onCameraUserMove,
    });
    propsRef.current = {
      assembly,
      selectedIds,
      hiddenIds,
      isolatedIds,
      cutaway,
      renderSettings,
      materialOverrides,
      onSelectComponent,
      onCameraUserMove,
    };

    const sceneStateRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      perspCam: THREE.PerspectiveCamera;
      orthoCam: THREE.OrthographicCamera;
      activeCam: THREE.PerspectiveCamera | THREE.OrthographicCamera;
      controls: OrbitControls;
      aircraftGroup: THREE.Group;
      meshMap: Map<
        string,
        {
          group: THREE.Group;
          mesh: THREE.Mesh;
          edges?: THREE.LineSegments;
          spec: StructuralComponentSpec;
          targetOffset: THREE.Vector3;
          currentOffset: THREE.Vector3;
        }
      >;
      matLib: WoodMaterialLibrary;
      axesHelper: THREE.AxesHelper;
      gridHelper: THREE.GridHelper;
      bboxHelper: THREE.Box3Helper;
      isSoftwareGl: boolean;
      cameraFlight: {
        active: boolean;
        targetPos: THREE.Vector3;
        targetLook: THREE.Vector3;
      };
      requestRender: () => void;
      rebuildAssembly: (asm: AircraftAssemblyData) => void;
      updateVisuals: () => void;
      syncLabels: () => void;
    } | null>(null);

    // Mount Three.js WebGLRenderer once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        try {
          const testCanvas = document.createElement('canvas');
          const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
          if (!gl) return true;
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
          const gpu = String(gl.getParameter(param));
          gl.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        } catch {
          return true;
        }
      })();

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          alpha: false,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: true,
        });
      } catch {
        setWebglFailed(true);
        return;
      }

      const width = container.clientWidth || 900;
      const height = container.clientHeight || 600;
      renderer.setSize(width, height);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

      const scene = new THREE.Scene();
      const theme = THEME_CONFIG[propsRef.current.renderSettings.bgTheme];
      scene.background = new THREE.Color(theme.bg);
      scene.fog = new THREE.FogExp2(theme.fog, 0.014);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmremGenerator.dispose();

      // 3-point CAD studio lighting rig
      const hemiLight = new THREE.HemisphereLight(0xdce8f8, 0x8d7b68, 0.72);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.85);
      keyLight.position.set(11, 16, -10);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 45;
      keyLight.shadow.camera.left = -11;
      keyLight.shadow.camera.right = 11;
      keyLight.shadow.camera.top = 11;
      keyLight.shadow.camera.bottom = -11;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xc8dcf5, 0.75);
      rimLight.position.set(-12, 8, 12);
      scene.add(rimLight);

      // Ground plane & grid (at wheel contact plane Y = -1.86)
      const gridHelper = new THREE.GridHelper(28, 28, theme.gridPrimary, theme.gridSecondary);
      gridHelper.position.y = -1.86;
      const gridMats = Array.isArray(gridHelper.material)
        ? gridHelper.material
        : [gridHelper.material];
      gridMats.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.45;
      });
      scene.add(gridHelper);

      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(28, 28),
        new THREE.ShadowMaterial({ opacity: 0.16 })
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -1.855;
      shadowPlane.receiveShadow = true;
      scene.add(shadowPlane);

      const axesHelper = new THREE.AxesHelper(2.4);
      axesHelper.position.set(0, -1.84, 0);
      scene.add(axesHelper);

      const bboxHelper = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color(0xd97706));
      bboxHelper.visible = false;
      scene.add(bboxHelper);

      // Cameras & OrbitControls
      const aspect = width / height;
      const perspCam = new THREE.PerspectiveCamera(38, aspect, 0.05, 180);
      perspCam.position.set(...activePreset.position);

      const frustumHalf = 6.5;
      const orthoCam = new THREE.OrthographicCamera(
        -frustumHalf * aspect,
        frustumHalf * aspect,
        frustumHalf,
        -frustumHalf,
        0.05,
        180
      );
      orthoCam.position.copy(perspCam.position);

      let activeCam: THREE.PerspectiveCamera | THREE.OrthographicCamera =
        propsRef.current.renderSettings.projection === 'orthographic' ? orthoCam : perspCam;

      const controls = new OrbitControls(activeCam, renderer.domElement);
      controls.target.set(...activePreset.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.minDistance = 0.4;
      controls.maxDistance = 48;
      controls.update();

      const aircraftGroup = new THREE.Group();
      scene.add(aircraftGroup);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const matLib = new WoodMaterialLibrary(maxAniso);
      const meshMap = new Map<
        string,
        {
          group: THREE.Group;
          mesh: THREE.Mesh;
          edges?: THREE.LineSegments;
          spec: StructuralComponentSpec;
          targetOffset: THREE.Vector3;
          currentOffset: THREE.Vector3;
        }
      >();

      const cameraFlight = {
        active: false,
        targetPos: new THREE.Vector3(...activePreset.position),
        targetLook: new THREE.Vector3(...activePreset.target),
      };

      let rafId = 0;
      let timerId = 0;
      let disposed = false;
      let renderBusy = false;
      let renderDirty = false;
      let lastTime = performance.now();
      let labelTickCounter = 0;

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          timerId = window.setTimeout(cb, 50);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        let polls = 0;
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED && polls++ < 16) {
            timerId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            timerId = window.setTimeout(cb, 50);
          }
        };
        timerId = window.setTimeout(poll, 5);
      }

      function syncLabels() {
        const st = sceneStateRef.current;
        if (!st) return;
        const { renderSettings: rs, selectedIds: sel } = propsRef.current;
        if (!rs.showAnnotations) {
          setLabels((prev) => (prev.length === 0 ? prev : []));
          return;
        }
        const w = renderer.domElement.clientWidth;
        const h = renderer.domElement.clientHeight;
        if (w <= 0 || h <= 0) return;

        const rawCandidates: (LabelProjection & { boxW: number; boxH: number })[] = [];
        for (const entry of st.meshMap.values()) {
          if (!entry.group.visible || !entry.spec.shortLabel || !entry.spec.annotationAnchor) {
            continue;
          }
          _vec3A.set(
            entry.spec.annotationAnchor[0] + entry.currentOffset.x,
            entry.spec.annotationAnchor[1] + entry.currentOffset.y,
            entry.spec.annotationAnchor[2] + entry.currentOffset.z
          );
          _vec3A.project(st.activeCam);
          if (_vec3A.z < -1 || _vec3A.z > 1) continue;
          const ax = (_vec3A.x * 0.5 + 0.5) * w;
          const ay = (-_vec3A.y * 0.5 + 0.5) * h;
          if (ax < 28 || ax > w - 28 || ay < 28 || ay > h - 28) continue;

          const boxW = Math.max(66, entry.spec.shortLabel.length * 6.5 + 18);
          const boxH = 22;
          rawCandidates.push({
            id: entry.spec.id,
            label: entry.spec.shortLabel,
            anchorX: ax,
            anchorY: ay,
            x: ax,
            y: ay - 16,
            selected: sel.includes(entry.spec.id),
            boxW,
            boxH,
          });
        }

        // Priority sort: selected first, then top-to-bottom for deterministic placement
        rawCandidates.sort((a, b) => {
          if (a.selected !== b.selected) return a.selected ? -1 : 1;
          return a.anchorY - b.anchorY;
        });

        const placed: (LabelProjection & { boxW: number; boxH: number })[] = [];
        const padX = 8;
        const padY = 6;
        const collides = (
          cx: number,
          cy: number,
          cw: number,
          ch: number,
          other: { x: number; y: number; boxW: number; boxH: number }
        ) => {
          return (
            Math.abs(cx - other.x) < (cw + other.boxW) * 0.5 + padX &&
            Math.abs(cy - other.y) < (ch + other.boxH) * 0.5 + padY
          );
        };
        const overlapsHud = (cx: number, cy: number, cw: number, ch: number) => {
          // Avoid top-left preset watermark & bottom-left navigation hint
          if (cx - cw * 0.5 < 310 && cy - ch * 0.5 < 78) return true;
          if (cx - cw * 0.5 < 370 && cy + ch * 0.5 > h - 42) return true;
          return false;
        };

        for (const cand of rawCandidates) {
          let bestX = Math.min(w - cand.boxW * 0.5 - 12, Math.max(cand.boxW * 0.5 + 12, cand.x));
          let bestY = Math.min(h - 24, Math.max(32, cand.y));

          const candidateOffsets: [number, number][] = [
            [0, 0],
            [0, -28],
            [0, 28],
            [-68, -22],
            [68, -22],
            [-85, 22],
            [85, 22],
            [0, -56],
            [0, 56],
            [-120, -48],
            [120, -48],
            [-120, 48],
            [120, 48],
            [0, -86],
            [0, 86],
          ];

          let foundClear = false;
          for (const [ox, oy] of candidateOffsets) {
            const tx = Math.min(
              w - cand.boxW * 0.5 - 12,
              Math.max(cand.boxW * 0.5 + 12, cand.anchorX + ox)
            );
            const ty = Math.min(h - 24, Math.max(32, cand.anchorY - 16 + oy));
            if (overlapsHud(tx, ty, cand.boxW, cand.boxH)) continue;
            const hit = placed.some((p) => collides(tx, ty, cand.boxW, cand.boxH, p));
            if (!hit) {
              bestX = tx;
              bestY = ty;
              foundClear = true;
              break;
            }
          }

          if (foundClear || cand.selected) {
            placed.push({ ...cand, x: bestX, y: bestY });
          }
        }

        setLabels(
          placed.map(({ id, label, anchorX, anchorY, x, y, selected }) => ({
            id,
            label,
            anchorX,
            anchorY,
            x,
            y,
            selected,
          }))
        );
      }

      function requestRender() {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        rafId = requestAnimationFrame(() => {
          if (disposed) {
            renderBusy = false;
            return;
          }
          renderDirty = false;
          const now = performance.now();
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;

          let needsMoreFrames = false;

          // Smooth camera flight
          if (cameraFlight.active) {
            if (isSoftwareGl) {
              activeCam.position.copy(cameraFlight.targetPos);
              controls.target.copy(cameraFlight.targetLook);
              cameraFlight.active = false;
            } else {
              const lambda = 7.5;
              activeCam.position.x = THREE.MathUtils.damp(
                activeCam.position.x,
                cameraFlight.targetPos.x,
                lambda,
                dt
              );
              activeCam.position.y = THREE.MathUtils.damp(
                activeCam.position.y,
                cameraFlight.targetPos.y,
                lambda,
                dt
              );
              activeCam.position.z = THREE.MathUtils.damp(
                activeCam.position.z,
                cameraFlight.targetPos.z,
                lambda,
                dt
              );
              controls.target.x = THREE.MathUtils.damp(
                controls.target.x,
                cameraFlight.targetLook.x,
                lambda,
                dt
              );
              controls.target.y = THREE.MathUtils.damp(
                controls.target.y,
                cameraFlight.targetLook.y,
                lambda,
                dt
              );
              controls.target.z = THREE.MathUtils.damp(
                controls.target.z,
                cameraFlight.targetLook.z,
                lambda,
                dt
              );
              const dist =
                activeCam.position.distanceTo(cameraFlight.targetPos) +
                controls.target.distanceTo(cameraFlight.targetLook);
              if (dist < 0.015) {
                activeCam.position.copy(cameraFlight.targetPos);
                controls.target.copy(cameraFlight.targetLook);
                cameraFlight.active = false;
              } else {
                needsMoreFrames = true;
              }
            }
          }

          // Smooth exploded-view transitions
          for (const entry of meshMap.values()) {
            const dx = Math.abs(entry.currentOffset.x - entry.targetOffset.x);
            const dy = Math.abs(entry.currentOffset.y - entry.targetOffset.y);
            const dz = Math.abs(entry.currentOffset.z - entry.targetOffset.z);
            if (dx + dy + dz > 0.004) {
              if (isSoftwareGl) {
                entry.currentOffset.copy(entry.targetOffset);
              } else {
                entry.currentOffset.x = THREE.MathUtils.damp(
                  entry.currentOffset.x,
                  entry.targetOffset.x,
                  9.0,
                  dt
                );
                entry.currentOffset.y = THREE.MathUtils.damp(
                  entry.currentOffset.y,
                  entry.targetOffset.y,
                  9.0,
                  dt
                );
                entry.currentOffset.z = THREE.MathUtils.damp(
                  entry.currentOffset.z,
                  entry.targetOffset.z,
                  9.0,
                  dt
                );
                needsMoreFrames = true;
              }
              entry.group.position.copy(entry.currentOffset);
            }
          }

          // Update orthographic frustum based on distance from target
          if (activeCam === orthoCam) {
            const dist = orthoCam.position.distanceTo(controls.target);
            const f = Math.max(0.8, dist * 0.42);
            const curAspect = renderer.domElement.clientWidth / Math.max(1, renderer.domElement.clientHeight);
            orthoCam.left = -f * curAspect;
            orthoCam.right = f * curAspect;
            orthoCam.top = f;
            orthoCam.bottom = -f;
            orthoCam.updateProjectionMatrix();
          }

          controls.update();
          try {
            renderer.render(scene, activeCam);
          } catch (err) {
            console.error('WebGL render error:', err);
          }

          labelTickCounter++;
          if (!needsMoreFrames || labelTickCounter % 3 === 0) {
            syncLabels();
          }

          const finish = () => {
            renderBusy = false;
            if (renderDirty || needsMoreFrames) {
              requestRender();
            }
          };
          if (isSoftwareGl) afterDraw(finish);
          else finish();
        });
      }

      controls.addEventListener('change', requestRender);
      controls.addEventListener('start', () => {
        cameraFlight.active = false;
        propsRef.current.onCameraUserMove?.();
      });

      const edgeLineMat = new THREE.LineBasicMaterial({
        color: 0x3b2a1a,
        transparent: true,
        opacity: 0.28,
      });

      function rebuildAssembly(asm: AircraftAssemblyData) {
        // Dispose old geometry/materials
        for (const entry of meshMap.values()) {
          entry.mesh.geometry.dispose();
          (entry.mesh.material as THREE.Material).dispose();
          if (entry.edges) {
            entry.edges.geometry.dispose();
          }
          aircraftGroup.remove(entry.group);
        }
        meshMap.clear();

        for (const comp of asm.components) {
          const geom = new THREE.BufferGeometry();
          geom.setAttribute('position', new THREE.BufferAttribute(comp.mesh.positions, 3));
          geom.setAttribute('normal', new THREE.BufferAttribute(comp.mesh.normals, 3));
          geom.setAttribute('uv', new THREE.BufferAttribute(comp.mesh.uvs, 2));
          geom.setIndex(new THREE.BufferAttribute(comp.mesh.indices, 1));
          geom.computeBoundingBox();
          geom.computeBoundingSphere();

          const mat = matLib.createMaterialInstance(
            comp.materialId,
            propsRef.current.materialOverrides[comp.materialId],
            propsRef.current.renderSettings.textureScale
          );

          const mesh = new THREE.Mesh(geom, mat);
          mesh.name = comp.id;
          mesh.userData.componentId = comp.id;
          mesh.castShadow = !comp.isExternalSkin && comp.materialId !== 'canopy_glass';
          mesh.receiveShadow = true;
          mesh.layers.enable(1); // Raycast layer

          const grp = new THREE.Group();
          grp.name = comp.id;
          grp.add(mesh);

          let edges: THREE.LineSegments | undefined;
          if (!comp.isExternalSkin && comp.materialId !== 'canopy_glass' && comp.materialId !== 'rubber_tire') {
            const edgeGeo = new THREE.EdgesGeometry(geom, 32);
            edges = new THREE.LineSegments(edgeGeo, edgeLineMat);
            edges.raycast = () => {};
            grp.add(edges);
          }

          aircraftGroup.add(grp);
          meshMap.set(comp.id, {
            group: grp,
            mesh,
            edges,
            spec: comp,
            targetOffset: new THREE.Vector3(),
            currentOffset: new THREE.Vector3(),
          });
        }

        if (!isSoftwareGl) {
          renderer.compile(scene, activeCam);
        }
        updateVisuals();
      }

      function updateVisuals() {
        const {
          selectedIds: sel,
          hiddenIds: hid,
          isolatedIds: iso,
          cutaway: cut,
          renderSettings: rs,
          materialOverrides: overrides,
        } = propsRef.current;

        const themeCfg = THEME_CONFIG[rs.bgTheme];
        (scene.background as THREE.Color).setHex(themeCfg.bg);
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.setHex(themeCfg.fog);
        }
        axesHelper.visible = rs.showAxes;

        // Handle camera projection switching cleanly
        const desiredCam = rs.projection === 'orthographic' ? orthoCam : perspCam;
        if (desiredCam !== activeCam) {
          desiredCam.position.copy(activeCam.position);
          desiredCam.quaternion.copy(activeCam.quaternion);
          activeCam = desiredCam;
          if (sceneStateRef.current) {
            sceneStateRef.current.activeCam = activeCam;
          }
          controls.object = activeCam;
          controls.update();
        }

        matLib.setTextureScale(rs.textureScale);

        _box3.makeEmpty();
        let hasSelectedBox = false;

        for (const entry of meshMap.values()) {
          const ov = overrides[entry.spec.materialId];
          const vis = resolveComponentVisual(entry.spec, cut, hid, iso, ov?.opacity);
          entry.group.visible = vis.visible;
          entry.targetOffset.set(vis.explodeOffset[0], vis.explodeOffset[1], vis.explodeOffset[2]);

          const mat = entry.mesh.material as THREE.MeshPhysicalMaterial;
          const baseMeta = matLib.getBaseMaterial(entry.spec.materialId);

          // Apply color & roughness overrides
          if (ov?.color) {
            mat.color.set(ov.color);
          } else {
            mat.color.copy(baseMeta.color);
          }
          mat.roughness = ov?.roughness !== undefined ? ov.roughness : baseMeta.roughness;

          // Opacity & transparency
          const isTransparent = vis.opacity < 0.99 || entry.spec.materialId === 'canopy_glass';
          if (mat.transparent !== isTransparent) {
            mat.transparent = isTransparent;
            mat.needsUpdate = true;
          }
          mat.opacity = vis.opacity;
          mat.depthWrite = !isTransparent;
          if (entry.spec.isExternalSkin) {
            entry.mesh.renderOrder = isTransparent ? 4 : 0;
          }

          // Render mode (Surface, Surface + Edges, Wireframe)
          mat.wireframe = rs.renderMode === 'wireframe';
          if (entry.edges) {
            entry.edges.visible =
              rs.renderMode === 'surface_edges' || (rs.edgeVisibility && rs.renderMode !== 'wireframe');
          }

          // Selection highlight
          const isSelected = sel.includes(entry.spec.id);
          if (isSelected) {
            mat.emissive.setHex(0xb45309);
            mat.emissiveIntensity = 0.42;
            if (entry.group.visible) {
              entry.mesh.geometry.computeBoundingBox();
              if (entry.mesh.geometry.boundingBox) {
                const tmpBox = entry.mesh.geometry.boundingBox.clone();
                tmpBox.translate(entry.targetOffset);
                _box3.union(tmpBox);
                hasSelectedBox = true;
              }
            }
          } else {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0.0;
          }
        }

        bboxHelper.box.copy(_box3);
        bboxHelper.visible = rs.showBoundingBox && hasSelectedBox;
        requestRender();
      }

      sceneStateRef.current = {
        renderer,
        scene,
        perspCam,
        orthoCam,
        activeCam,
        controls,
        aircraftGroup,
        meshMap,
        matLib,
        axesHelper,
        gridHelper,
        bboxHelper,
        isSoftwareGl,
        cameraFlight,
        requestRender,
        rebuildAssembly,
        updateVisuals,
        syncLabels,
      };

      // Build initial aircraft geometry
      rebuildAssembly(propsRef.current.assembly);

      // Raycasting pointer selection (distinguish click from drag)
      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(1);
      const pointerDownPos = new THREE.Vector2();
      const ndc = new THREE.Vector2();

      const onPointerDown = (ev: PointerEvent) => {
        pointerDownPos.set(ev.clientX, ev.clientY);
      };
      const onPointerUp = (ev: PointerEvent) => {
        const moveDist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
        if (moveDist > 5) return; // Ignore orbit/pan drag

        const rect = renderer.domElement.getBoundingClientRect();
        ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

        const curCam = sceneStateRef.current?.activeCam ?? perspCam;
        raycaster.setFromCamera(ndc, curCam);

        const targets: THREE.Object3D[] = [];
        for (const entry of meshMap.values()) {
          if (entry.group.visible) targets.push(entry.mesh);
        }
        const hits = raycaster.intersectObjects(targets, false);
        if (hits.length > 0) {
          const compId = hits[0].object.userData.componentId as string;
          propsRef.current.onSelectComponent(compId, ev.ctrlKey || ev.metaKey || ev.shiftKey);
        } else if (!ev.ctrlKey && !ev.metaKey && !ev.shiftKey) {
          propsRef.current.onSelectComponent(null, false);
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      // Resize observer
      const ro = new ResizeObserver(() => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        perspCam.aspect = w / h;
        perspCam.updateProjectionMatrix();
        if (activeCam === orthoCam) {
          const dist = orthoCam.position.distanceTo(controls.target);
          const f = Math.max(0.8, dist * 0.42);
          orthoCam.left = (-f * w) / h;
          orthoCam.right = (f * w) / h;
          orthoCam.top = f;
          orthoCam.bottom = -f;
          orthoCam.updateProjectionMatrix();
        }
        renderer.setSize(w, h);
        requestRender();
      });
      ro.observe(container);

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        clearTimeout(timerId);
        ro.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        controls.dispose();
        edgeLineMat.dispose();
        matLib.dispose();
        envTex.dispose();
        for (const entry of meshMap.values()) {
          entry.mesh.geometry.dispose();
          (entry.mesh.material as THREE.Material).dispose();
          if (entry.edges) entry.edges.geometry.dispose();
        }
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        sceneStateRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Rebuild geometry when parametric assembly updates
    useEffect(() => {
      sceneStateRef.current?.rebuildAssembly(assembly);
    }, [assembly]);

    // Update materials, visibility, cutaway, exploded target & render settings
    useEffect(() => {
      sceneStateRef.current?.updateVisuals();
    }, [selectedIds, hiddenIds, isolatedIds, cutaway, renderSettings, materialOverrides]);

    useImperativeHandle(ref, () => ({
      flyToPreset(preset: CameraPreset) {
        const st = sceneStateRef.current;
        if (!st) return;
        st.cameraFlight.targetPos.set(...preset.position);
        st.cameraFlight.targetLook.set(...preset.target);
        st.cameraFlight.active = true;
        st.requestRender();
      },
      resetCamera() {
        const st = sceneStateRef.current;
        if (!st) return;
        st.cameraFlight.targetPos.set(...activePreset.position);
        st.cameraFlight.targetLook.set(...activePreset.target);
        st.cameraFlight.active = true;
        st.requestRender();
      },
      focusComponent(componentId: string) {
        const st = sceneStateRef.current;
        if (!st) return;
        const entry = st.meshMap.get(componentId);
        if (!entry) return;
        entry.mesh.geometry.computeBoundingBox();
        const box = entry.mesh.geometry.boundingBox;
        if (!box) return;
        box.getCenter(_vec3A);
        box.getSize(_vec3B);
        _vec3A.add(entry.currentOffset);
        const radius = Math.max(0.8, _vec3B.length() * 0.85);
        st.cameraFlight.targetLook.copy(_vec3A);
        st.cameraFlight.targetPos.set(
          _vec3A.x + radius * 1.15,
          _vec3A.y + radius * 0.65,
          _vec3A.z - radius * 1.25
        );
        st.cameraFlight.active = true;
        st.requestRender();
      },
      async captureScreenshotBlob(width: number, height: number): Promise<Blob> {
        const st = sceneStateRef.current;
        if (!st) throw new Error('3D viewport not initialized');
        const { renderer, scene, activeCam } = st;
        const origW = renderer.domElement.clientWidth;
        const origH = renderer.domElement.clientHeight;
        const origPR = renderer.getPixelRatio();

        renderer.setPixelRatio(1);
        renderer.setSize(width, height, false);
        if (activeCam instanceof THREE.PerspectiveCamera) {
          activeCam.aspect = width / height;
          activeCam.updateProjectionMatrix();
        }
        renderer.render(scene, activeCam);

        const blob = await new Promise<Blob>((resolve, reject) => {
          renderer.domElement.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Canvas capture returned null'))),
            'image/png'
          );
        });

        // Restore viewport dimensions
        renderer.setPixelRatio(origPR);
        renderer.setSize(origW, origH, false);
        if (activeCam instanceof THREE.PerspectiveCamera) {
          activeCam.aspect = origW / Math.max(1, origH);
          activeCam.updateProjectionMatrix();
        }
        st.requestRender();
        return blob;
      },
      async captureBatchPresetsZip(presets, width, height, onProgress) {
        const st = sceneStateRef.current;
        if (!st) throw new Error('3D viewport not initialized');
        const { renderer, scene, activeCam, controls } = st;
        const origPos = activeCam.position.clone();
        const origTarget = controls.target.clone();
        const origW = renderer.domElement.clientWidth;
        const origH = renderer.domElement.clientHeight;
        const origPR = renderer.getPixelRatio();

        const results: { name: string; blob: Blob }[] = [];
        renderer.setPixelRatio(1);
        renderer.setSize(width, height, false);
        if (activeCam instanceof THREE.PerspectiveCamera) {
          activeCam.aspect = width / height;
          activeCam.updateProjectionMatrix();
        }

        for (let i = 0; i < presets.length; i++) {
          const p = presets[i];
          onProgress?.(i + 1, presets.length, p.title);
          activeCam.position.set(...p.position);
          controls.target.set(...p.target);
          controls.update();

          // Temporarily apply exploded offsets for Preset 08
          if (p.id === '08') {
            for (const entry of st.meshMap.values()) {
              entry.group.position.set(
                entry.spec.explodeVector[0] * 0.7,
                entry.spec.explodeVector[1] * 0.7,
                entry.spec.explodeVector[2] * 0.7
              );
            }
          } else {
            for (const entry of st.meshMap.values()) {
              entry.group.position.copy(entry.currentOffset);
            }
          }

          renderer.render(scene, activeCam);
          const blob = await new Promise<Blob>((resolve, reject) => {
            renderer.domElement.toBlob(
              (b) => (b ? resolve(b) : reject(new Error('Batch frame capture failed'))),
              'image/png'
            );
          });
          const safeTitle = p.title.replace(/[^a-zA-Z0-9]+/g, '_');
          results.push({ name: `${p.code}_${safeTitle}.png`, blob });
        }

        // Restore camera & mesh positions
        for (const entry of st.meshMap.values()) {
          entry.group.position.copy(entry.currentOffset);
        }
        activeCam.position.copy(origPos);
        controls.target.copy(origTarget);
        controls.update();
        renderer.setPixelRatio(origPR);
        renderer.setSize(origW, origH, false);
        if (activeCam instanceof THREE.PerspectiveCamera) {
          activeCam.aspect = origW / Math.max(1, origH);
          activeCam.updateProjectionMatrix();
        }
        st.requestRender();
        return results;
      },
      async exportGLBBlob(componentIds?: string[]): Promise<Blob> {
        const st = sceneStateRef.current;
        if (!st) throw new Error('3D viewport not initialized');
        const exportGroup = new THREE.Group();
        exportGroup.name = 'Aircraft_Wooden_Structure';
        for (const entry of st.meshMap.values()) {
          if (componentIds && !componentIds.includes(entry.spec.id)) continue;
          const cloneMesh = entry.mesh.clone();
          cloneMesh.position.copy(entry.currentOffset);
          cloneMesh.name = entry.spec.name;
          exportGroup.add(cloneMesh);
        }
        const exporter = new GLTFExporter();
        const glb = await exporter.parseAsync(exportGroup, { binary: true });
        return new Blob([glb as ArrayBuffer], { type: 'model/gltf-binary' });
      },
    }));

    const isDarkTheme = renderSettings.bgTheme === 'dark_cad';

    return (
      <div
        className="relative w-full h-full overflow-hidden select-none"
        data-testid="viewport-3d-container"
      >
        <div
          ref={mountRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          data-testid="webgl-canvas-mount"
        />

        {webglFailed && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-100 p-8 text-center">
            <div className="max-w-md border border-slate-300 bg-white p-6 rounded-lg shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">
                WebGL Context Unavailable
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Interactive 3D rendering requires WebGL support. Structural exploration, validation, and CAD mesh export remain accessible via the Explorer and Inspector panels.
              </p>
            </div>
          </div>
        )}

        {/* Structural Reference Callout Labels with Leader Lines (HTML projected over 3D canvas) */}
        {renderSettings.showAnnotations && labels.length > 0 && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <svg className="pointer-events-none absolute inset-0 w-full h-full">
              {labels.map((lbl) => (
                <g key={`leader_${lbl.id}`}>
                  <line
                    x1={lbl.anchorX}
                    y1={lbl.anchorY}
                    x2={lbl.x}
                    y2={lbl.y}
                    stroke={lbl.selected ? '#D97706' : isDarkTheme ? '#94A3B8' : '#475569'}
                    strokeWidth={lbl.selected ? 1.5 : 1}
                    strokeOpacity={0.85}
                  />
                  <circle
                    cx={lbl.anchorX}
                    cy={lbl.anchorY}
                    r={lbl.selected ? 3 : 2.2}
                    fill={lbl.selected ? '#D97706' : isDarkTheme ? '#F8FAFC' : '#1E293B'}
                  />
                </g>
              ))}
            </svg>
            {labels.map((lbl) => (
              <button
                key={lbl.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectComponent(lbl.id, e.ctrlKey || e.metaKey || e.shiftKey);
                }}
                style={{
                  transform: `translate(${Math.round(lbl.x)}px, ${Math.round(lbl.y)}px) translate(-50%, -50%)`,
                }}
                className={`pointer-events-auto absolute top-0 left-0 px-2 py-0.5 text-[11px] font-medium leading-tight border rounded shadow-xs transition-colors whitespace-nowrap ${
                  lbl.selected
                    ? 'bg-amber-600 text-white border-amber-700 z-20'
                    : isDarkTheme
                    ? 'bg-slate-900/90 text-slate-100 border-slate-600 hover:border-amber-400 z-10'
                    : 'bg-[#FFFDF5]/95 text-slate-900 border-slate-400 hover:border-amber-600 z-10'
                }`}
              >
                {lbl.label}
              </button>
            ))}
          </div>
        )}

        {/* Subtle Viewport Camera Preset Watermark & Quick Hint */}
        <div
          className={`pointer-events-none absolute top-3 left-3 px-2.5 py-1.5 rounded border text-xs ${
            isDarkTheme
              ? 'bg-slate-900/85 border-slate-700 text-slate-200'
              : 'bg-white/90 border-slate-300/80 text-slate-800'
          }`}
        >
          <div className="font-semibold tracking-tight">
            {activePreset.code} · {activePreset.title}
          </div>
          <div
            className={`text-[11px] ${
              isDarkTheme ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            {activePreset.subtitle}
          </div>
        </div>

        <div
          className={`pointer-events-none absolute bottom-3 left-3 px-2 py-1 rounded text-[11px] ${
            isDarkTheme
              ? 'bg-slate-900/75 text-slate-400'
              : 'bg-white/80 text-slate-600'
          }`}
        >
          Orbit: Drag · Pan: Right-Drag · Zoom: Scroll · Click part to inspect
        </div>
      </div>
    );
  }
);
