import * as THREE from 'three';
import { LAND_Y, RIVER_HALF_WIDTH, getRiverCenterZ, getTerrainHeight } from '../data/scenicData';
import {
  createBlueBrickTexture,
  createBridge1DeckTexture,
  createBridge2FacadeTexture,
  createHighwayDeckTexture,
} from './textures';

export interface LandmarksRig {
  group: THREE.Group;
  pickTargets: THREE.Object3D[];
  nightLights: THREE.PointLight[];
  emissiveMaterials: THREE.MeshStandardMaterial[];
}

function tagLandmark(obj: THREE.Object3D, id: string) {
  obj.traverse((child) => {
    child.userData.landmarkId = id;
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

/**
 * 构建东兴国门景区四大标志性建筑：
 * 1. 国门一桥（中越友谊大桥 + 红白国界线 + 五号界碑 + 中越风情骑楼街）
 * 2. 陈公馆（青砖法式主楼 + 副楼 + 空中天桥 + 三座炮楼 + 院墙）
 * 3. 文昌塔（7层八角飞檐仿古阁塔 + 郡望湖风雨桥）
 * 4. 国门二桥（68米振翅双翼红白新国门楼 + 618米跨北仑河现代大桥）
 */
export function buildLandmarks(): LandmarksRig {
  const group = new THREE.Group();
  group.name = 'LandmarksGroup';
  const pickTargets: THREE.Object3D[] = [];
  const nightLights: THREE.PointLight[] = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];

  const b1 = buildBridge1(nightLights, emissiveMaterials);
  tagLandmark(b1, 'bridge1');
  group.add(b1);
  pickTargets.push(b1);

  const chen = buildChenMansion(nightLights, emissiveMaterials);
  tagLandmark(chen, 'chengongguan');
  group.add(chen);
  pickTargets.push(chen);

  const tower = buildWenchangPagoda(nightLights, emissiveMaterials);
  tagLandmark(tower, 'wenchangta');
  group.add(tower);
  pickTargets.push(tower);

  const b2 = buildBridge2(nightLights, emissiveMaterials);
  tagLandmark(b2, 'bridge2');
  group.add(b2);
  pickTargets.push(b2);

  return { group, pickTargets, nightLights, emissiveMaterials };
}

/* ===========================
 * 1. 国门一桥 · 中越友谊大桥 & 老口岸
 * =========================== */
function buildBridge1(
  nightLights: THREE.PointLight[],
  emissiveMaterials: THREE.MeshStandardMaterial[]
): THREE.Group {
  const g = new THREE.Group();
  const bx = -56;
  const riverZ = getRiverCenterZ(bx);
  const spanLen = RIVER_HALF_WIDTH * 2 + 8;

  // 桥面（含红白国境分界线贴图）
  const deckMat = new THREE.MeshStandardMaterial({
    map: createBridge1DeckTexture(),
    roughness: 0.72,
  });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.7, spanLen), deckMat);
  deck.position.set(bx, LAND_Y + 1.5, riverZ);
  g.add(deck);

  // 两侧白色护栏 + 桥墩
  const railMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.5 });
  const pierMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.75 });
  [-2.65, 2.65].forEach((ox) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.9, spanLen), railMat);
    rail.position.set(bx + ox, LAND_Y + 2.25, riverZ);
    g.add(rail);
  });

  for (let dz = -10; dz <= 10; dz += 5) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(4.6, 4.2, 1.2), pierMat);
    pier.position.set(bx, LAND_Y - 0.7, riverZ + dz);
    g.add(pier);
  }

  // 桥中央中越界线红柱标志
  const borderFlagMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: new THREE.Color('#ef4444'),
    emissiveIntensity: 0.25,
  });
  emissiveMaterials.push(borderFlagMat);
  [-2.9, 2.9].forEach((ox) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 2.4, 8), borderFlagMat);
    post.position.set(bx + ox, LAND_Y + 3.0, riverZ);
    g.add(post);
  });

  // 中国侧老口岸联检国门楼（北岸）
  const gateZ = riverZ - RIVER_HALF_WIDTH - 4.2;
  const wallMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
  const redRoofMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.48 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.3, metalness: 0.7 });

  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 5.2, 4.4), wallMat);
  leftWing.position.set(bx - 5.2, LAND_Y + 2.6, gateZ);
  const rightWing = leftWing.clone();
  rightWing.position.x = bx + 5.2;
  const topSpan = new THREE.Mesh(new THREE.BoxGeometry(15.2, 2.4, 4.8), wallMat);
  topSpan.position.set(bx, LAND_Y + 5.6, gateZ);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.9, 5.6), redRoofMat);
  roof.position.set(bx, LAND_Y + 7.2, gateZ);
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.3, 18), goldMat);
  emblem.rotation.x = Math.PI / 2;
  emblem.position.set(bx, LAND_Y + 5.7, gateZ + 2.5);
  g.add(leftWing, rightWing, topSpan, roof, emblem);

  // 大清国五号界碑 / 1369 界标（一桥北岸西侧）
  const steleBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 2.2), pierMat);
  steleBase.position.set(bx - 10.5, LAND_Y + 0.3, gateZ + 1.5);
  const stele = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 2.8, 0.45),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.6 })
  );
  stele.position.set(bx - 10.5, LAND_Y + 2.0, gateZ + 1.5);
  const steleCap = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.7, 4), redRoofMat);
  steleCap.rotation.y = Math.PI / 4;
  steleCap.position.set(bx - 10.5, LAND_Y + 3.7, gateZ + 1.5);
  g.add(steleBase, stele, steleCap);

  // 中越风情骑楼老街（暖黄/砖红南洋风格）
  const arcadeColors = ['#fef3c7', '#fde68a', '#fed7aa', '#f5e6d3'];
  for (let i = 0; i < 4; i++) {
    const ax = bx + 11.5 + i * 3.8;
    const az = gateZ - 2.0;
    const h = 4.2 + (i % 2) * 1.1;
    const mat = new THREE.MeshStandardMaterial({ color: arcadeColors[i % arcadeColors.length], roughness: 0.7 });
    const house = new THREE.Mesh(new THREE.BoxGeometry(3.2, h, 4.2), mat);
    house.position.set(ax, LAND_Y + h / 2, az);
    const roofTile = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.3, 4), redRoofMat);
    roofTile.rotation.y = Math.PI / 4;
    roofTile.position.set(ax, LAND_Y + h + 0.65, az);
    g.add(house, roofTile);
  }

  const light = new THREE.PointLight('#ffaa55', 0, 28);
  light.position.set(bx, LAND_Y + 9, gateZ + 3);
  g.add(light);
  nightLights.push(light);

  return g;
}

/* ===========================
 * 2. 陈公馆 · 民国法式青砖大院
 * =========================== */
function buildChenMansion(
  nightLights: THREE.PointLight[],
  emissiveMaterials: THREE.MeshStandardMaterial[]
): THREE.Group {
  const g = new THREE.Group();
  const cx = -25;
  const cz = -34;
  const baseY = LAND_Y;

  const brickTex = createBlueBrickTexture();
  const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.82 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#e5e2d9', roughness: 0.6 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#8f3d2e', roughness: 0.72 });
  const winGlowMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    emissive: new THREE.Color('#ffbe55'),
    emissiveIntensity: 0.0,
    roughness: 0.25,
  });
  emissiveMaterials.push(winGlowMat);

  // 院落石板地坪与青砖围墙
  const yard = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.35, 17),
    new THREE.MeshStandardMaterial({ color: '#c4bfb2', roughness: 0.85 })
  );
  yard.position.set(cx, baseY + 0.16, cz);
  g.add(yard);

  const wallH = 1.6;
  const wallN = new THREE.Mesh(new THREE.BoxGeometry(20.2, wallH, 0.45), brickMat);
  wallN.position.set(cx, baseY + wallH / 2, cz - 8.5);
  const wallW = new THREE.Mesh(new THREE.BoxGeometry(0.45, wallH, 17.2), brickMat);
  wallW.position.set(cx - 10, baseY + wallH / 2, cz);
  const wallE = wallW.clone();
  wallE.position.x = cx + 10;
  // 南墙留出大门洞
  const wallSL = new THREE.Mesh(new THREE.BoxGeometry(7.8, wallH, 0.45), brickMat);
  wallSL.position.set(cx - 6.1, baseY + wallH / 2, cz + 8.5);
  const wallSR = wallSL.clone();
  wallSR.position.x = cx + 6.1;
  g.add(wallN, wallW, wallE, wallSL, wallSR);

  // 主楼（法式两层青砖别墅 + 拱券外廊 + 坡屋顶）
  const mainX = cx - 2.6;
  const mainZ = cz - 1.2;
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(8.8, 5.2, 6.2), brickMat);
  mainBody.position.set(mainX, baseY + 2.9, mainZ);
  g.add(mainBody);

  // 主楼白色腰线与法式柱廊
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(9.3, 0.35, 6.7), trimMat);
  cornice.position.set(mainX, baseY + 3.0, mainZ);
  const topTrim = cornice.clone();
  topTrim.position.y = baseY + 5.55;
  g.add(cornice, topTrim);

  for (let i = -3; i <= 3; i += 1.5) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 5.1, 8), trimMat);
    col.position.set(mainX + i, baseY + 2.85, mainZ + 3.25);
    g.add(col);

    // 窗户（夜景会亮起暖灯）
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.3, 0.15), winGlowMat);
    win.position.set(mainX + i, baseY + 4.1, mainZ + 3.12);
    g.add(win);
  }

  // 主楼四坡红瓦顶
  const mainRoof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 2.3, 4), roofMat);
  mainRoof.rotation.y = Math.PI / 4;
  mainRoof.scale.set(1.08, 1, 0.8);
  mainRoof.position.set(mainX, baseY + 6.8, mainZ);
  g.add(mainRoof);

  // 副楼（中越友谊馆）
  const subX = cx + 5.4;
  const subZ = cz - 0.6;
  const subBody = new THREE.Mesh(new THREE.BoxGeometry(4.6, 4.4, 5.6), brickMat);
  subBody.position.set(subX, baseY + 2.5, subZ);
  const subRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 1.8, 4), roofMat);
  subRoof.rotation.y = Math.PI / 4;
  subRoof.position.set(subX, baseY + 5.6, subZ);
  g.add(subBody, subRoof);

  // 主副楼之间的标志性「空中天桥」
  const skybridge = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.2, 1.8), trimMat);
  skybridge.position.set(cx + 2.1, baseY + 3.8, cz - 1.0);
  g.add(skybridge);

  // 三座特色炮楼（北炮楼、西炮楼、东侧门楼）
  const watchtowers: [number, number, number][] = [
    [cx - 8.2, cz - 6.8, 6.2], // 北炮楼
    [cx - 8.8, cz + 5.5, 5.6], // 西炮楼
    [cx + 8.6, cz + 6.4, 5.4], // 东侧门楼
  ];
  watchtowers.forEach(([tx, tz, th]) => {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.4, th, 2.4), brickMat);
    tower.position.set(tx, baseY + th / 2, tz);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, 2.8), trimMat);
    cap.position.set(tx, baseY + th + 0.25, tz);
    const pyramid = new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.3, 4), roofMat);
    pyramid.rotation.y = Math.PI / 4;
    pyramid.position.set(tx, baseY + th + 1.15, tz);
    g.add(tower, cap, pyramid);
  });

  // 庭院中央圆形花坛
  const garden = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.3, 0.45, 20),
    new THREE.MeshStandardMaterial({ color: '#4d7c4a', roughness: 0.85 })
  );
  garden.position.set(cx - 1.2, baseY + 0.5, cz + 4.4);
  g.add(garden);

  const light = new THREE.PointLight('#ffbe6b', 0, 26);
  light.position.set(cx, baseY + 9, cz + 2);
  g.add(light);
  nightLights.push(light);

  return g;
}

/* ===========================
 * 3. 文昌塔（7 层 49m 仿古阁塔）& 郡望湖风雨桥
 * =========================== */
function buildWenchangPagoda(
  nightLights: THREE.PointLight[],
  emissiveMaterials: THREE.MeshStandardMaterial[]
): THREE.Group {
  const g = new THREE.Group();
  const tx = 11;
  const tz = -26;
  const baseY = getTerrainHeight(tx, tz);

  const stoneMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.65 });
  const wallMat = new THREE.MeshStandardMaterial({ color: '#faf6ef', roughness: 0.6 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.5 });
  const eaveMat = new THREE.MeshStandardMaterial({
    color: '#1e4e5f',
    roughness: 0.35,
    metalness: 0.22,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    roughness: 0.25,
    metalness: 0.8,
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 0.15,
  });
  emissiveMaterials.push(goldMat);

  // 八角双层汉白玉台基
  const plinth1 = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.8, 1.1, 8), stoneMat);
  plinth1.position.set(tx, baseY + 0.55, tz);
  const plinth2 = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 0.9, 8), stoneMat);
  plinth2.position.set(tx, baseY + 1.5, tz);
  g.add(plinth1, plinth2);

  // 7 层逐层收分八角阁塔
  let curY = baseY + 1.95;
  const floors = 7;
  for (let i = 0; i < floors; i++) {
    const t = i / (floors - 1);
    const bodyRadius = 3.5 - t * 1.45;
    const floorH = 2.45 - t * 0.45;
    const eaveRadius = bodyRadius + 1.25 - t * 0.32;

    // 塔身
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(bodyRadius * 0.96, bodyRadius, floorH, 8),
      wallMat
    );
    body.position.set(tx, curY + floorH / 2, tz);
    g.add(body);

    // 朱红廊柱（8 根角柱）
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const px = tx + Math.cos(a) * (bodyRadius + 0.08);
      const pz = tz + Math.sin(a) * (bodyRadius + 0.08);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, floorH, 6), pillarMat);
      col.position.set(px, curY + floorH / 2, pz);
      g.add(col);
    }

    // 飞檐琉璃青瓦顶
    const eave = new THREE.Mesh(
      new THREE.ConeGeometry(eaveRadius, 0.95 - t * 0.15, 8),
      eaveMat
    );
    eave.position.set(tx, curY + floorH + 0.35, tz);
    g.add(eave);

    curY += floorH + 0.25;
  }

  // 顶部葫芦金色塔刹
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.8, 12), goldMat);
  spire.position.set(tx, curY + 1.6, tz);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), goldMat);
  orb.position.set(tx, curY + 0.55, tz);
  g.add(spire, orb);

  // 中越友谊公园「郡望湖风雨桥」
  const bridgeX = 27;
  const bridgeZ = -19;
  const bridgeDeck = new THREE.Mesh(
    new THREE.BoxGeometry(11.5, 0.45, 2.4),
    new THREE.MeshStandardMaterial({ color: '#a86438', roughness: 0.78 })
  );
  bridgeDeck.position.set(bridgeX, LAND_Y + 0.25, bridgeZ);
  g.add(bridgeDeck);

  // 风雨桥廊亭（3 座连廊小亭）
  [-3.2, 0, 3.2].forEach((ox, idx) => {
    const h = idx === 1 ? 2.4 : 1.85;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(idx === 1 ? 2.0 : 1.55, 1.0, 4), eaveMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(bridgeX + ox, LAND_Y + 0.5 + h, bridgeZ);
    g.add(roof);

    [-0.9, 0.9].forEach((oz) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, h, 6), pillarMat);
      p.position.set(bridgeX + ox, LAND_Y + 0.45 + h / 2, bridgeZ + oz);
      g.add(p);
    });
  });

  const light = new THREE.PointLight('#ffd27d', 0, 38);
  light.position.set(tx, curY - 4, tz + 4);
  g.add(light);
  nightLights.push(light);

  return g;
}

/* ===========================
 * 4. 国门二桥 · 68m “振翅双翼”新国门 & 北仑河二桥
 * =========================== */
function buildBridge2(
  nightLights: THREE.PointLight[],
  emissiveMaterials: THREE.MeshStandardMaterial[]
): THREE.Group {
  const g = new THREE.Group();
  const bx = 58;
  const riverZ = getRiverCenterZ(bx);
  const gateZ = -12; // 雄伟国门楼矗立在北岸宽阔口岸广场

  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.12 });
  const redFacadeMat = new THREE.MeshStandardMaterial({
    map: createBridge2FacadeTexture(),
    roughness: 0.4,
    metalness: 0.18,
  });
  const redAccentMat = new THREE.MeshStandardMaterial({
    color: '#b91c1c',
    roughness: 0.42,
    metalness: 0.15,
    emissive: new THREE.Color('#991b1b'),
    emissiveIntensity: 0.0,
  });
  emissiveMaterials.push(redAccentMat);
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: new THREE.Color('#d97706'),
    emissiveIntensity: 0.42,
    roughness: 0.28,
    metalness: 0.65,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0f2942',
    roughness: 0.12,
    metalness: 0.8,
  });

  // 1) 宽阔口岸广场基座
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(30, 0.45, 22),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.8 })
  );
  plaza.position.set(bx, LAND_Y + 0.18, gateZ);
  g.add(plaza);

  // 2) 左右巨型门墩立柱（中国红 + 白色阶梯骨架）
  const pillarPositions = [-10.5, 10.5];
  pillarPositions.forEach((ox) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(7.2, 13.5, 6.8), whiteMat);
    base.position.set(bx + ox, LAND_Y + 6.95, gateZ);
    const redInlay = new THREE.Mesh(new THREE.BoxGeometry(5.2, 11.2, 7.1), redAccentMat);
    redInlay.position.set(bx + ox, LAND_Y + 6.95, gateZ);
    g.add(base, redInlay);
  });

  // 3) 上部主体中国红横梁（带“中华人民共和国·东兴口岸”正面幕墙）
  const mainSpan = new THREE.Mesh(new THREE.BoxGeometry(27.5, 6.2, 6.6), redFacadeMat);
  mainSpan.position.set(bx, LAND_Y + 14.8, gateZ);
  g.add(mainSpan);

  // 高空观景玻璃连廊层
  const obsDeck = new THREE.Mesh(new THREE.BoxGeometry(29.5, 2.2, 7.2), glassMat);
  obsDeck.position.set(bx, LAND_Y + 18.8, gateZ);
  g.add(obsDeck);

  // 4) 标志性「振翅双翼」洁白逐层上翘屋冠（下窄上宽，两侧微翘展翅）
  const wingLevels = [
    { w: 33.5, h: 1.0, d: 8.2, y: 20.3 },
    { w: 38.0, h: 0.95, d: 9.0, y: 21.5 },
    { w: 42.5, h: 0.85, d: 9.8, y: 22.6 },
  ];
  wingLevels.forEach((lvl) => {
    const layer = new THREE.Mesh(new THREE.BoxGeometry(lvl.w, lvl.h, lvl.d), whiteMat);
    layer.position.set(bx, LAND_Y + lvl.y, gateZ);
    g.add(layer);
  });

  // 两侧向上微翘的“展翅翼尖”
  [-1, 1].forEach((dir) => {
    const wingTip = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.9, 9.4), whiteMat);
    wingTip.position.set(bx + dir * 23.6, LAND_Y + 23.4, gateZ);
    wingTip.rotation.z = dir * 0.22;
    g.add(wingTip);

    // 翼下中国红装饰条
    const redStrip = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.35, 8.6), redAccentMat);
    redStrip.position.set(bx + dir * 23.2, LAND_Y + 22.8, gateZ);
    redStrip.rotation.z = dir * 0.22;
    g.add(redStrip);
  });

  // 正中央偏上金色巨型国徽徽章（与下方口岸铭文错开）
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.45, 24), goldMat);
  emblem.rotation.x = Math.PI / 2;
  emblem.position.set(bx, LAND_Y + 16.3, gateZ + 3.45);
  g.add(emblem);

  // 5) 北仑河二桥（现代宽幅跨河公路大桥，618m 比例）
  const bridgeStartZ = gateZ + 8;
  const bridgeEndZ = riverZ + RIVER_HALF_WIDTH + 20;
  const bridgeLen = bridgeEndZ - bridgeStartZ;
  const bridgeMidZ = (bridgeStartZ + bridgeEndZ) / 2;

  const highwayMat = new THREE.MeshStandardMaterial({
    map: createHighwayDeckTexture(),
    roughness: 0.72,
  });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.95, bridgeLen), highwayMat);
  deck.position.set(bx, LAND_Y + 2.2, bridgeMidZ);
  g.add(deck);

  // 两侧引桥斜坡
  const northRamp = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.85, 11), highwayMat);
  northRamp.position.set(bx, LAND_Y + 1.15, bridgeStartZ - 4.8);
  northRamp.rotation.x = -0.19;
  const southRamp = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.85, 11), highwayMat);
  southRamp.position.set(bx, LAND_Y + 1.15, bridgeEndZ + 4.8);
  southRamp.rotation.x = 0.19;
  g.add(northRamp, southRamp);

  // 现代双排桥墩 + 白色流线护栏
  const pierMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65 });
  for (let z = bridgeStartZ + 5; z <= bridgeEndZ - 4; z += 8.5) {
    [-3.1, 3.1].forEach((ox) => {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.82, 5.2, 10), pierMat);
      pier.position.set(bx + ox, LAND_Y - 0.5, z);
      g.add(pier);
    });
  }

  [-4.65, 4.65].forEach((ox) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, bridgeLen), whiteMat);
    rail.position.set(bx + ox, LAND_Y + 2.95, bridgeMidZ);
    g.add(rail);
  });

  // 桥面路灯杆（夜景发光氛围）
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: new THREE.Color('#fde68a'),
    emissiveIntensity: 0.2,
  });
  emissiveMaterials.push(lampHeadMat);
  for (let z = bridgeStartZ + 4; z <= bridgeEndZ - 4; z += 11) {
    [-4.5, 4.5].forEach((ox) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 6), whiteMat);
      pole.position.set(bx + ox, LAND_Y + 4.4, z);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), lampHeadMat);
      head.position.set(bx + ox * 0.92, LAND_Y + 6.0, z);
      g.add(pole, head);
    });
  }

  // 国门楼夜景洗墙主灯
  const gateLight = new THREE.PointLight('#ff8844', 0, 52);
  gateLight.position.set(bx, LAND_Y + 18, gateZ + 12);
  g.add(gateLight);
  nightLights.push(gateLight);

  return g;
}
