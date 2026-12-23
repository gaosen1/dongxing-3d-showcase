import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  LANDMARKS,
  LandmarkId,
  OVERVIEW_CAMERA,
  TimeOfDay,
  ViewMode,
  WATER_Y,
  getRiverCenterZ,
} from '../data/scenicData';
import { LandmarksRig, buildLandmarks } from './landmarks';
import { ShuttleRig, buildShuttleSystem } from './shuttle';
import { TerrainRig, buildTerrain } from './terrain';

export interface ProjectedMarker {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface SceneCallbacks {
  onSelectLandmark: (id: Exclude<LandmarkId, 'overview' | 'shuttle'>) => void;
  onMarkersUpdate: (markers: Record<string, ProjectedMarker>) => void;
}

interface HeatColumn {
  group: THREE.Group;
  pillar: THREE.Mesh;
  ring: THREE.Mesh;
  targetHeight: number;
}

const REGION_MARKERS: { id: string; pos: [number, number, number] }[] = [
  { id: 'region-cn', pos: [-6, 6, -59] },
  { id: 'region-vn', pos: [-8, 6, 48] },
  { id: 'region-river', pos: [-8, 3, getRiverCenterZ(-8)] },
];

export class DongxingScene {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;

  private terrain: TerrainRig;
  private landmarks: LandmarksRig;
  private shuttle: ShuttleRig;
  private heatColumns: HeatColumn[] = [];

  private rafId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private lastFrameTime = 0;
  private interacting = false;

  private timeOfDay: TimeOfDay = 'day';
  private viewMode: ViewMode = 'tour';
  private autoRotate = false;
  private followShuttle = false;

  // 相机 flyTo 缓动状态
  private animActive = false;
  private animStart = 0;
  private animDuration = 1.15;
  private fromPos = new THREE.Vector3();
  private toPos = new THREE.Vector3();
  private fromTarget = new THREE.Vector3();
  private toTarget = new THREE.Vector3();

  // 拾取状态
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = new THREE.Vector2();
  private disposed = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dbeafe');
    this.scene.fog = new THREE.FogExp2('#dbeafe', 0.0022);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 650);
    this.camera.position.set(...OVERVIEW_CAMERA.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...OVERVIEW_CAMERA.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
    this.controls.minDistance = 20;
    this.controls.maxDistance = 240;
    this.controls.autoRotateSpeed = 0.55;

    // 灯光系统
    this.hemiLight = new THREE.HemisphereLight('#f0f9ff', '#5c6e58', 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff7e6', 1.85);
    this.sunLight.position.set(68, 95, 58);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 290;
    const d = 128;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight('#93c5fd', 0.45);
    this.fillLight.position.set(-70, 45, -60);
    this.scene.add(this.fillLight);

    // 场景实体
    this.terrain = buildTerrain();
    this.scene.add(this.terrain.group);

    this.landmarks = buildLandmarks();
    this.scene.add(this.landmarks.group);

    this.shuttle = buildShuttleSystem();
    this.scene.add(this.shuttle.group);

    this.loadRealShanhaiModel();
    this.buildHeatColumns();
    this.applyTimeOfDay('day');

    // 交互事件
    this.controls.addEventListener('start', this.handleUserInteract);
    this.controls.addEventListener('end', this.handleUserInteractEnd);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);

    this.animate();
  }

  private loadRealShanhaiModel() {
    const loader = new GLTFLoader();
    loader.load(
      '/models/shanhai_plaza_clean.glb',
      (gltf) => {
        if (this.disposed) return;
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const maxHoriz = Math.max(size.x, size.z, 0.001);
        const scale = 34 / maxHoriz;

        const wrapper = new THREE.Group();
        wrapper.name = 'RealShanhaiPlaza';
        root.scale.setScalar(scale);
        root.traverse((obj) => {
          obj.userData.landmarkId = 'shanhai';
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => {
              if (m instanceof THREE.MeshStandardMaterial) {
                m.roughness = 0.92;
                m.metalness = 0.0;
                if (m.map) {
                  m.map.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
                }
              }
            });
          }
        });

        wrapper.add(root);
        wrapper.position.set(88, WATER_Y + 0.55, 16);
        wrapper.rotation.y = -0.35;
        this.scene.add(wrapper);
        this.landmarks.pickTargets.push(wrapper);
        this.renderer.shadowMap.needsUpdate = true;

        // 夜景柔和洗墙灯
        const light = new THREE.PointLight('#7dd3fc', this.timeOfDay === 'night' ? 16 : 0, 36);
        light.position.set(88, WATER_Y + 12, 18);
        this.scene.add(light);
        this.landmarks.nightLights.push(light);
      },
      undefined,
      (err) => {
        console.warn('Shanhai real-3D GLB load warning:', err);
      }
    );
  }

  private buildHeatColumns() {
    LANDMARKS.forEach((lm) => {
      const g = new THREE.Group();
      const targetHeight = 8 + (lm.metrics.revenueShare / 100) * 24;

      const pillarMat = new THREE.MeshStandardMaterial({
        color: lm.color,
        emissive: new THREE.Color(lm.color),
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.72,
        roughness: 0.25,
      });
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.5, 1, 20), pillarMat);
      pillar.position.y = 0.5;
      g.add(pillar);

      const ringMat = new THREE.MeshBasicMaterial({
        color: lm.color,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.4, 32), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.35;
      g.add(ring);

      const offsetX =
        lm.id === 'bridge2' ? 16.5 : lm.id === 'bridge1' ? -11.5 : lm.id === 'shanhai' ? 14 : 8.5;
      const offsetZ = lm.id === 'bridge2' ? -6.0 : lm.id === 'shanhai' ? -10.5 : 5.5;
      g.position.set(lm.position[0] + offsetX, lm.position[1] + 0.2, lm.position[2] + offsetZ);
      g.visible = false;
      this.scene.add(g);

      this.heatColumns.push({ group: g, pillar, ring, targetHeight });
    });
  }

  public setTimeOfDay(mode: TimeOfDay) {
    this.timeOfDay = mode;
    this.applyTimeOfDay(mode);
  }

  private applyTimeOfDay(mode: TimeOfDay) {
    const isNight = mode === 'night';
    const isSunset = mode === 'sunset';

    if (mode === 'day') {
      this.scene.background = new THREE.Color('#d8ebfa');
      (this.scene.fog as THREE.FogExp2).color.set('#d8ebfa');
      (this.scene.fog as THREE.FogExp2).density = 0.002;
      this.hemiLight.color.set('#f0f9ff');
      this.hemiLight.groundColor.set('#647462');
      this.hemiLight.intensity = 0.9;
      this.sunLight.color.set('#fff8e7');
      this.sunLight.intensity = 1.9;
      this.sunLight.position.set(68, 95, 58);
      this.fillLight.color.set('#93c5fd');
      this.fillLight.intensity = 0.45;
      this.renderer.toneMappingExposure = 1.08;

      this.terrain.waterMaterial.uniforms.uShallowColor.value.set('#2fb6b8');
      this.terrain.waterMaterial.uniforms.uDeepColor.value.set('#0f5e7a');
      this.terrain.waterMaterial.uniforms.uSunColor.value.set('#fff5d6');
      this.terrain.waterMaterial.uniforms.uSunDir.value.set(0.5, 0.7, 0.4).normalize();
      this.terrain.cityWindowMat.emissiveIntensity = 0.0;
    } else if (isSunset) {
      this.scene.background = new THREE.Color('#2c243b');
      (this.scene.fog as THREE.FogExp2).color.set('#3f2b3d');
      (this.scene.fog as THREE.FogExp2).density = 0.0024;
      this.hemiLight.color.set('#fdba74');
      this.hemiLight.groundColor.set('#312e47');
      this.hemiLight.intensity = 0.72;
      this.sunLight.color.set('#ff8b4a');
      this.sunLight.intensity = 2.1;
      this.sunLight.position.set(-92, 34, 48);
      this.fillLight.color.set('#a78bfa');
      this.fillLight.intensity = 0.45;
      this.renderer.toneMappingExposure = 1.04;

      this.terrain.waterMaterial.uniforms.uShallowColor.value.set('#c26d5c');
      this.terrain.waterMaterial.uniforms.uDeepColor.value.set('#1e293b');
      this.terrain.waterMaterial.uniforms.uSunColor.value.set('#ffb36b');
      this.terrain.waterMaterial.uniforms.uSunDir.value.set(-0.7, 0.25, 0.35).normalize();
      this.terrain.cityWindowMat.emissiveIntensity = 0.14;
    } else {
      this.scene.background = new THREE.Color('#09101f');
      (this.scene.fog as THREE.FogExp2).color.set('#0b1326');
      (this.scene.fog as THREE.FogExp2).density = 0.0028;
      this.hemiLight.color.set('#38bdf8');
      this.hemiLight.groundColor.set('#0f172a');
      this.hemiLight.intensity = 0.42;
      this.sunLight.color.set('#60a5fa');
      this.sunLight.intensity = 0.58;
      this.sunLight.position.set(-40, 82, -55);
      this.fillLight.color.set('#1e3a8a');
      this.fillLight.intensity = 0.32;
      this.renderer.toneMappingExposure = 1.15;

      this.terrain.waterMaterial.uniforms.uShallowColor.value.set('#0c4a6e');
      this.terrain.waterMaterial.uniforms.uDeepColor.value.set('#041527');
      this.terrain.waterMaterial.uniforms.uSunColor.value.set('#7dd3fc');
      this.terrain.waterMaterial.uniforms.uSunDir.value.set(-0.3, 0.7, -0.4).normalize();
      this.terrain.cityWindowMat.emissiveIntensity = 0.28;
    }

    this.landmarks.nightLights.forEach((l) => {
      l.intensity = isNight ? 18 : isSunset ? 7 : 0;
    });
    this.landmarks.emissiveMaterials.forEach((m) => {
      m.emissiveIntensity = isNight ? 1.15 : isSunset ? 0.45 : 0.08;
    });
    this.renderer.shadowMap.needsUpdate = true;
  }

  public setViewMode(mode: ViewMode) {
    this.viewMode = mode;
    this.heatColumns.forEach((hc) => {
      hc.group.visible = mode === 'heatmap';
    });
  }

  public setAutoRotate(enabled: boolean) {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled && !this.followShuttle;
  }

  public focusLandmark(id: LandmarkId) {
    if (id === 'shuttle') {
      this.followShuttle = true;
      this.animActive = false;
      this.controls.autoRotate = false;
      return;
    }

    this.followShuttle = false;
    this.controls.autoRotate = this.autoRotate;

    if (id === 'overview') {
      this.flyTo(OVERVIEW_CAMERA.pos, OVERVIEW_CAMERA.target);
      return;
    }
    const lm = LANDMARKS.find((item) => item.id === id);
    if (lm) {
      this.flyTo(lm.cameraPos, lm.cameraTarget);
    }
  }

  private flyTo(pos: [number, number, number], target: [number, number, number]) {
    this.fromPos.copy(this.camera.position);
    this.toPos.set(...pos);
    this.fromTarget.copy(this.controls.target);
    this.toTarget.set(...target);
    this.animStart = this.elapsed;
    this.animActive = true;
  }

  private handleUserInteract = () => {
    this.animActive = false;
    this.interacting = true;
    if (this.followShuttle) {
      this.followShuttle = false;
    }
  };

  private handleUserInteractEnd = () => {
    this.interacting = false;
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.set(e.clientX, e.clientY);
  };

  private handlePointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.landmarks.pickTargets, true);
    if (hits.length > 0) {
      const lmId = hits[0].object.userData.landmarkId as Exclude<LandmarkId, 'overview' | 'shuttle'> | undefined;
      if (lmId) {
        this.callbacks.onSelectLandmark(lmId);
      }
    }
  };

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private updateProjectedMarkers() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const out: Record<string, ProjectedMarker> = {};
    const v = new THREE.Vector3();

    LANDMARKS.forEach((lm) => {
      v.set(lm.position[0], lm.position[1] + lm.labelOffsetY, lm.position[2]);
      v.project(this.camera);
      out[lm.id] = {
        id: lm.id,
        x: (v.x * 0.5 + 0.5) * w,
        y: (-v.y * 0.5 + 0.5) * h,
        visible: v.z < 1 && v.x > -1.05 && v.x < 1.05 && v.y > -1.05 && v.y < 1.05,
      };
    });

    REGION_MARKERS.forEach((rm) => {
      v.set(...rm.pos);
      v.project(this.camera);
      out[rm.id] = {
        id: rm.id,
        x: (v.x * 0.5 + 0.5) * w,
        y: (-v.y * 0.5 + 0.5) * h,
        visible: v.z < 1 && v.x > -1.05 && v.x < 1.05 && v.y > -1.05 && v.y < 1.05,
      };
    });

    this.callbacks.onMarkersUpdate(out);
  }

  private animate = (now = performance.now()) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    if (document.hidden) return;

    const minInterval = this.interacting || this.animActive ? 16 : 33;
    if (now - this.lastFrameTime < minInterval) return;
    this.lastFrameTime = now;

    const delta = Math.min(this.clock.getDelta(), 0.08);
    this.elapsed += delta;

    // 1. 北仑河水流动画
    this.terrain.waterMaterial.uniforms.uTime.value = this.elapsed;

    // 2. 观光摆渡车巡航
    this.shuttle.update(delta, this.timeOfDay === 'night');

    // 3. 热力光柱动态呼吸
    if (this.viewMode === 'heatmap') {
      this.heatColumns.forEach((hc, idx) => {
        const currentH = hc.pillar.scale.y;
        const nextH = THREE.MathUtils.lerp(currentH, hc.targetHeight, 0.08);
        hc.pillar.scale.y = nextH;
        hc.pillar.position.y = nextH / 2;

        const pulse = 1 + Math.sin(this.elapsed * 2.6 + idx) * 0.14;
        hc.ring.scale.set(pulse, pulse, 1);
      });
    } else {
      this.heatColumns.forEach((hc) => {
        hc.pillar.scale.y = 0.2;
      });
    }

    // 4. 相机缓动或摆渡车随行
    if (this.followShuttle) {
      const { position, forward } = this.shuttle.getLeadVehiclePose();
      const desiredCam = position.clone().addScaledVector(forward, -16).add(new THREE.Vector3(0, 10.5, 0));
      const desiredTarget = position.clone().addScaledVector(forward, 8).add(new THREE.Vector3(0, 1.8, 0));
      this.camera.position.lerp(desiredCam, 0.06);
      this.controls.target.lerp(desiredTarget, 0.08);
    } else if (this.animActive) {
      const t = Math.min(1, (this.elapsed - this.animStart) / this.animDuration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.fromPos, this.toPos, ease);
      this.controls.target.lerpVectors(this.fromTarget, this.toTarget, ease);
      if (t >= 1) this.animActive = false;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.updateProjectedMarkers();
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.controls.removeEventListener('start', this.handleUserInteract);
    this.controls.removeEventListener('end', this.handleUserInteractEnd);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
