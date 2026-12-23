import * as THREE from 'three';
import { LAND_Y, SHUTTLE_WAYPOINTS, getTerrainHeight } from '../data/scenicData';

export interface ShuttleRig {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  vehicles: THREE.Group[];
  update: (delta: number, isNight: boolean) => void;
  getLeadVehiclePose: () => { position: THREE.Vector3; forward: THREE.Vector3 };
}

/**
 * 构建观光摆渡车串联闭环路线 + 3 辆实时巡航观光车
 */
export function buildShuttleSystem(): ShuttleRig {
  const group = new THREE.Group();
  group.name = 'ShuttleSystem';

  const pts = SHUTTLE_WAYPOINTS.map(([x, z]) => {
    const y = Math.max(LAND_Y, getTerrainHeight(x, z)) + 0.32;
    return new THREE.Vector3(x, y, z);
  });
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);

  // 发光观光路线轨带
  const tubeGeo = new THREE.TubeGeometry(curve, 180, 0.22, 6, true);
  const tubeMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: new THREE.Color('#0ea5e9'),
    emissiveIntensity: 0.45,
    roughness: 0.3,
    transparent: true,
    opacity: 0.78,
  });
  const routeTube = new THREE.Mesh(tubeGeo, tubeMat);
  group.add(routeTube);

  // 创建 3 辆微缩观光摆渡车
  const vehicles: THREE.Group[] = [];
  const headLightMats: THREE.MeshStandardMaterial[] = [];
  const offsets = [0.0, 0.33, 0.66];

  offsets.forEach((offset) => {
    const { mesh, headMat } = createShuttleMesh();
    mesh.userData.progress = offset;
    headLightMats.push(headMat);
    vehicles.push(mesh);
    group.add(mesh);
  });

  const posTmp = new THREE.Vector3();
  const lookTmp = new THREE.Vector3();

  const update = (delta: number, isNight: boolean) => {
    const speed = 0.028; // 环线完整一圈约 35 秒
    headLightMats.forEach((m) => {
      m.emissiveIntensity = isNight ? 2.4 : 0.35;
    });
    tubeMat.emissiveIntensity = isNight ? 1.15 : 0.45;

    vehicles.forEach((v) => {
      let t = (v.userData.progress + delta * speed) % 1;
      v.userData.progress = t;
      curve.getPointAt(t, posTmp);
      curve.getPointAt((t + 0.008) % 1, lookTmp);
      v.position.copy(posTmp);
      v.lookAt(lookTmp);
    });
  };

  // 初始化位置
  update(0, false);

  const getLeadVehiclePose = () => {
    const lead = vehicles[0];
    const t = lead.userData.progress as number;
    const p = curve.getPointAt(t);
    const next = curve.getPointAt((t + 0.01) % 1);
    const forward = next.sub(p).normalize();
    return { position: p, forward };
  };

  return { group, curve, vehicles, update, getLeadVehiclePose };
}

function createShuttleMesh(): { mesh: THREE.Group; headMat: THREE.MeshStandardMaterial } {
  const car = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.15 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.35, metalness: 0.2 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.7 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
  const headMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: new THREE.Color('#fef08a'),
    emissiveIntensity: 0.4,
  });

  // 底盘车身
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.65, 3.1), bodyMat);
  chassis.position.y = 0.55;
  chassis.castShadow = true;
  car.add(chassis);

  // 观光车敞篷顶棚
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 2.85), roofMat);
  roof.position.y = 1.68;
  roof.castShadow = true;
  car.add(roof);

  // 顶棚细立柱
  const pillarGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6);
  [
    [-0.64, -1.2],
    [0.64, -1.2],
    [-0.64, 1.2],
    [0.64, 1.2],
  ].forEach(([px, pz]) => {
    const p = new THREE.Mesh(pillarGeo, bodyMat);
    p.position.set(px, 1.22, pz);
    car.add(p);
  });

  // 座椅点缀
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.38, 1.8), seatMat);
  seat.position.y = 0.95;
  car.add(seat);

  // 4 个车轮
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  [
    [-0.74, -0.95],
    [0.74, -0.95],
    [-0.74, 0.95],
    [0.74, 0.95],
  ].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.28, wz);
    car.add(w);
  });

  // 前大灯（+Z 方向为车头）
  [-0.46, 0.46].forEach((hx) => {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.12), headMat);
    lamp.position.set(hx, 0.62, 1.56);
    car.add(lamp);
  });

  return { mesh: car, headMat };
}
