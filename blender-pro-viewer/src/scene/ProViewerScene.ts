import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

export type ModelKey = 'guomen2' | 'shanhai';
export type LightingMode = 'day' | 'golden' | 'night';

export interface CameraPreset {
  id: string;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
}

export interface ModelConfig {
  key: ModelKey;
  title: string;
  subtitle: string;
  badge: string;
  url: string;
  sizeLabel: string;
  description: string;
  specs: { label: string; value: string }[];
  hasOcean: boolean;
  presets: CameraPreset[];
}

export const MODELS: Record<ModelKey, ModelConfig> = {
  guomen2: {
    key: 'guomen2',
    title: '国门二桥 · 68米双翼新国门',
    subtitle: 'Blender 5.3 精细建模 · PBR 幕墙与 3D 立体金字',
    badge: 'Blender 精模 ①',
    url: '/models/guomen_bridge2_pro.glb?v=20261223pbr4',
    sizeLabel: '4.7 MB（AI-PBR + Draco）',
    description:
      '按 1:1 真实米制（总高 68m、跨度 60m）在 Blender 中精细构建：含倒梯形外骨骼白柱、双层玻璃幕墙铝框、五层凌空上翘“振翅双翼”屋冠、3D 挤出立体金色铭文、360° 观光层及 6 车道查验通道。',
    specs: [
      { label: '建模工艺', value: 'Blender 5.3 + 全倒角 + PBR' },
      { label: '建筑尺度', value: '总高 68m · 翼展 92m' },
      { label: '核心细节', value: '3D 立体金字 · 反光幕墙 · 查验岛' },
      { label: '文件体积', value: '1.8 MB（离线 Draco 秒开）' },
    ],
    hasOcean: false,
    presets: [
      { id: 'hero', label: '45° 英雄全景', pos: [88, 42, 108], target: [8, 28, 0] },
      { id: 'front', label: '正立面仰视', pos: [0, 22, 92], target: [0, 36, 0] },
      { id: 'plaque', label: '国徽铭文特写', pos: [14, 44, 52], target: [2, 46, 0] },
      { id: 'plaza', label: '6车道通关口', pos: [-38, 12, 68], target: [0, 14, 0] },
    ],
  },
  shanhai: {
    key: 'shanhai',
    title: '竹山 · 山海相连地标广场',
    subtitle: '对照航拍 1:1 Blender 精模 · 锐利雕塑与 52m 栈桥',
    badge: 'Blender 精模 ②',
    url: '/models/shanhai_plaza_pro.glb?v=20261223pbr4',
    sizeLabel: '2.7 MB（AI-PBR + Draco）',
    description:
      '严格对照真实无人机航拍 8 帧视角比例，在 Blender 中精细重建五边形滨海半岛、红蓝立体缠绕「山海相连」冲天主雕塑、中国地图轮廓浮雕、52 米入海亲水栈桥、新月弧形绿篱与游客服务中心。',
    specs: [
      { label: '建模工艺', value: '对照航拍 1:1 Blender 精建' },
      { label: '主雕塑高度', value: '23.4 米（红蓝烤漆金属）' },
      { label: '核心地标', value: '中国地图浮雕 · 52m 亲水栈桥' },
      { label: '文件体积', value: '716 KB（离线 Draco 秒开）' },
    ],
    hasOcean: true,
    presets: [
      { id: 'hero', label: '半岛鸟瞰', pos: [68, 44, 72], target: [6, 5, -4] },
      { id: 'sculpture', label: '山海雕塑特写', pos: [24, 15, 30], target: [2, 11, -2] },
      { id: 'pier', label: '亲水长栈桥', pos: [-56, 20, -48], target: [-10, 4, -22] },
      { id: 'top', label: '高空正射', pos: [4, 108, 18], target: [4, 0, -4] },
    ],
  },
};

export interface ViewerCallbacks {
  onLoadingChange: (loading: boolean, progress: number) => void;
  onError: (msg: string) => void;
}

export class ProViewerScene {
  private container: HTMLElement;
  private callbacks: ViewerCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmrem: THREE.PMREMGenerator;
  private sky: Sky;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private nightFillLight: THREE.PointLight;

  private oceanMesh: THREE.Mesh;
  private oceanMat: THREE.ShaderMaterial;
  private groundMesh: THREE.Mesh;

  private loader: GLTFLoader;
  private dracoLoader: DRACOLoader;
  private modelCache = new Map<ModelKey, THREE.Group>();
  private currentModelKey: ModelKey = 'guomen2';
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  private rafId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private lastRenderTime = 0;
  private needsRender = true;
  private interacting = false;
  private disposed = false;

  // 相机平滑飞行
  private animActive = false;
  private animStart = 0;
  private animDuration = 1.05;
  private fromPos = new THREE.Vector3();
  private toPos = new THREE.Vector3();
  private fromTarget = new THREE.Vector3();
  private toTarget = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: ViewerCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#c9ddf2', 0.0014);

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.3, 1800);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    this.controls.minDistance = 14;
    this.controls.maxDistance = 300;
    this.controls.autoRotateSpeed = 0.45;

    // 物理大气天空盒 + PMREM 环境反射贴图（玻璃与金属反光核心）
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.sky = new Sky();
    this.sky.scale.setScalar(1200);
    this.scene.add(this.sky);

    // 主灯光系统
    this.hemiLight = new THREE.HemisphereLight('#e0f2fe', '#475569', 0.65);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff5e4', 2.4);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    const d = 115;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.scene.add(this.sunLight);

    this.nightFillLight = new THREE.PointLight('#ffaa55', 0, 160);
    this.nightFillLight.position.set(0, 48, 45);
    this.scene.add(this.nightFillLight);

    // 广袤动态波光海面（山海相连模式）
    this.oceanMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uShallow: { value: new THREE.Color('#1d6f82') },
        uDeep: { value: new THREE.Color('#0c3b54') },
        uSunColor: { value: new THREE.Color('#fff4d6') },
        uSunDir: { value: new THREE.Vector3(0.5, 0.55, 0.5).normalize() },
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        void main() {
          vec3 p = position;
          p.y += sin(p.x * 0.16 + uTime * 1.2) * 0.10 + cos(p.z * 0.18 - uTime * 1.0) * 0.08;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uShallow;
        uniform vec3 uDeep;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        void main() {
          float dist = length(vWorldPos.xz);
          float r1 = sin(vWorldPos.x * 0.36 - uTime * 1.3 + cos(vWorldPos.z * 0.28));
          float r2 = cos(vWorldPos.z * 0.42 + vWorldPos.x * 0.2 - uTime * 1.05);
          float ripple = (r1 + r2) * 0.25 + 0.5;
          vec3 base = mix(uShallow, uDeep, smoothstep(45.0, 220.0, dist));
          vec3 n = normalize(vec3(r1 * 0.07, 1.0, r2 * 0.07));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 halfDir = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(n, halfDir), 0.0), 64.0) * 0.65;
          float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0) * 0.25;
          vec3 col = base + uSunColor * spec + vec3(0.2, 0.35, 0.45) * fresnel;
          gl_FragColor = vec4(col, 0.94);
        }
      `,
    });
    const oceanGeo = new THREE.PlaneGeometry(1100, 1100, 96, 96);
    oceanGeo.rotateX(-Math.PI / 2);
    this.oceanMesh = new THREE.Mesh(oceanGeo, this.oceanMat);
    this.oceanMesh.position.y = -1.35;
    this.scene.add(this.oceanMesh);

    // 远景过渡大地（国门二桥模式）
    const groundGeo = new THREE.CircleGeometry(650, 64);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#4c5b52',
      roughness: 0.94,
      metalness: 0.02,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.position.y = -1.25;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // 初始化本地离线 Draco 解码器 + GLTFLoader
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('/draco/');
    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(this.dracoLoader);

    this.applyLighting('day');
    this.controls.addEventListener('start', this.handleUserInteractStart);
    this.controls.addEventListener('change', this.requestRender);
    this.controls.addEventListener('end', this.handleUserInteractEnd);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.requestRender);

    this.loadModel('guomen2');
    this.animate();
  }

  public setLighting(mode: LightingMode) {
    this.applyLighting(mode);
  }

  private applyLighting(mode: LightingMode) {
    const uniforms = this.sky.material.uniforms;
    const sunVec = new THREE.Vector3();

    if (mode === 'day') {
      uniforms['turbidity'].value = 3.5;
      uniforms['rayleigh'].value = 1.4;
      uniforms['mieCoefficient'].value = 0.004;
      uniforms['mieDirectionalG'].value = 0.82;
      const phi = THREE.MathUtils.degToRad(90 - 38);
      const theta = THREE.MathUtils.degToRad(36);
      sunVec.setFromSphericalCoords(1, phi, theta);
      uniforms['sunPosition'].value.copy(sunVec);
      this.sky.visible = true;

      this.sunLight.position.copy(sunVec).multiplyScalar(140);
      this.sunLight.color.set('#fff6e5');
      this.sunLight.intensity = 1.85;
      this.hemiLight.color.set('#dbeafe');
      this.hemiLight.groundColor.set('#5c6660');
      this.hemiLight.intensity = 0.52;
      this.nightFillLight.intensity = 0;
      this.renderer.toneMappingExposure = 0.86;
      (this.scene.fog as THREE.FogExp2).color.set('#c9ddf2');

      this.oceanMat.uniforms.uShallow.value.set('#1f7688');
      this.oceanMat.uniforms.uDeep.value.set('#0c3b54');
      this.oceanMat.uniforms.uSunColor.value.set('#fff4d6');
      this.oceanMat.uniforms.uSunDir.value.copy(sunVec);
    } else if (mode === 'golden') {
      uniforms['turbidity'].value = 8.5;
      uniforms['rayleigh'].value = 2.6;
      uniforms['mieCoefficient'].value = 0.008;
      uniforms['mieDirectionalG'].value = 0.88;
      const phi = THREE.MathUtils.degToRad(90 - 11);
      const theta = THREE.MathUtils.degToRad(-55);
      sunVec.setFromSphericalCoords(1, phi, theta);
      uniforms['sunPosition'].value.copy(sunVec);
      this.sky.visible = true;

      this.sunLight.position.copy(sunVec).multiplyScalar(150);
      this.sunLight.color.set('#ff9d54');
      this.sunLight.intensity = 2.6;
      this.hemiLight.color.set('#fdba74');
      this.hemiLight.groundColor.set('#332c3d');
      this.hemiLight.intensity = 0.55;
      this.nightFillLight.intensity = 25;
      this.renderer.toneMappingExposure = 0.96;
      (this.scene.fog as THREE.FogExp2).color.set('#9c7065');

      this.oceanMat.uniforms.uShallow.value.set('#7a5154');
      this.oceanMat.uniforms.uDeep.value.set('#1e293b');
      this.oceanMat.uniforms.uSunColor.value.set('#ffae63');
      this.oceanMat.uniforms.uSunDir.value.copy(sunVec);
    } else {
      this.sky.visible = false;
      this.scene.background = new THREE.Color('#091122');
      (this.scene.fog as THREE.FogExp2).color.set('#091122');

      this.sunLight.position.set(-70, 95, 65);
      this.sunLight.color.set('#60a5fa');
      this.sunLight.intensity = 0.65;
      this.hemiLight.color.set('#38bdf8');
      this.hemiLight.groundColor.set('#0f172a');
      this.hemiLight.intensity = 0.35;
      this.nightFillLight.intensity = 85;
      this.renderer.toneMappingExposure = 1.1;

      this.oceanMat.uniforms.uShallow.value.set('#0c3b5c');
      this.oceanMat.uniforms.uDeep.value.set('#04101e');
      this.oceanMat.uniforms.uSunColor.value.set('#7dd3fc');
      this.oceanMat.uniforms.uSunDir.value.set(-0.4, 0.6, 0.4).normalize();
    }

    // 用 Sky 实时烘一张环境反射贴图给玻璃与金属材质
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
    }
    if (mode !== 'night') {
      const envScene = new THREE.Scene();
      const skyClone = new Sky();
      skyClone.scale.setScalar(100);
      Object.keys(uniforms).forEach((k) => {
        if (skyClone.material.uniforms[k]) {
          skyClone.material.uniforms[k].value = uniforms[k].value;
        }
      });
      envScene.add(skyClone);
      this.envRenderTarget = this.pmrem.fromScene(envScene, 0.04);
      this.scene.environment = this.envRenderTarget.texture;
    } else {
      this.scene.environment = null;
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.needsRender = true;
  }

  public loadModel(key: ModelKey) {
    this.currentModelKey = key;
    const cfg = MODELS[key];
    this.oceanMesh.visible = cfg.hasOcean;
    this.groundMesh.visible = !cfg.hasOcean;

    // 隐藏其他缓存模型
    this.modelCache.forEach((grp, k) => {
      grp.visible = k === key;
    });

    const cached = this.modelCache.get(key);
    if (cached) {
      this.callbacks.onLoadingChange(false, 100);
      this.focusPreset(cfg.presets[0], true);
      return;
    }

    this.callbacks.onLoadingChange(true, 10);
    this.loader.load(
      cfg.url,
      (gltf) => {
        if (this.disposed) return;
        const root = gltf.scene;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => {
              if (m instanceof THREE.MeshStandardMaterial) {
                m.envMapIntensity = 1.15;
                if (m.name.includes('Palm') || m.name.includes('Foliage') || m.alphaTest > 0 || m.transparent) {
                  m.side = THREE.DoubleSide;
                  m.alphaTest = 0.15;
                  m.transparent = false;
                  m.depthWrite = true;
                  m.depthTest = true;
                  m.needsUpdate = true;
                }
                if (m.map) {
                  m.map.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
                }
              }
            });
          }
        });

        this.modelCache.set(key, root);
        root.visible = this.currentModelKey === key;
        this.scene.add(root);

        if (this.currentModelKey === key) {
          this.renderer.shadowMap.needsUpdate = true;
          this.needsRender = true;
          this.callbacks.onLoadingChange(false, 100);
          this.focusPreset(cfg.presets[0], true);
        }
      },
      (xhr) => {
        if (xhr.total > 0 && this.currentModelKey === key) {
          this.callbacks.onLoadingChange(true, Math.min(98, Math.round((xhr.loaded / xhr.total) * 100)));
        }
      },
      (err) => {
        console.error('Model load error:', err);
        this.callbacks.onError('精模加载失败，请刷新重试。');
      }
    );
  }

  public focusPreset(preset: CameraPreset, instant = false) {
    this.needsRender = true;
    if (instant) {
      this.animActive = false;
      this.camera.position.set(...preset.pos);
      this.controls.target.set(...preset.target);
      this.controls.update();
      return;
    }
    this.fromPos.copy(this.camera.position);
    this.toPos.set(...preset.pos);
    this.fromTarget.copy(this.controls.target);
    this.toTarget.set(...preset.target);
    this.animStart = this.elapsed;
    this.animActive = true;
  }

  public setAutoRotate(enabled: boolean) {
    this.controls.autoRotate = enabled;
    this.needsRender = true;
  }

  private requestRender = () => {
    this.needsRender = true;
  };

  private handleUserInteractStart = () => {
    this.animActive = false;
    this.interacting = true;
    this.needsRender = true;
  };

  private handleUserInteractEnd = () => {
    this.interacting = false;
    this.needsRender = true;
  };

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.needsRender = true;
  };

  private animate = (now = performance.now()) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    if (document.hidden) return;

    const hasOcean = this.oceanMesh.visible;
    const isDynamic = this.animActive || this.controls.autoRotate || this.interacting;

    // 静止时：无海面则完全按需渲染（GPU ~0%），有海面则限 24fps 省电
    if (!isDynamic && !this.needsRender) {
      if (!hasOcean) return;
      if (now - this.lastRenderTime < 42) return;
    } else if (!isDynamic && hasOcean && now - this.lastRenderTime < 33) {
      return;
    }
    this.lastRenderTime = now;

    const delta = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += delta;
    if (hasOcean) {
      this.oceanMat.uniforms.uTime.value = this.elapsed;
    }

    if (this.animActive) {
      const t = Math.min(1, (this.elapsed - this.animStart) / this.animDuration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.fromPos, this.toPos, ease);
      this.controls.target.lerpVectors(this.fromTarget, this.toTarget, ease);
      if (t >= 1) this.animActive = false;
    }

    const dampingChanged = this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.needsRender = Boolean(dampingChanged) || this.animActive || this.controls.autoRotate;
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.controls.removeEventListener('start', this.handleUserInteractStart);
    this.controls.removeEventListener('change', this.requestRender);
    this.controls.removeEventListener('end', this.handleUserInteractEnd);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.requestRender);
    if (this.envRenderTarget) this.envRenderTarget.dispose();
    this.pmrem.dispose();
    this.dracoLoader.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
