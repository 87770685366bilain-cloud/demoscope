import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import type { MapMistakeMarker, TacticalMapLayout } from '../data/mapLayouts';
import type { MistakeSeverity } from '../types';

interface TacticalMap3DProps {
  layout: TacticalMapLayout;
  markers: MapMistakeMarker[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const WORLD_SCALE = 0.48; // maps 0..100 into -24..+24 world units

function toWorldX(x: number): number {
  return (x - 50) * WORLD_SCALE;
}

function toWorldZ(y: number): number {
  return (y - 50) * WORLD_SCALE;
}

const SEVERITY_HEX: Record<MistakeSeverity, number> = {
  critical: 0xe5484d,
  major: 0xe5a024,
  minor: 0x5b9bd5,
};

function createProceduralFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#11151B';
    ctx.fillRect(0, 0, size, size);

    // Subtle concrete noise speckles
    for (let i = 0; i < 6000; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const shade = 20 + Math.floor(Math.random() * 14);
      ctx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 8})`;
      ctx.fillRect(px, py, 2, 2);
    }

    // Fine tactical grid
    ctx.strokeStyle = 'rgba(130, 148, 174, 0.08)';
    ctx.lineWidth = 1;
    const stepSmall = size / 20;
    for (let i = 0; i <= 20; i++) {
      const pos = i * stepSmall;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();
    }

    // Major tactical grid
    ctx.strokeStyle = 'rgba(229, 160, 36, 0.14)';
    ctx.lineWidth = 2;
    const stepBig = size / 5;
    for (let i = 0; i <= 5; i++) {
      const pos = i * stepBig;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  return texture;
}

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();

export function TacticalMap3D({ layout, markers, selectedId, onSelect }: TacticalMap3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const cameraGoalRef = useRef<{ pos: THREE.Vector3; look: THREE.Vector3 } | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const markerVisualsRef = useRef<
    Map<
      string,
      {
        group: THREE.Group;
        crownMat: THREE.MeshStandardMaterial;
        ringMat: THREE.MeshBasicMaterial;
        baseColor: number;
        arcMat: THREE.MeshStandardMaterial | null;
        enemyGroup: THREE.Group | null;
      }
    >
  >(new Map());
  const markersRef = useRef(markers);
  markersRef.current = markers;

  // Build scene once per layout change
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const testCanvas = document.createElement('canvas');
      const gl = testCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 480;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1015);
    scene.fog = new THREE.FogExp2(0x0d1015, 0.0085);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 220);
    camera.position.set(22, 34, 38);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Environment map for subtle metallic speculars on beacons and trim
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Three-point warm/cool studio rig
    const hemiLight = new THREE.HemisphereLight(0x8fa8c8, 0x1b1e24, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe7c2, 1.9);
    keyLight.position.set(26, 42, 22);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -30;
      keyLight.shadow.camera.right = 30;
      keyLight.shadow.camera.top = 30;
      keyLight.shadow.camera.bottom = -30;
      keyLight.shadow.camera.near = 5;
      keyLight.shadow.camera.far = 110;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x5b9bd5, 0.7);
    rimLight.position.set(-28, 18, -26);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.minDistance = 10;
    controls.maxDistance = 88;
    controls.target.set(0, 0.8, 0);

    // Extended surrounding plane for grounded spatial horizon
    const outerFloorGeo = new THREE.PlaneGeometry(240, 240);
    const outerFloorMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e12,
      roughness: 0.96,
      metalness: 0.05,
    });
    const outerFloor = new THREE.Mesh(outerFloorGeo, outerFloorMat);
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.45;
    scene.add(outerFloor);

    // Arena plinth slab
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const floorTex = createProceduralFloorTexture(maxAniso);
    const slabGeo = new THREE.BoxGeometry(50, 0.4, 50);
    const slabMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.86,
      metalness: 0.14,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.y = -0.2;
    slab.receiveShadow = true;
    scene.add(slab);

    // Architectural rim molding around slab
    const rimGeo = new THREE.BoxGeometry(50.6, 0.18, 50.6);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x262c36,
      roughness: 0.45,
      metalness: 0.72,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = -0.32;
    scene.add(rim);

    // Shared materials with varied roughness/metalness
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x232934,
      roughness: 0.88,
      metalness: 0.08,
    });
    const wallCapMat = new THREE.MeshStandardMaterial({
      color: 0x3b4556,
      roughness: 0.42,
      metalness: 0.58,
    });
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0x353f4e,
      roughness: 0.72,
      metalness: 0.22,
    });
    const boxTrimMat = new THREE.MeshStandardMaterial({
      color: 0xc29238,
      roughness: 0.35,
      metalness: 0.68,
    });
    const platformMat = new THREE.MeshStandardMaterial({
      color: 0x1c212b,
      roughness: 0.9,
      metalness: 0.1,
    });

    const disposableGeos: THREE.BufferGeometry[] = [outerFloorGeo, slabGeo, rimGeo];
    const disposableMats: THREE.Material[] = [
      outerFloorMat,
      slabMat,
      rimMat,
      wallMat,
      wallCapMat,
      boxMat,
      boxTrimMat,
      platformMat,
    ];

    // Sites & spawn pads (y offset >= 0.02 to prevent z-fighting)
    for (const site of layout.sites) {
      const w = site.w * WORLD_SCALE;
      const d = site.h * WORLD_SCALE;
      const isBomb = site.kind === 'bomb';
      const isCt = site.kind === 'spawn_ct';
      const padGeo = new THREE.BoxGeometry(w, 0.06, d);
      const padMat = new THREE.MeshStandardMaterial({
        color: isBomb ? 0x3a2b13 : isCt ? 0x16263a : 0x2e2315,
        emissive: isBomb ? 0xe5a024 : isCt ? 0x3b82c4 : 0x996d3a,
        emissiveIntensity: 0.22,
        roughness: 0.78,
        metalness: 0.15,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(toWorldX(site.x), 0.03, toWorldZ(site.y));
      pad.receiveShadow = true;
      scene.add(pad);

      // Edge frame outline
      const edgeGeo = new THREE.EdgesGeometry(padGeo);
      const edgeMat = new THREE.LineBasicMaterial({
        color: isBomb ? 0xe5a024 : isCt ? 0x5b9bd5 : 0xc28f52,
        transparent: true,
        opacity: 0.7,
      });
      const edges = new THREE.LineSegments(edgeGeo, edgeMat);
      pad.add(edges);

      disposableGeos.push(padGeo, edgeGeo);
      disposableMats.push(padMat, edgeMat);
    }

    // Build walls & composite cover crates
    for (const wall of layout.walls) {
      const w = wall.w * WORLD_SCALE;
      const d = wall.h * WORLD_SCALE;
      const h = wall.height;
      const grp = new THREE.Group();
      grp.position.set(toWorldX(wall.x), wall.elevation ?? 0, toWorldZ(wall.y));

      const bodyGeo = new THREE.BoxGeometry(w, h, d);
      const body = new THREE.Mesh(
        bodyGeo,
        wall.kind === 'box' ? boxMat : wall.kind === 'platform' ? platformMat : wallMat
      );
      body.position.y = h / 2;
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = true;
      grp.add(body);
      disposableGeos.push(bodyGeo);

      if (wall.kind === 'box') {
        // Composite top metal band trim
        const trimGeo = new THREE.BoxGeometry(w + 0.1, 0.14, d + 0.1);
        const trim = new THREE.Mesh(trimGeo, boxTrimMat);
        trim.position.y = h - 0.16;
        grp.add(trim);
        disposableGeos.push(trimGeo);
      } else if (wall.kind === 'wall') {
        // Architectural coping cap on top of walls
        const capGeo = new THREE.BoxGeometry(w + 0.08, 0.16, d + 0.08);
        const cap = new THREE.Mesh(capGeo, wallCapMat);
        cap.position.y = h + 0.08;
        grp.add(cap);
        disposableGeos.push(capGeo);
      }

      scene.add(grp);
    }

    // Mistake markers & enemy threat arcs
    const markerGroupRoot = new THREE.Group();
    scene.add(markerGroupRoot);
    const clickTargets: THREE.Object3D[] = [];
    markerVisualsRef.current.clear();

    const plinthGeo = new THREE.CylinderGeometry(0.95, 1.15, 0.22, 20);
    const collarGeo = new THREE.CylinderGeometry(0.5, 0.65, 0.18, 16);
    const crownGeo = new THREE.OctahedronGeometry(0.72, 0);
    const ringGeo = new THREE.TorusGeometry(1.15, 0.07, 10, 28);
    const hitGeo = new THREE.CylinderGeometry(1.5, 1.5, 7, 12);
    const enemyBaseGeo = new THREE.CylinderGeometry(0.52, 0.6, 0.12, 16);
    const enemyTorsoGeo = new THREE.CylinderGeometry(0.28, 0.36, 1.35, 14);
    const enemyHeadGeo = new THREE.SphereGeometry(0.28, 14, 14);

    disposableGeos.push(
      plinthGeo,
      collarGeo,
      crownGeo,
      ringGeo,
      hitGeo,
      enemyBaseGeo,
      enemyTorsoGeo,
      enemyHeadGeo
    );

    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1b2029,
      roughness: 0.38,
      metalness: 0.78,
    });
    const enemyBodyMat = new THREE.MeshStandardMaterial({
      color: 0x3b2326,
      roughness: 0.65,
      metalness: 0.2,
    });
    disposableMats.push(hitMat, darkMetalMat, enemyBodyMat);

    for (const m of markers) {
      const baseColor = SEVERITY_HEX[m.severity];
      const wx = toWorldX(m.x);
      const wz = toWorldZ(m.y);
      const pillarHeight = m.severity === 'critical' ? 4.4 : m.severity === 'major' ? 3.4 : 2.6;
      const baseY = m.elevation * 1.1;

      const beacon = new THREE.Group();
      beacon.position.set(wx, baseY, wz);

      // Part 1: Grounded plinth base
      const plinth = new THREE.Mesh(plinthGeo, darkMetalMat);
      plinth.position.y = 0.11;
      plinth.castShadow = !isSoftwareGl;
      beacon.add(plinth);

      // Part 2: Collar
      const collar = new THREE.Mesh(collarGeo, darkMetalMat);
      collar.position.y = 0.31;
      beacon.add(collar);

      // Part 3: Vertical elevation shaft
      const shaftGeo = new THREE.CylinderGeometry(0.11, 0.15, pillarHeight, 10);
      const crownMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 0.65,
        roughness: 0.22,
        metalness: 0.55,
      });
      const shaft = new THREE.Mesh(shaftGeo, crownMat);
      shaft.position.y = 0.3 + pillarHeight / 2;
      beacon.add(shaft);
      disposableGeos.push(shaftGeo);
      disposableMats.push(crownMat);

      // Part 4: Diamond crown beacon
      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.position.y = 0.3 + pillarHeight + 0.65;
      crown.scale.set(1, 1.35, 1);
      crown.castShadow = !isSoftwareGl;
      beacon.add(crown);

      // Part 5: Horizontal tactical floor ring
      const ringMat = new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.55,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.12;
      beacon.add(ring);
      disposableMats.push(ringMat);

      // Invisible raycast proxy cylinder on layer 1
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.y = pillarHeight / 2 + 0.5;
      hitMesh.userData.mistakeId = m.id;
      hitMesh.layers.set(1);
      beacon.add(hitMesh);
      clickTargets.push(hitMesh);

      markerGroupRoot.add(beacon);

      // Enemy shooter pawn proxy + parabolic threat arc
      let enemyGroup: THREE.Group | null = null;
      let arcMat: THREE.MeshStandardMaterial | null = null;

      if (m.enemyX !== null && m.enemyY !== null) {
        const ex = toWorldX(m.enemyX);
        const ez = toWorldZ(m.enemyY);

        enemyGroup = new THREE.Group();
        enemyGroup.position.set(ex, 0, ez);

        const eBase = new THREE.Mesh(enemyBaseGeo, darkMetalMat);
        eBase.position.y = 0.06;
        enemyGroup.add(eBase);

        const eTorso = new THREE.Mesh(enemyTorsoGeo, enemyBodyMat);
        eTorso.position.y = 0.8;
        enemyGroup.add(eTorso);

        const eHead = new THREE.Mesh(enemyHeadGeo, crownMat);
        eHead.position.y = 1.72;
        enemyGroup.add(eHead);

        markerGroupRoot.add(enemyGroup);

        const startPt = new THREE.Vector3(ex, 1.72, ez);
        const endPt = new THREE.Vector3(wx, baseY + 1.8, wz);
        const midPt = new THREE.Vector3(
          (ex + wx) / 2,
          Math.max(baseY, 1.72) + Math.min(4.2, startPt.distanceTo(endPt) * 0.24),
          (ez + wz) / 2
        );
        const curve = new THREE.QuadraticBezierCurve3(startPt, midPt, endPt);
        const arcGeo = new THREE.TubeGeometry(curve, 24, 0.08, 8, false);
        arcMat = new THREE.MeshStandardMaterial({
          color: baseColor,
          emissive: baseColor,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.65,
          roughness: 0.35,
          metalness: 0.4,
        });
        const arcMesh = new THREE.Mesh(arcGeo, arcMat);
        markerGroupRoot.add(arcMesh);

        disposableGeos.push(arcGeo);
        disposableMats.push(arcMat);
      }

      markerVisualsRef.current.set(m.id, {
        group: beacon,
        crownMat,
        ringMat,
        baseColor,
        arcMat,
        enemyGroup,
      });
    }

    // Raycasting setup (restricted to layer 1 proxy hit meshes)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickTargets, false);
      if (hits.length > 0) {
        const mistakeId = hits[0].object.userData.mistakeId as string | undefined;
        if (mistakeId) {
          onSelectRef.current(mistakeId);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Pre-compile shaders on real GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // On-demand coalesced rendering loop with software WebGL fence pacing
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        const now = performance.now();
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;
        renderDirty = false;

        let keepGoing = false;
        const goal = cameraGoalRef.current;
        if (goal) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, 6.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, 6.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, 6.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.look.x, 6.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.look.y, 6.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.look.z, 6.5, dt);

          const distPos = camera.position.distanceTo(goal.pos);
          const distLook = controls.target.distanceTo(goal.look);
          if (distPos < 0.08 && distLook < 0.08) {
            camera.position.copy(goal.pos);
            controls.target.copy(goal.look);
            cameraGoalRef.current = null;
          } else {
            keepGoing = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || keepGoing) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      cameraGoalRef.current = null;
    });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      envTarget.dispose();
      floorTex.dispose();
      for (const g of disposableGeos) g.dispose();
      for (const mat of disposableMats) mat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      requestRenderRef.current = null;
    };
  }, [layout, markers]);

  // Highlight selected mistake & smoothly focus camera
  useEffect(() => {
    markerVisualsRef.current.forEach((vis, id) => {
      const hasSel = selectedId !== null;
      const isSel = id === selectedId;

      if (isSel) {
        vis.crownMat.emissiveIntensity = 1.45;
        vis.ringMat.opacity = 0.95;
        vis.group.scale.setScalar(1.22);
        if (vis.arcMat) vis.arcMat.opacity = 0.95;
        if (vis.enemyGroup) vis.enemyGroup.visible = true;
      } else {
        vis.crownMat.emissiveIntensity = hasSel ? 0.25 : 0.65;
        vis.ringMat.opacity = hasSel ? 0.2 : 0.52;
        vis.group.scale.setScalar(1.0);
        if (vis.arcMat) vis.arcMat.opacity = hasSel ? 0.14 : 0.55;
        if (vis.enemyGroup) vis.enemyGroup.visible = !hasSel;
      }
    });

    if (selectedId) {
      const target = markersRef.current.find((m) => m.id === selectedId);
      if (target) {
        const wx = toWorldX(target.x);
        const wz = toWorldZ(target.y);
        _camTargetLook.set(wx, 1.5, wz);
        _camTargetPos.set(wx + 12, 16, wz + 16);
        cameraGoalRef.current = {
          pos: _camTargetPos.clone(),
          look: _camTargetLook.clone(),
        };
      }
    }
    requestRenderRef.current?.();
  }, [selectedId, markers]);

  const setPresetCamera = (mode: 'iso' | 'top' | 'focus' | 'reset') => {
    if (mode === 'top') {
      cameraGoalRef.current = {
        pos: new THREE.Vector3(0, 56, 2),
        look: new THREE.Vector3(0, 0, 0),
      };
    } else if (mode === 'focus' && selectedId) {
      const target = markersRef.current.find((m) => m.id === selectedId);
      if (target) {
        const wx = toWorldX(target.x);
        const wz = toWorldZ(target.y);
        cameraGoalRef.current = {
          pos: new THREE.Vector3(wx + 10, 12, wz + 12),
          look: new THREE.Vector3(wx, 1.5, wz),
        };
      }
    } else {
      cameraGoalRef.current = {
        pos: new THREE.Vector3(22, 34, 38),
        look: new THREE.Vector3(0, 0.8, 0),
      };
    }
    requestRenderRef.current?.();
  };

  return (
    <div className="relative w-full h-[460px] sm:h-[520px] rounded-xl border border-[#262C36] bg-[#0D1015] overflow-hidden">
      {/* Dedicated isolated WebGL mount */}
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {contextLost && (
        <div className="absolute inset-0 bg-[#0D1015] flex items-center justify-center p-6 text-center z-20">
          <p className="text-sm text-[#9AA4B2]">
            Контекст WebGL временно приостановлен. Переключитесь на 2D схему или обновите страницу.
          </p>
        </div>
      )}

      {/* Minimal top-left label (solid dark backing, zero backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute top-3.5 left-4 px-2.5 py-1 rounded-md bg-[#11151B]/90 border border-[#262C36] text-xs text-[#D4DAE3]">
        <span className="font-medium text-[#ECEFF4]">{layout.name}</span>
        <span className="mx-1.5 text-[#5F6876]" aria-hidden="true">·</span>
        <span className="text-[#9AA4B2]">3D арена (ЛКМ: вращать · колёсико: зум)</span>
      </div>

      {/* Collapsible bottom control dock (solid rgba surface, no backdrop-filter) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#B8C0CC] bg-[#14171CEB] hover:text-[#ECEFF4] border border-[#2A313D] rounded-md cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {dockCollapsed ? 'Камера' : 'Скрыть'}
        </button>

        {!dockCollapsed && (
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#14171CF0] border border-[#2A313D]">
            <button
              type="button"
              onClick={() => setPresetCamera('iso')}
              className="px-3 py-1.5 text-xs font-medium text-[#DCE1E9] hover:bg-[#232934] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Изометрия
            </button>
            <button
              type="button"
              onClick={() => setPresetCamera('top')}
              className="px-3 py-1.5 text-xs font-medium text-[#DCE1E9] hover:bg-[#232934] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Сверху
            </button>
            <button
              type="button"
              disabled={!selectedId}
              onClick={() => setPresetCamera('focus')}
              className="px-3 py-1.5 text-xs font-medium text-[#E5A024] hover:bg-[#232934] disabled:text-[#555E6D] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              К ошибке
            </button>
            <button
              type="button"
              onClick={() => setPresetCamera('reset')}
              aria-label="Сбросить камеру"
              className="p-1.5 text-[#9AA4B2] hover:text-[#ECEFF4] hover:bg-[#232934] rounded-md transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
