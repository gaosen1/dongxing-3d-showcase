import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Landmark,
  MapPin,
  Moon,
  RotateCw,
  Sun,
  Sunset,
  X,
} from 'lucide-react';
import {
  LightingMode,
  MODELS,
  ModelKey,
  ProViewerScene,
} from './scene/ProViewerScene';

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<ProViewerScene | null>(null);

  const [modelKey, setModelKey] = useState<ModelKey>('guomen2');
  const [presetId, setPresetId] = useState<string>(MODELS.guomen2.presets[0].id);
  const [lighting, setLighting] = useState<LightingMode>('day');
  const [autoRotate, setAutoRotate] = useState(false);
  const [showCard, setShowCard] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(10);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const viewer = new ProViewerScene(containerRef.current, {
      onLoadingChange: (isLoading, pct) => {
        setLoading(isLoading);
        setProgress(pct);
      },
      onError: (msg) => setErrorMsg(msg),
    });
    viewerRef.current = viewer;
    return () => {
      viewer.dispose();
      viewerRef.current = null;
    };
  }, []);

  const activeModel = MODELS[modelKey];

  const handleModelSwitch = (nextKey: ModelKey) => {
    setModelKey(nextKey);
    setPresetId(MODELS[nextKey].presets[0].id);
    viewerRef.current?.loadModel(nextKey);
  };

  const handlePresetClick = (id: string) => {
    setPresetId(id);
    const p = activeModel.presets.find((item) => item.id === id);
    if (p) viewerRef.current?.focusPreset(p, false);
  };

  const handleLightingChange = (mode: LightingMode) => {
    setLighting(mode);
    viewerRef.current?.setLighting(mode);
  };

  const handleToggleRotate = () => {
    const next = !autoRotate;
    setAutoRotate(next);
    viewerRef.current?.setAutoRotate(next);
  };

  return (
    <div className={`app-root ${lighting !== 'day' ? 'theme-dark' : 'theme-light'}`}>
      <div ref={containerRef} className="canvas-container" />

      {loading && !errorMsg && (
        <div className="loading-overlay">
          <div className="loading-card">
            <div className="loading-title">正在加载 Blender 精细模型…</div>
            <div className="loading-track">
              <div className="loading-fill" style={{ width: `${Math.max(12, progress)}%` }} />
            </div>
            <div className="loading-sub">{activeModel.title}（{progress}%）</div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="loading-overlay">
          <div className="loading-card">{errorMsg}</div>
        </div>
      )}

      {/* 顶部栏 */}
      <header className="top-bar">
        <div className="brand-pill glass-panel">
          <div className="brand-icon">
            <Box size={18} />
          </div>
          <div>
            <div className="brand-title">东兴文旅 · Blender 精细建筑可视化</div>
            <div className="brand-sub">物理天空反射（PMREM） · 2K 实时软阴影 · Draco 高精压缩</div>
          </div>
        </div>

        <div className="toolbar-group">
          {/* 核心单体模型切换 */}
          <div className="segmented glass-panel">
            <button
              type="button"
              className={modelKey === 'guomen2' ? 'active' : ''}
              onClick={() => handleModelSwitch('guomen2')}
            >
              <Landmark size={14} />
              <span>① 国门二桥</span>
            </button>
            <button
              type="button"
              className={modelKey === 'shanhai' ? 'active' : ''}
              onClick={() => handleModelSwitch('shanhai')}
            >
              <MapPin size={14} />
              <span>② 山海相连</span>
            </button>
          </div>

          {/* 真实大气光影切换 */}
          <div className="segmented glass-panel">
            <button
              type="button"
              className={lighting === 'day' ? 'active' : ''}
              onClick={() => handleLightingChange('day')}
            >
              <Sun size={14} />
              <span className="hide-sm">晴朗日景</span>
            </button>
            <button
              type="button"
              className={lighting === 'golden' ? 'active' : ''}
              onClick={() => handleLightingChange('golden')}
            >
              <Sunset size={14} />
              <span className="hide-sm">黄金日落</span>
            </button>
            <button
              type="button"
              className={lighting === 'night' ? 'active' : ''}
              onClick={() => handleLightingChange('night')}
            >
              <Moon size={14} />
              <span className="hide-sm">夜景亮化</span>
            </button>
          </div>

          <button
            type="button"
            className={`icon-btn glass-panel ${autoRotate ? 'active' : ''}`}
            onClick={handleToggleRotate}
            title="自动环绕展示"
          >
            <RotateCw size={15} />
          </button>
        </div>
      </header>

      {/* 右侧建筑档案卡片 */}
      {showCard && (
        <aside className="info-card glass-panel">
          <button
            type="button"
            className="card-close"
            onClick={() => setShowCard(false)}
            aria-label="收起信息"
          >
            <X size={15} />
          </button>

          <span className="badge">{activeModel.badge}</span>
          <h2>{activeModel.title}</h2>
          <p className="card-subtitle">{activeModel.subtitle}</p>
          <p className="card-desc">{activeModel.description}</p>

          <div className="spec-grid">
            {activeModel.specs.map((s) => (
              <div key={s.label} className="spec-item">
                <span className="spec-label">{s.label}</span>
                <span className="spec-value">{s.value}</span>
              </div>
            ))}
          </div>
        </aside>
      )}

      {!showCard && (
        <button
          type="button"
          className="reopen-card glass-panel"
          onClick={() => setShowCard(true)}
        >
          <Box size={14} />
          <span>模型详情</span>
        </button>
      )}

      {/* 底部导演级视角机位 */}
      <nav className="bottom-dock glass-panel" aria-label="相机视角">
        {activeModel.presets.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`dock-btn ${presetId === p.id ? 'active' : ''}`}
            onClick={() => handlePresetClick(p.id)}
          >
            {p.label}
          </button>
        ))}
      </nav>

      <div className="hint-pill glass-panel">
        左键旋转 · 滚轮缩放 · 右键平移 · 顶部切换两个 Blender 精模
      </div>
    </div>
  );
}
