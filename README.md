# 东兴文旅 · 景区 3D 建模与网页可视化演示集

本仓库整理了面向广西东兴文旅景区的 **3 条 3D 建模与 Web 可视化技术路线**（均已完成 GPU 降载优化，支持电脑与手机浏览器流畅体验）：

| 子目录 | 线上演示 | 技术路线 | 核心内容 |
| --- | --- | --- | --- |
| [`blender-pro-viewer/`](./blender-pro-viewer) | https://dxpro.gaosen.xyz | **Blender 5.3 Python (`bpy`) 精细建模 + Draco + Three.js PBR/PMREM** | ① 68m 国门二桥“振翅双翼”新国门楼（3D 立体金字、玻璃幕墙、查验通道）<br>② 竹山“山海相连”地标广场 1:1 精模 |
| [`scenic-sandtable/`](./scenic-sandtable) | https://dx3d.gaosen.xyz | **Three.js 全域沙盘 + Blender 裁边融合实景 `.glb`** | 北仑河中越两岸 3.8km 格局、国门一桥/陈公馆/文昌塔/国门二桥/山海相连实景融合、观光摆渡车环线与 2026 经营热力 |
| [`aerial-real3d/`](./aerial-real3d) | https://shxl.gaosen.xyz | **无人机航拍抽帧 → 实景三维重建（`.glb`）→ Three.js 展厅** | 基于 720p 环绕航拍重建的「山海相连地标广场」实景三维样板（换 4K 原片 + 3DGS 可进一步跃升照片级） |

## 本地运行

任选一个子目录执行：

```bash
cd blender-pro-viewer   # 或 scenic-sandtable / aerial-real3d
pnpm install
pnpm dev
```

## Blender 建模脚本复现

安装 Blender 5.x 后，可直接无头重跑建模并导出 Draco 压缩 `.glb`（已按材质自动合并网格，单模型仅 ~14 个 Draw Call）：

```bash
blender --background --python blender-pro-viewer/scripts/build_guomen2.py
blender --background --python blender-pro-viewer/scripts/build_shanhai_pro.py
```

## 已内置的 WebGL GPU 降载优化

- **静态阴影缓存**：`shadowMap.autoUpdate = false`，仅在切换模型或光影模式时重算一次，消除每帧阴影开销；
- **按材质合并网格**：Blender 导出前将 200+ 零碎组件合批为 ~14 个 Mesh；
- **按需渲染 & 后台暂停**：静态场景静止时 0 帧渲染（GPU ~0%），动态水面限帧 24–30fps，切换标签页自动休眠；
- **Retina 像素比限制**：`devicePixelRatio` 上限设为 `1.25`，兼顾清晰度与笔记本/手机功耗；
- **移除高开销毛玻璃合成**：避免 `backdrop-filter: blur` 叠加在 WebGL 画布上引发 macOS 合成器全屏重绘。
