import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import * as GaussianSplats3D from '@mkkellogg/gaussian-splats-3d';
import { ExternalLink, MapPin, RotateCw, Sparkles, X } from 'lucide-react';

type PresetId = 'overview' | 'sculpture' | 'pier' | 'topdown';

const PRESETS: Record<PresetId, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { label: '航拍全景', pos: [8.4, 5.8, 9.2], target: [0.35, 0.7, 0] },
  sculpture: { label: '山海雕塑特写', pos: [3.2, 2.3, 3.8], target: [0.45, 1.05, 0] },
  pier: { label: '亲水栈桥视角', pos: [-8.0, 5.2, 7.2], target: [-0.6, 0.4, -0.4] },
  topdown: { label: '高空正射', pos: [0.5, 13.0, 2.2], target: [0.3, 0.2, 0] },
};

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const animRef = useRef<{
    active: boolean;
    start: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
  }>({
    active: false,
    start: 0,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
  });

  const [activePreset, setActivePreset] = useState<PresetId>('overview');
  const [autoRotate, setAutoRotate] = useState(false);
  const [showCard, setShowCard] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [progress, setProgress] = useState(8);
  const [loaded, setLoaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'default' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderer.setSize(w, h);
    renderer.setClearColor('#0b1322', 1);
    container.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.05, 300);
    camera.position.set(...PRESETS.overview.pos);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...PRESETS.overview.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.2;
    controls.maxDistance = 28;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.14;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.55;
    controlsRef.current = controls;

    const cancelAnim = () => {
      animRef.current.active = false;
    };
    controls.addEventListener('start', cancelAnim);

    const viewer = new GaussianSplats3D.Viewer({
      selfDrivenMode: false,
      renderer,
      camera,
      useBuiltInControls: false,
      sharedMemoryForWorkers: false,
      dynamicScene: false,
      antialiased: true,
      sphericalHarmonicsDegree: 0,
    });

    // COLMAP/gsplat 坐标系为 Z-up，绕 X 轴旋转 -90° 对齐 Three.js 标准 Y-up 并居中放大 10x
    viewer
      .addSplatScene('/splats/shanhai_3dgs.splat?v=20261223clean', {
        format: GaussianSplats3D.SceneFormat.Splat,
        splatAlphaRemovalThreshold: 5,
        showLoadingUI: false,
        position: [0.45, 0.1, -0.25],
        rotation: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2],
        scale: [10, 10, 10],
        progressiveLoad: false,
        onProgress: (pct: number) => {
          if (!disposed) setProgress(Math.min(98, Math.max(8, Math.round(pct))));
        },
      })
      .then(() => {
        if (!disposed) {
          setProgress(100);
          setLoaded(true);
        }
      })
      .catch((err: unknown) => {
        console.error('3DGS load error:', err);
        if (!disposed) setErrorMsg('3D 高斯泼溅模型加载失败，请刷新重试。');
      });

    const handleResize = () => {
      const nw = container.clientWidth || window.innerWidth;
      const nh = container.clientHeight || window.innerHeight;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', handleResize);

    let lastRender = 0;
    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;
      // 30fps 节流降低笔记本 GPU 负载，兼顾流畅拖拽
      if (now - lastRender < 28) return;
      lastRender = now;

      const anim = animRef.current;
      if (anim.active) {
        const t = Math.min(1, (now - anim.start) / 950);
        const ease = 1 - Math.pow(1 - t, 3);
        camera.position.lerpVectors(anim.fromPos, anim.toPos, ease);
        controls.target.lerpVectors(anim.fromTarget, anim.toTarget, ease);
        if (t >= 1) anim.active = false;
      }

      controls.update();
      viewer.update();
      viewer.render();
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      controls.removeEventListener('start', cancelAnim);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      try {
        viewer.dispose();
      } catch {
        // ignore dispose cleanup warning
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleSelectPreset = (id: PresetId) => {
    setActivePreset(id);
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const p = PRESETS[id];
    animRef.current = {
      active: true,
      start: performance.now(),
      fromPos: cam.position.clone(),
      toPos: new THREE.Vector3(...p.pos),
      fromTarget: ctrl.target.clone(),
      toTarget: new THREE.Vector3(...p.target),
    };
  };

  const handleToggleRotate = () => {
    const next = !autoRotate;
    setAutoRotate(next);
    if (controlsRef.current) {
      controlsRef.current.autoRotate = next;
    }
  };

  return (
    <div className="app-root">
      <div ref={containerRef} className="canvas-container" />

      {!loaded && !errorMsg && (
        <div className="loading-overlay">
          <div className="loading-card">
            <div className="loading-title">正在加载 3D 高斯泼溅实景（已去浮噪 · 12.7 万点）…</div>
            <div className="loading-track">
              <div className="loading-fill" style={{ width: `${progress}%` }} />
            </div>
            <div className="loading-sub">东兴竹山 · 山海相连地标广场（{progress}%）</div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="loading-overlay">
          <div className="loading-card">{errorMsg}</div>
        </div>
      )}

      <header className="top-bar">
        <div className="brand-pill panel">
          <div className="brand-icon">
            <Sparkles size={17} />
          </div>
          <div>
            <div className="brand-title">
              东兴文旅 · 山海相连地标广场
              <span className="gs-badge">3DGS 高斯泼溅</span>
            </div>
            <div className="brand-sub">Colab L4 训练 12,000 步 · PSNR 33.5 dB · 照片级实景三维</div>
          </div>
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            className={`icon-btn panel ${autoRotate ? 'active' : ''}`}
            onClick={handleToggleRotate}
            title="自动缓慢环绕"
          >
            <RotateCw size={15} />
          </button>
          <a className="link-btn panel" href="https://shxl.gaosen.xyz" target="_blank" rel="noreferrer">
            <span>对比 Mesh 版</span>
            <ExternalLink size={13} />
          </a>
          <a className="link-btn panel" href="https://dxpro.gaosen.xyz" target="_blank" rel="noreferrer">
            <span>对比 Blender 精模</span>
            <ExternalLink size={13} />
          </a>
        </div>
      </header>

      {showCard && (
        <aside className="info-card panel">
          <button type="button" className="card-close" onClick={() => setShowCard(false)} aria-label="收起">
            <X size={15} />
          </button>
          <span className="badge">3D Gaussian Splatting</span>
          <h2>竹山 · 山海相连地标广场</h2>
          <p className="card-subtitle">同一段 720p 航拍视频 · 3DGS vs 传统 Mesh 实测对比</p>
          <p className="card-desc">
            使用 Google Colab L4 GPU 跑 COLMAP + gsplat（12,000 步）重建的 3D 高斯泼溅实景。相比传统摄影测量网格，树木、反光海面、红蓝雕塑与栈桥栏杆保留了照片级的光影和锐度。
          </p>
          <div className="spec-grid">
            <div className="spec-item">
              <span className="spec-label">训练保真度</span>
              <span className="spec-value">PSNR 33.5 dB · SSIM 0.936</span>
            </div>
            <div className="spec-item">
              <span className="spec-label">高斯点数</span>
              <span className="spec-value">127,280 Splats（已去浮噪）</span>
            </div>
            <div className="spec-item">
              <span className="spec-label">网页体积</span>
              <span className="spec-value">4.07 MB（精裁 `.splat`）</span>
            </div>
            <div className="spec-item">
              <span className="spec-label">训练算力</span>
              <span className="spec-value">Colab NVIDIA L4 · 80 帧</span>
            </div>
          </div>
          <div className="card-note">
            当前仅使用压缩过的 720p 单圈航拍；若换无人机 4K 原片 + 补一圈低空环绕，可达到接近真机漫游的电影级清晰度。
          </div>
        </aside>
      )}

      {!showCard && (
        <button type="button" className="reopen-card panel" onClick={() => setShowCard(true)}>
          <MapPin size={14} />
          <span>3DGS 参数</span>
        </button>
      )}

      <nav className="bottom-dock panel" aria-label="视角切换">
        {(Object.keys(PRESETS) as PresetId[]).map((id) => (
          <button
            key={id}
            type="button"
            className={`dock-btn ${activePreset === id ? 'active' : ''}`}
            onClick={() => handleSelectPreset(id)}
          >
            {PRESETS[id].label}
          </button>
        ))}
      </nav>

      <div className="hint-pill panel">左键 360° 旋转 · 滚轮缩放 · 右键平移</div>
    </div>
  );
}
