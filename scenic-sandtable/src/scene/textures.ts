import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

/** 陈公馆青砖墙面纹理 */
export function createBlueBrickTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#5c6670';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 16;
  const cols = 8;
  const bh = 256 / rows;
  const bw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = 74 + ((r * 17 + c * 31) % 24);
      ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 14})`;
      ctx.fillRect(c * bw + offset + 1.5, r * bh + 1.5, bw - 3, bh - 3);
    }
  }
  return finalizeTexture(canvas, 3, 2);
}

/** 中越友谊大桥（一桥）桥面 + 红白国境分界线纹理 */
export function createBridge1DeckTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  // 沥青路面
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 256, 512);

  // 两侧人行道
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 32, 512);
  ctx.fillRect(224, 0, 32, 512);

  // 车道虚线
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.setLineDash([18, 18]);
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 512);
  ctx.stroke();
  ctx.setLineDash([]);

  // 桥面正中央标志性红白中越国境分界线
  const midY = 256;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(26, midY - 14, 204, 28);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(26, midY - 5, 204, 10);

  return finalizeTexture(canvas, 1, 1);
}

/** 国门二桥双翼楼正面中国红幕墙与国门铭牌纹理 */
export function createBridge2FacadeTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#b91c1c');
  grad.addColorStop(0.55, '#991b1b');
  grad.addColorStop(1, '#7f1d1d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // 竖向玻璃幕墙格栅
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  for (let x = 16; x < 512; x += 24) {
    ctx.fillRect(x, 24, 10, 208);
  }

  // 顶部与底部金色装饰线
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 12, 512, 8);
  ctx.fillRect(0, 236, 512, 6);

  // 中下方文字「中华人民共和国 · 东兴口岸」（上方留出金色国徽空间，不遮挡）
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 30px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('中华人民共和国 · 东兴口岸', 256, 178);

  return finalizeTexture(canvas, 1, 1);
}

/** 公路桥面双向车道纹理 */
export function createHighwayDeckTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 512);

  // 双黄线
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(122, 0, 4, 512);
  ctx.fillRect(130, 0, 4, 512);

  // 两侧白虚线
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.setLineDash([20, 20]);
  [66, 190].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  });

  // 边缘实线
  ctx.setLineDash([]);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(16, 0, 4, 512);
  ctx.fillRect(236, 0, 4, 512);

  return finalizeTexture(canvas, 1, 3);
}

/** 展台深胡桃木/石材切面边框纹理 */
export function createPlinthTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#272c38');
  grad.addColorStop(0.5, '#1d222c');
  grad.addColorStop(1, '#12161f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < 256; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  return finalizeTexture(canvas, 6, 1);
}
