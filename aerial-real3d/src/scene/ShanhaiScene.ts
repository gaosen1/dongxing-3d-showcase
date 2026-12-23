import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type PresetViewId = 'overview' | 'sculpture' | 'topdown' | 'loworbit';
export type EnvironmentMode = 'ocean' | 'studio';

export interface SceneCallbacks {
  onProgress: (percent: number) => void;
  onLoaded: (meta: { triangles: number; sizeLabel: string }) => void;
  onError: (msg: string) => void;
}

const PRESET_VIEWS: Record<PresetViewId, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [50, 38, 58], target: [4, 3, 0] },
  sculpture: { pos: [20, 16, 24], target: [3, 5.5, 0] },
  topdown: { pos: [4, 82, 14], target: [4, 0, 0] },
  loworbit: { pos: [-44, 18, 34], target: [2, 4, 0] },
};

export class ShanhaiScene {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private oceanMesh: THREE.Mesh;
  private oceanMaterial: THREE.ShaderMaterial;
  private modelGroup: THREE.Group | null = null;

  private rafId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private lastRenderTime = 0;
  private needsRender = true;
  private interacting = false;
  private disposed = false;

  // 相机平滑飞行状态
  private animActive = false;
  private animStart = 0;
  private animDuration = 1.05;
  private fromPos = new THREE.Vector3();
  private toPos = new THREE.Vector3();
  private fromTarget = new THREE.Vector3();
  private toTarget = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#cfe6f7');
    this.scene.fog = new THREE.FogExp2('#cfe6f7', 0.0022);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 1200);
    this.camera.position.set(...PRESET_VIEWS.overview.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...PRESET_VIEWS.overview.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    // 限制最低仰角，避免钻到航拍模型底部看到空洞
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.12;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 170;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.5;

    // 摄影测量实景模型自带烘焙航拍光照，使用均衡柔和环境光忠实还原 4K 航拍色彩
    const ambient = new THREE.AmbientLight('#ffffff', 1.35);
    const hemi = new THREE.HemisphereLight('#f0f9ff', '#b0bec5', 0.55);
    const sun = new THREE.DirectionalLight('#fff8eb', 0.65);
    sun.position.set(60, 100, 45);
    this.scene.add(ambient, hemi, sun);

    // 广袤动态海面（衔接山海相连半岛四周水面，海天一色）
    this.oceanMaterial = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uShallow: { value: new THREE.Color('#646f5c') },
        uDeep: { value: new THREE.Color('#3b595e') },
        uHorizon: { value: new THREE.Color('#cfe6f7') },
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        void main() {
          vec3 p = position;
          float wave = sin(p.x * 0.14 + uTime * 1.1) * 0.08 + cos(p.z * 0.16 - uTime * 0.9) * 0.07;
          p.y += wave;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uShallow;
        uniform vec3 uDeep;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float dist = length(vWorldPos.xz);
          float r1 = sin(vWorldPos.x * 0.35 + uTime * 1.2 + cos(vWorldPos.z * 0.25));
          float r2 = cos(vWorldPos.z * 0.42 - uTime * 0.95);
          float ripple = (r1 + r2) * 0.25 + 0.5;

          vec3 water = mix(uShallow, uDeep, smoothstep(35.0, 160.0, dist));
          water += vec3(0.06, 0.09, 0.09) * ripple;
          float fogFactor = smoothstep(130.0, 380.0, dist);
          vec3 col = mix(water, uHorizon, fogFactor);
          gl_FragColor = vec4(col, 0.96);
        }
      `,
    });

    const oceanGeo = new THREE.PlaneGeometry(820, 820, 96, 96);
    oceanGeo.rotateX(-Math.PI / 2);
    this.oceanMesh = new THREE.Mesh(oceanGeo, this.oceanMaterial);
    this.oceanMesh.position.y = -2.6;
    this.scene.add(this.oceanMesh);

    this.controls.addEventListener('start', this.handleUserInteractStart);
    this.controls.addEventListener('change', this.requestRender);
    this.controls.addEventListener('end', this.handleUserInteractEnd);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.requestRender);

    this.loadModel();
    this.animate();
  }

  private loadModel() {
    const loader = new GLTFLoader();
    loader.load(
      '/models/shanhai_plaza.glb',
      (gltf) => {
        if (this.disposed) return;
        const root = gltf.scene;

        // 统计三角面并优化摄影测量材质（消除金属反光，还原真实航拍质感）
        let triangles = 0;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            const geo = mesh.geometry;
            if (geo.index) {
              triangles += geo.index.count / 3;
            } else if (geo.attributes.position) {
              triangles += geo.attributes.position.count / 3;
            }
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

        // 计算原始包围盒，统一缩放到直径约 96 单位并居中
        const rawBox = new THREE.Box3().setFromObject(root);
        const rawSize = rawBox.getSize(new THREE.Vector3());
        const rawCenter = rawBox.getCenter(new THREE.Vector3());
        const maxHoriz = Math.max(rawSize.x, rawSize.z, 0.001);
        const scale = 96 / maxHoriz;

        const wrapper = new THREE.Group();
        root.position.set(-rawCenter.x, -rawBox.min.y, -rawCenter.z);
        wrapper.add(root);
        wrapper.scale.setScalar(scale);

        // 调整高度使底座略高于海面，自然贴合海面过渡
        const scaledBox = new THREE.Box3().setFromObject(wrapper);
        const heightSpan = scaledBox.max.y - scaledBox.min.y;
        wrapper.position.y = -heightSpan * 0.22;
        this.oceanMesh.position.y = -heightSpan * 0.06;

        this.modelGroup = wrapper;
        this.scene.add(wrapper);
        this.needsRender = true;

        this.callbacks.onLoaded({
          triangles: Math.round(triangles),
          sizeLabel: '2.2 MB · 4K 实景贴图',
        });
      },
      (xhr) => {
        if (xhr.total > 0) {
          this.callbacks.onProgress(Math.min(99, Math.round((xhr.loaded / xhr.total) * 100)));
        }
      },
      (err) => {
        console.error('Failed to load GLB:', err);
        this.callbacks.onError('实景三维模型加载失败，请刷新重试。');
      }
    );
  }

  public setEnvironmentMode(mode: EnvironmentMode) {
    if (mode === 'ocean') {
      this.oceanMesh.visible = true;
      this.scene.background = new THREE.Color('#cfe6f7');
      this.scene.fog = new THREE.FogExp2('#cfe6f7', 0.0022);
    } else {
      this.oceanMesh.visible = false;
      this.scene.background = new THREE.Color('#0f172a');
      this.scene.fog = new THREE.FogExp2('#0f172a', 0.0018);
    }
    this.needsRender = true;
  }

  public setAutoRotate(enabled: boolean) {
    this.controls.autoRotate = enabled;
    this.needsRender = true;
  }

  public focusView(id: PresetViewId) {
    const preset = PRESET_VIEWS[id];
    if (!preset) return;
    this.fromPos.copy(this.camera.position);
    this.toPos.set(...preset.pos);
    this.fromTarget.copy(this.controls.target);
    this.toTarget.set(...preset.target);
    this.animStart = this.elapsed;
    this.animActive = true;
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
    if (!isDynamic && !this.needsRender) {
      if (!hasOcean) return;
      if (now - this.lastRenderTime < 42) return;
    } else if (!isDynamic && hasOcean && now - this.lastRenderTime < 33) {
      return;
    }
    this.lastRenderTime = now;

    const delta = Math.min(this.clock.getDelta(), 0.06);
    this.elapsed += delta;
    if (hasOcean) {
      this.oceanMaterial.uniforms.uTime.value = this.elapsed;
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
    this.controls.dispose();
    this.renderer.dispose();
    if (this.modelGroup) {
      this.scene.remove(this.modelGroup);
    }
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
