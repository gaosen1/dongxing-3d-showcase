import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bus,
  Compass,
  Landmark,
  MapPin,
  Moon,
  RotateCw,
  Sun,
  Sunset,
  X,
} from 'lucide-react';
import {
  LANDMARKS,
  LandmarkId,
  PLATFORM_SUMMARY,
  TimeOfDay,
  ViewMode,
} from './data/scenicData';
import { DongxingScene, ProjectedMarker } from './scene/DongxingScene';

const NAV_ITEMS: { id: LandmarkId; label: string }[] = [
  { id: 'overview', label: '全景鸟瞰' },
  { id: 'bridge1', label: '国门一桥' },
  { id: 'chengongguan', label: '陈公馆' },
  { id: 'wenchangta', label: '文昌塔' },
  { id: 'bridge2', label: '国门二桥' },
  { id: 'shanhai', label: '山海相连(实景)' },
  { id: 'shuttle', label: '摆渡车随行' },
];

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<DongxingScene | null>(null);

  const [activeId, setActiveId] = useState<LandmarkId>('overview');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [viewMode, setViewMode] = useState<ViewMode>('tour');
  const [autoRotate, setAutoRotate] = useState(false);
  const [showCard, setShowCard] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [markers, setMarkers] = useState<Record<string, ProjectedMarker>>({});

  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new DongxingScene(containerRef.current, {
      onSelectLandmark: (id) => {
        setActiveId(id);
        setShowCard(true);
        engine.focusLandmark(id);
      },
      onMarkersUpdate: (projected) => {
        setMarkers(projected);
      },
    });
    sceneRef.current = engine;
    return () => {
      engine.dispose();
      sceneRef.current = null;
    };
  }, []);

  const handleSelectNav = (id: LandmarkId) => {
    setActiveId(id);
    if (id !== 'overview' && id !== 'shuttle') {
      setShowCard(true);
    }
    sceneRef.current?.focusLandmark(id);
  };

  const handleTimeChange = (mode: TimeOfDay) => {
    setTimeOfDay(mode);
    sceneRef.current?.setTimeOfDay(mode);
  };

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    sceneRef.current?.setViewMode(mode);
  };

  const handleToggleRotate = () => {
    const next = !autoRotate;
    setAutoRotate(next);
    sceneRef.current?.setAutoRotate(next);
  };

  const activeLandmark = LANDMARKS.find((lm) => lm.id === activeId) || null;
  const isDarkTheme = timeOfDay !== 'day';

  return (
    <div className={`app-root ${isDarkTheme ? 'theme-dark' : 'theme-light'}`}>
      {/* 3D WebGL 画布 */}
      <div ref={containerRef} className="canvas-container" />

      {/* 3D 空间投影锚点层 */}
      <div className="markers-layer">
        {/* 两岸与界河柔和地理标注 */}
        {markers['region-cn']?.visible && (
          <div
            className="region-tag region-cn"
            style={{ transform: `translate(-50%, -50%) translate(${markers['region-cn'].x}px, ${markers['region-cn'].y}px)` }}
          >
            中国 · 广西东兴市
          </div>
        )}
        {markers['region-vn']?.visible && (
          <div
            className="region-tag region-vn"
            style={{ transform: `translate(-50%, -50%) translate(${markers['region-vn'].x}px, ${markers['region-vn'].y}px)` }}
          >
            越南 · 芒街市（Móng Cái）
          </div>
        )}
        {markers['region-river']?.visible && (
          <div
            className="region-tag region-river"
            style={{
              transform: `translate(-50%, -50%) translate(${markers['region-river'].x}px, ${markers['region-river'].y}px)`,
            }}
          >
            北仑河 · 中越界河
          </div>
        )}

        {/* 四大核心景点锚点 */}
        {LANDMARKS.map((lm) => {
          const m = markers[lm.id];
          if (!m || !m.visible) return null;
          const isSelected = activeId === lm.id;
          return (
            <button
              key={lm.id}
              type="button"
              className={`landmark-pin ${isSelected ? 'active' : ''}`}
              style={{
                transform: `translate(-50%, -100%) translate(${m.x}px, ${m.y}px)`,
                borderColor: isSelected ? lm.color : undefined,
              }}
              onClick={() => handleSelectNav(lm.id)}
            >
              <span className="pin-dot" style={{ backgroundColor: lm.color }} />
              <span className="pin-name">{lm.name.split(' · ')[0]}</span>
              {viewMode === 'heatmap' && (
                <span className="pin-heat" style={{ color: lm.color }}>
                  {lm.metrics.settlementPrice.split(' ')[0]}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 顶部 HUD 导航栏 */}
      <header className="top-bar">
        <div className="brand-pill glass-panel">
          <div className="brand-icon">
            <Landmark size={18} />
          </div>
          <div>
            <div className="brand-title">东兴文旅 · 国门景区 3D 数字沙盘</div>
            <div className="brand-sub">北仑河中越界河流域 · 四大地标与观光摆渡车环线（概念原型）</div>
          </div>
        </div>

        <div className="toolbar-group">
          {/* 模式切换：导览 / 经营热力 */}
          <div className="segmented glass-panel">
            <button
              type="button"
              className={viewMode === 'tour' ? 'active' : ''}
              onClick={() => handleViewModeChange('tour')}
            >
              <Compass size={14} />
              <span>景区导览</span>
            </button>
            <button
              type="button"
              className={viewMode === 'heatmap' ? 'active' : ''}
              onClick={() => handleViewModeChange('heatmap')}
            >
              <BarChart3 size={14} />
              <span>经营热力</span>
            </button>
          </div>

          {/* 光影氛围切换 */}
          <div className="segmented glass-panel">
            <button
              type="button"
              className={timeOfDay === 'day' ? 'active' : ''}
              onClick={() => handleTimeChange('day')}
              title="晴朗日景"
            >
              <Sun size={14} />
              <span className="hide-sm">日景</span>
            </button>
            <button
              type="button"
              className={timeOfDay === 'sunset' ? 'active' : ''}
              onClick={() => handleTimeChange('sunset')}
              title="北仑河黄昏"
            >
              <Sunset size={14} />
              <span className="hide-sm">黄昏</span>
            </button>
            <button
              type="button"
              className={timeOfDay === 'night' ? 'active' : ''}
              onClick={() => handleTimeChange('night')}
              title="国门夜景亮化"
            >
              <Moon size={14} />
              <span className="hide-sm">夜景</span>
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

      {/* 右侧详情/经营数据浮层 */}
      {showCard && (
        <aside className="info-card glass-panel">
          <button
            type="button"
            className="card-close"
            onClick={() => setShowCard(false)}
            aria-label="收起面板"
          >
            <X size={15} />
          </button>

          {activeLandmark ? (
            <>
              <div className="card-header">
                <span className="badge" style={{ backgroundColor: activeLandmark.color }}>
                  {activeLandmark.badge}
                </span>
                <h2>{activeLandmark.name}</h2>
                <p className="card-subtitle">{activeLandmark.subtitle}</p>
              </div>

              <p className="card-desc">{activeLandmark.description}</p>

              <div className="spec-grid">
                {activeLandmark.specs.map((s) => (
                  <div key={s.label} className="spec-item">
                    <span className="spec-label">{s.label}</span>
                    <span className="spec-value">{s.value}</span>
                  </div>
                ))}
              </div>

              <div className="metrics-box">
                <div className="metrics-title">套票结算与经营口径（2026）</div>
                <div className="metrics-row">
                  <span>景点结算价</span>
                  <strong>{activeLandmark.metrics.settlementPrice}</strong>
                </div>
                {activeLandmark.metrics.singleTicket && (
                  <div className="metrics-row">
                    <span>单票门市价</span>
                    <strong>{activeLandmark.metrics.singleTicket}</strong>
                  </div>
                )}
                <div className="metrics-row">
                  <span>参考月客流</span>
                  <strong>{activeLandmark.metrics.monthlyVisitors}</strong>
                </div>
                <div className="heat-bar-wrap">
                  <div className="heat-bar-label">
                    <span>营收贡献热度</span>
                    <span>{activeLandmark.metrics.revenueLabel}</span>
                  </div>
                  <div className="heat-bar-track">
                    <div
                      className="heat-bar-fill"
                      style={{
                        width: `${activeLandmark.metrics.revenueShare}%`,
                        backgroundColor: activeLandmark.color,
                      }}
                    />
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="card-header">
                <span className="badge" style={{ backgroundColor: '#0284c7' }}>
                  {activeId === 'shuttle' ? '实时随行视角' : '国门景区全览'}
                </span>
                <h2>
                  {activeId === 'shuttle' ? '观光摆渡车串联环线' : '一步跨两国 · 边关文旅沙盘'}
                </h2>
                <p className="card-subtitle">
                  {activeId === 'shuttle'
                    ? '跟随观光摆渡车游览一桥、陈公馆、文昌塔与国门二桥'
                    : '北仑河中国东兴段 3.8km 核心景区空间布局'}
                </p>
              </div>

              <p className="card-desc">
                {activeId === 'shuttle'
                  ? '蓝色光带展示景区观光摆渡车串联路径，覆盖 78元（14元车费）、60元与 42元（10元车费）套票出行链路。拖动画面可随时切回自由视角。'
                  : '点击画面中的 3D 地标建筑或下方机位按钮，可平滑飞至国门一桥、陈公馆、文昌塔及 68 米“振翅双翼”国门二桥查看建筑细节与经营数据。'}
              </p>

              <div className="spec-grid">
                <div className="spec-item">
                  <span className="spec-label">1–11 月套票实收</span>
                  <span className="spec-value">{PLATFORM_SUMMARY.totalRevenue}</span>
                </div>
                <div className="spec-item">
                  <span className="spec-label">票品体系</span>
                  <span className="spec-value">{PLATFORM_SUMMARY.ticketTypes}</span>
                </div>
                <div className="spec-item">
                  <span className="spec-label">空间覆盖</span>
                  <span className="spec-value">{PLATFORM_SUMMARY.shuttleRoutes}</span>
                </div>
              </div>

              <div className="card-footnote">{PLATFORM_SUMMARY.note}</div>
            </>
          )}
        </aside>
      )}

      {!showCard && (
        <button
          type="button"
          className="reopen-card glass-panel"
          onClick={() => setShowCard(true)}
        >
          <MapPin size={14} />
          <span>景点档案</span>
        </button>
      )}

      {/* 底部快捷机位导航条 */}
      <nav className="bottom-dock glass-panel" aria-label="景点机位切换">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`dock-btn ${activeId === item.id ? 'active' : ''}`}
            onClick={() => handleSelectNav(item.id)}
          >
            {item.id === 'shuttle' && <Bus size={14} />}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* 左下角操作提示 */}
      <div className="hint-pill glass-panel">
        左键旋转 · 滚轮缩放 · 右键平移 · 点击 3D 地标聚焦
      </div>
    </div>
  );
}
