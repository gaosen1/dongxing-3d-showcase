import * as THREE from 'three';
import {
  LAND_Y,
  RIVER_HALF_WIDTH,
  SANDTABLE_DEPTH,
  SANDTABLE_WIDTH,
  WATER_Y,
  getRiverCenterZ,
  getTerrainHeight,
} from '../data/scenicData';
import { createPlinthTexture } from './textures';

export interface TerrainRig {
  group: THREE.Group;
  waterMaterial: THREE.ShaderMaterial;
  cityWindowMat: THREE.MeshStandardMaterial;
}

/**
 * 构建北仑河两岸地形、展台底座、动态水流、郡望湖、路网、城市白模与亚热带植被
 */
export function buildTerrain(): TerrainRig {
  const group = new THREE.Group();
  group.name = 'TerrainGroup';

  // 1. 地形网格（带顶点色：中国东兴翠绿/暖白土地、河岸石坡、越南芒街浅暖灰微缩感）
  const segX = 160;
  const segZ = 104;
  const geo = new THREE.PlaneGeometry(SANDTABLE_WIDTH, SANDTABLE_DEPTH, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const riverZ = getRiverCenterZ(x);
    const dist = Math.abs(z - riverZ);

    if (y < WATER_Y + 0.12) {
      // 河床与浅滩
      color.set('#38697a');
    } else if (dist < RIVER_HALF_WIDTH + 4.2) {
      // 沿河护岸石堤
      color.set('#c8c4b8');
    } else if (z < riverZ) {
      // 中国东兴侧：中越友谊公园绿地 vs 市区浅暖灰石板
      const parkDist = Math.hypot((x - 16) * 0.85, (z + 23) * 1.1);
      const chenDist = Math.hypot(x + 25, z + 34);
      if (parkDist < 24 || chenDist < 12) {
        // 公园草坪
        const lush = Math.max(0, 1 - parkDist / 26);
        color.set('#5e8f58').lerp(new THREE.Color('#74a862'), lush);
      } else if (y > LAND_Y + 0.6) {
        // 远景丘陵浅翠绿
        color.set('#6a9763');
      } else {
        // 东兴市区地面
        color.set('#d5d7d4');
      }
    } else {
      // 越南芒街对岸：柔和暖米灰微缩质感，衬托“一河隔两国”
      color.set(y > LAND_Y + 0.4 ? '#9aa98e' : '#d8d2c6');
    }

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
  });
  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. 实体沙盘展台底座（带切面外框）
  const plinthMat = new THREE.MeshStandardMaterial({
    map: createPlinthTexture(),
    roughness: 0.65,
    metalness: 0.2,
  });
  const plinthHeight = 9;
  const plinthGeo = new THREE.BoxGeometry(SANDTABLE_WIDTH + 3.2, plinthHeight, SANDTABLE_DEPTH + 3.2);
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = -plinthHeight / 2 - 1.8;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 顶部金属细边饰条（高级建筑模型感）
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#c9a96e',
    roughness: 0.35,
    metalness: 0.72,
  });
  const trimThickness = 0.55;
  const trimY = -1.65;
  const trimNSGeo = new THREE.BoxGeometry(SANDTABLE_WIDTH + 3.6, trimThickness, 0.7);
  const trimEWGeo = new THREE.BoxGeometry(0.7, trimThickness, SANDTABLE_DEPTH + 3.6);
  const trimN = new THREE.Mesh(trimNSGeo, trimMat);
  trimN.position.set(0, trimY, -SANDTABLE_DEPTH / 2 - 1.6);
  const trimS = trimN.clone();
  trimS.position.z = SANDTABLE_DEPTH / 2 + 1.6;
  const trimW = new THREE.Mesh(trimEWGeo, trimMat);
  trimW.position.set(-SANDTABLE_WIDTH / 2 - 1.6, trimY, 0);
  const trimE = trimW.clone();
  trimE.position.x = SANDTABLE_WIDTH / 2 + 1.6;
  group.add(trimN, trimS, trimW, trimE);

  // 3. 北仑河动态流动水面（自定义 GLSL Shader）
  const waterMaterial = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color('#2fb6b8') },
      uDeepColor: { value: new THREE.Color('#0f5e7a') },
      uSunColor: { value: new THREE.Color('#fff5d6') },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 p = position;
        float wave = sin(p.x * 0.25 + uTime * 1.4) * 0.08 + cos(p.z * 0.35 - uTime * 1.1) * 0.06;
        p.y += wave;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        float flow1 = sin(vWorldPos.x * 0.45 - uTime * 1.6 + sin(vWorldPos.z * 0.35));
        float flow2 = cos(vWorldPos.x * 0.28 + vWorldPos.z * 0.42 - uTime * 1.1);
        float ripple = (flow1 * 0.5 + flow2 * 0.5) * 0.5 + 0.5;

        vec3 base = mix(uDeepColor, uShallowColor, 0.35 + ripple * 0.42);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 n = normalize(vec3(flow1 * 0.08, 1.0, flow2 * 0.08));
        vec3 halfDir = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(n, halfDir), 0.0), 48.0) * 0.55;
        float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0) * 0.28;

        // 细微波光条纹
        float foam = smoothstep(0.84, 0.98, ripple) * 0.16;
        vec3 col = base + uSunColor * (spec + foam) + vec3(0.18, 0.34, 0.42) * fresnel;
        gl_FragColor = vec4(col, 0.88);
      }
    `,
  });

  const waterGeo = new THREE.PlaneGeometry(SANDTABLE_WIDTH - 0.8, SANDTABLE_DEPTH - 0.8, 90, 48);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, waterMaterial);
  waterMesh.position.y = WATER_Y;
  group.add(waterMesh);

  // 4. 郡望湖（中越友谊公园内碧蓝静水）
  const lakeGeo = new THREE.CircleGeometry(10.5, 40);
  lakeGeo.scale(1.15, 0.68, 1);
  lakeGeo.rotateX(-Math.PI / 2);
  const lakeMat = new THREE.MeshStandardMaterial({
    color: '#2596a8',
    roughness: 0.18,
    metalness: 0.25,
    transparent: true,
    opacity: 0.9,
  });
  const lake = new THREE.Mesh(lakeGeo, lakeMat);
  lake.position.set(27, LAND_Y - 0.38, -19);
  group.add(lake);

  // 5. 东兴滨河大道 & 主干路网
  addRoadNetwork(group);

  // 6. 两岸城市微缩白模建筑群（InstancedMesh 高性能）
  const cityWindowMat = new THREE.MeshStandardMaterial({
    color: '#ebeae6',
    roughness: 0.72,
    metalness: 0.08,
    emissive: new THREE.Color('#ffb86c'),
    emissiveIntensity: 0.0,
  });
  addUrbanBlocks(group, cityWindowMat);

  // 7. 亚热带植被（公园榕树/绿树 + 沿河棕榈树）
  addVegetation(group);

  return { group, waterMaterial, cityWindowMat };
}

function addRoadNetwork(group: THREE.Group) {
  const roadMat = new THREE.MeshStandardMaterial({
    color: '#4b5563',
    roughness: 0.85,
  });

  // 沿河主干道（北岸东兴滨河路）
  const riverRoadPts: THREE.Vector3[] = [];
  for (let x = -96; x <= 96; x += 6) {
    const z = getRiverCenterZ(x) - RIVER_HALF_WIDTH - 5.2;
    riverRoadPts.push(new THREE.Vector3(x, LAND_Y + 0.07, z));
  }
  const ribbon = createRibbonRoad(riverRoadPts, 3.2, roadMat);
  group.add(ribbon);

  // 东兴市区横向大道（连接陈公馆、友谊公园、二桥）
  const avePts = [
    new THREE.Vector3(-92, LAND_Y + 0.08, -42),
    new THREE.Vector3(-42, LAND_Y + 0.08, -42),
    new THREE.Vector3(0, LAND_Y + 0.08, -40),
    new THREE.Vector3(46, LAND_Y + 0.08, -36),
    new THREE.Vector3(92, LAND_Y + 0.08, -32),
  ];
  group.add(createRibbonRoad(avePts, 2.8, roadMat));

  // 纵向联络路（新华路接一桥、中山路接二桥、公园路）
  const vertRoads: [number, number, number, number][] = [
    [-56, -64, -56, getRiverCenterZ(-56) - RIVER_HALF_WIDTH - 2],
    [-25, -64, -25, getRiverCenterZ(-25) - RIVER_HALF_WIDTH - 4],
    [58, -64, 58, getRiverCenterZ(58) - RIVER_HALF_WIDTH - 2],
  ];
  vertRoads.forEach(([x1, z1, x2, z2]) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.14, len), roadMat);
    mesh.position.set((x1 + x2) / 2, LAND_Y + 0.05, (z1 + z2) / 2);
    mesh.receiveShadow = true;
    group.add(mesh);
  });
}

function createRibbonRoad(points: THREE.Vector3[], width: number, mat: THREE.Material): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const samples = curve.getPoints(64);
  const positions: number[] = [];
  const indices: number[] = [];
  const half = width / 2;

  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const next = samples[Math.min(i + 1, samples.length - 1)];
    const prev = samples[Math.max(i - 1, 0)];
    const tangent = new THREE.Vector3().subVectors(next, prev).normalize();
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

    const l = p.clone().addScaledVector(right, -half);
    const r = p.clone().addScaledVector(right, half);
    positions.push(l.x, l.y, l.z, r.x, r.y, r.z);

    if (i < samples.length - 1) {
      const idx = i * 2;
      indices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function isProtectedZone(x: number, z: number): boolean {
  const riverZ = getRiverCenterZ(x);
  // 河道及岸边保护
  if (Math.abs(z - riverZ) < RIVER_HALF_WIDTH + 8.5) return true;
  // 一桥与风情街区
  if (Math.hypot(x + 56, z + 10) < 16) return true;
  // 陈公馆大院
  if (Math.hypot(x + 25, z + 34) < 16) return true;
  // 中越友谊公园（文昌塔+郡望湖）
  if (Math.hypot(x - 17, z + 23) < 24) return true;
  // 国门二桥广场与跨河大桥及南北引桥（全南北向保护，杜绝穿模）
  if (Math.abs(x - 58) < 18 && z > -42 && z < 66) return true;
  // 国门一桥跨河大桥及南北引桥
  if (Math.abs(x + 56) < 12 && z > -30 && z < 36) return true;
  // 东侧入海口「山海相连」实景三维半岛保护区
  if (Math.hypot(x - 88, z - 16) < 25) return true;
  // 主要大道保护
  if (Math.abs(z + 41) < 4.5) return true;
  return false;
}

function addUrbanBlocks(group: THREE.Group, cityMat: THREE.MeshStandardMaterial) {
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const dongxingMatrices: THREE.Matrix4[] = [];
  const mongcaiMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  // 确定性伪随机，保证每次打开布局完全稳定美观
  let seed = 202612;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let x = -98; x <= 98; x += 6.2) {
    for (let z = -62; z <= 62; z += 6.2) {
      const jx = x + (rand() - 0.5) * 2.4;
      const jz = z + (rand() - 0.5) * 2.4;
      if (isProtectedZone(jx, jz)) continue;
      if (rand() < 0.34) continue;

      const riverZ = getRiverCenterZ(jx);
      const groundY = getTerrainHeight(jx, jz);
      if (groundY > LAND_Y + 1.5) continue;

      const w = 2.4 + rand() * 3.0;
      const d = 2.4 + rand() * 3.0;
      const isChina = jz < riverZ;
      const h = isChina ? 2.4 + rand() * 7.8 : 2.0 + rand() * 5.2;

      dummy.position.set(jx, groundY + h / 2 - 0.1, jz);
      dummy.rotation.set(0, (rand() - 0.5) * 0.25, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();

      if (isChina) {
        dongxingMatrices.push(dummy.matrix.clone());
      } else {
        mongcaiMatrices.push(dummy.matrix.clone());
      }
    }
  }

  // 东兴市区微缩建筑
  const dxInst = new THREE.InstancedMesh(boxGeo, cityMat, dongxingMatrices.length);
  dongxingMatrices.forEach((m, i) => dxInst.setMatrixAt(i, m));
  dxInst.castShadow = true;
  dxInst.receiveShadow = true;
  group.add(dxInst);

  // 越南芒街对岸轮廓建筑（暖灰低饱和，形成清晰两岸对比）
  const vnMat = new THREE.MeshStandardMaterial({
    color: '#d9d2c5',
    roughness: 0.85,
    metalness: 0.02,
  });
  const vnInst = new THREE.InstancedMesh(boxGeo, vnMat, mongcaiMatrices.length);
  mongcaiMatrices.forEach((m, i) => vnInst.setMatrixAt(i, m));
  vnInst.castShadow = true;
  vnInst.receiveShadow = true;
  group.add(vnInst);
}

function addVegetation(group: THREE.Group) {
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1.7, 6);
  const crownGeo = new THREE.DodecahedronGeometry(1.35, 1);

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4f3a', roughness: 0.9 });
  const crownMat = new THREE.MeshStandardMaterial({ color: '#3f7d47', roughness: 0.82 });

  const treePositions: [number, number, number][] = [];
  let seed = 884812;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // 1. 中越友谊公园（文昌塔与郡望湖四周）密集亚热带绿植
  for (let i = 0; i < 95; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 5.5 + rand() * 19;
    const x = 14 + Math.cos(angle) * radius * 1.15;
    const z = -23 + Math.sin(angle) * radius * 0.82;
    const riverZ = getRiverCenterZ(x);
    if (z > riverZ - RIVER_HALF_WIDTH - 4.5) continue;
    // 避开文昌塔基座与郡望湖水面
    if (Math.hypot(x - 11, z + 26) < 5.2) continue;
    if (Math.hypot((x - 27) * 0.9, (z + 19) * 1.35) < 9.5) continue;
    treePositions.push([x, getTerrainHeight(x, z), z]);
  }

  // 2. 陈公馆院落周围古榕树
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const r = 9.5 + (i % 3) * 2.2;
    const x = -25 + Math.cos(angle) * r;
    const z = -34 + Math.sin(angle) * r;
    if (Math.abs(x + 25) < 4 && z > -26) continue; // 留出南门入口
    treePositions.push([x, getTerrainHeight(x, z), z]);
  }

  // 3. 沿北仑河两岸景观绿化带
  for (let x = -94; x <= 94; x += 5.5) {
    if (Math.abs(x + 56) < 10 || Math.abs(x - 58) < 12) continue;
    const rz = getRiverCenterZ(x);
    const nz = rz - RIVER_HALF_WIDTH - 3.0;
    const sz = rz + RIVER_HALF_WIDTH + 3.8;
    treePositions.push([x, getTerrainHeight(x, nz), nz]);
    if (rand() > 0.35) {
      treePositions.push([x + 1.5, getTerrainHeight(x + 1.5, sz), sz]);
    }
  }

  // 4. 东北、西北远景山丘林地
  for (let i = 0; i < 55; i++) {
    const isEast = i % 2 === 0;
    const cx = isEast ? 78 : -84;
    const cz = -52;
    const x = cx + (rand() - 0.5) * 34;
    const z = cz + (rand() - 0.5) * 24;
    treePositions.push([x, getTerrainHeight(x, z), z]);
  }

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treePositions.length);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();

  treePositions.forEach(([x, y, z], i) => {
    const s = 0.72 + rand() * 0.62;
    dummy.position.set(x, y + 0.8 * s, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, y + 2.0 * s, z);
    dummy.scale.set(s * 1.05, s * 0.88, s * 1.05);
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);

    c.set('#387442').lerp(new THREE.Color('#659c52'), rand());
    crownInst.setColorAt(i, c);
  });

  trunkInst.castShadow = true;
  crownInst.castShadow = true;
  crownInst.receiveShadow = true;
  group.add(trunkInst, crownInst);
}
