import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ExternalLink,
  Eye,
  Layers,
  MapPin,
  RotateCw,
  Waves,
  X,
} from 'lucide-react';
import { EnvironmentMode, PresetViewId, ShanhaiScene } from './scene/ShanhaiScene';

const PRESET_BUTTONS: { id: PresetViewId; label: string }[] = [
  { id: 'overview', label: '高空全景' },
  { id: 'sculpture', label: '山海雕塑特写' },
  { id: 'loworbit', label: '半岛低空视角' },
  { id: 'topdown', label: '航拍正射' },
];

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ShanhaiScene | null>(null);

  const [activeView, setActiveView] = useState<PresetViewId>('overview');
  const [envMode, setEnvMode] = useState<EnvironmentMode>('ocean');
  const [autoRotate, setAutoRotate] = useState(false);
  const [showCard, setShowCard] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [loadProgress, setLoadProgress] = useState(0);
  const [isLoaded, setIsLoaded] = useState(false);
  const [modelMeta, setModelMeta] = useState<{ triangles: number; sizeLabel: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new ShanhaiScene(containerRef.current, {
      onProgress: (p) => setLoadProgress(p),
      onLoaded: (meta) => {
        setModelMeta(meta);
        setLoadProgress(100);
        setIsLoaded(true);
      },
      onError: (msg) => setErrorMsg(msg),
    });
    sceneRef.current = engine;
    return () => {
      engine.dispose();
      sceneRef.current = null;
    };
  }, []);

  const handleSelectView = (id: PresetViewId) => {
    setActiveView(id);
    sceneRef.current?.focusView(id);
  };

  const handleEnvChange = (mode: EnvironmentMode) => {
    setEnvMode(mode);
    sceneRef.current?.setEnvironmentMode(mode);
  };

  const handleToggleRotate = () => {
    const next = !autoRotate;
    setAutoRotate(next);
    sceneRef.current?.setAutoRotate(next);
  };

  return (
    <div className={`app-root ${envMode === 'studio' ? 'theme-dark' : 'theme-light'}`}>
      <div ref={containerRef} className="canvas-container" />

      {/* 加载遮罩 */}
      {!isLoaded && !errorMsg && (
        <div className="loading-overlay">
          <div className="loading-card">
            <div className="loading-title">正在加载 4K 实景三维模型…</div>
            <div className="loading-bar-track">
              <div className="loading-bar-fill" style={{ width: `${Math.max(10, loadProgress)}%` }} />
            </div>
            <div className="loading-sub">东兴竹山 · 山海相连地标广场（{loadProgress}%）</div>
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
            <Camera size={17} />
          </div>
          <div>
            <div className="brand-title">
              东兴文旅 · 山海相连地标广场
              <span className="real-badge">航拍实景三维</span>
            </div>
            <div className="brand-sub">中国大陆海岸线零公里起点 · 无人机航拍多视角实景重建</div>
          </div>
        </div>

        <div className="toolbar-group">
          <div className="segmented glass-panel">
            <button
              type="button"
              className={envMode === 'ocean' ? 'active' : ''}
              onClick={() => handleEnvChange('ocean')}
            >
              <Waves size={14} />
              <span>海天实景</span>
            </button>
            <button
              type="button"
              className={envMode === 'studio' ? 'active' : ''}
              onClick={() => handleEnvChange('studio')}
            >
              <Layers size={14} />
              <span>暗色展厅</span>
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

          <a
            className="link-btn glass-panel"
            href="https://dx3d.gaosen.xyz"
            target="_blank"
            rel="noreferrer"
            title="切换查看国门景区 3D 沙盘"
          >
            <span>国门沙盘</span>
            <ExternalLink size={13} />
          </a>
        </div>
      </header>

      {/* 右侧实景档案卡片 */}
      {showCard && (
        <aside className="info-card glass-panel">
          <button
            type="button"
            className="card-close"
            onClick={() => setShowCard(false)}
            aria-label="收起介绍"
          >
            <X size={15} />
          </button>

          <span className="badge">无人机航拍实景重建</span>
          <h2>竹山 · 山海相连地标广场</h2>
          <p className="card-subtitle">中国陆地边界与大陆海岸线交汇处（广西东兴）</p>

          <p className="card-desc">
            基于无人机 360° 环绕航拍视频抽帧重建的真实三维场景，完整还原广场中央红蓝交织的「山海相连」地标雕塑、地面中国地图浮雕、亲水栈桥及周边滨海景观。
          </p>

          <div className="spec-grid">
            <div className="spec-item">
              <span className="spec-label">建模方式</span>
              <span className="spec-value">无人机航拍实景重建</span>
            </div>
            <div className="spec-item">
              <span className="spec-label">模型规格</span>
              <span className="spec-value">{modelMeta ? modelMeta.sizeLabel : '2.2 MB · 4K 贴图'}</span>
            </div>
            {modelMeta && (
              <div className="spec-item">
                <span className="spec-label">网格精度</span>
                <span className="spec-value">{modelMeta.triangles.toLocaleString()} 三角面</span>
              </div>
            )}
            <div className="spec-item">
              <span className="spec-label">素材来源</span>
              <span className="spec-value">720p 航拍视频（64 帧）</span>
            </div>
          </div>

          <div className="card-tip">
            <Eye size={13} />
            <span>若后续提供无人机 4K 原始航拍片 + 低空环绕镜头，地面砖缝与建筑立面清晰度可再提升 2~3 倍。</span>
          </div>
        </aside>
      )}

      {!showCard && (
        <button
          type="button"
          className="reopen-card glass-panel"
          onClick={() => setShowCard(true)}
        >
          <MapPin size={14} />
          <span>实景说明</span>
        </button>
      )}

      {/* 底部视角快捷栏 */}
      <nav className="bottom-dock glass-panel" aria-label="视角切换">
        {PRESET_BUTTONS.map((btn) => (
          <button
            key={btn.id}
            type="button"
            className={`dock-btn ${activeView === btn.id ? 'active' : ''}`}
            onClick={() => handleSelectView(btn.id)}
          >
            {btn.label}
          </button>
        ))}
      </nav>

      <div className="hint-pill glass-panel">
        左键拖拽 360° 旋转 · 滚轮缩放 · 右键平移
      </div>
    </div>
  );
}
