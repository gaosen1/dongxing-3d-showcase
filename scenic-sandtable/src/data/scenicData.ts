export type LandmarkId =
  | 'overview'
  | 'bridge1'
  | 'chengongguan'
  | 'wenchangta'
  | 'bridge2'
  | 'shanhai'
  | 'shuttle';
export type TimeOfDay = 'day' | 'sunset' | 'night';
export type ViewMode = 'tour' | 'heatmap';

export interface LandmarkMeta {
  id: Exclude<LandmarkId, 'overview' | 'shuttle'>;
  name: string;
  subtitle: string;
  badge: string;
  color: string;
  position: [number, number, number];
  labelOffsetY: number;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  specs: { label: string; value: string }[];
  description: string;
  highlights: string[];
  /** 2026 年套票结算协议口径 + 沙盘演示热度 */
  metrics: {
    settlementPrice: string;
    singleTicket?: string;
    monthlyVisitors: string;
    revenueShare: number; // 0-100 用于热力光柱高度
    revenueLabel: string;
  };
}

export const SANDTABLE_WIDTH = 220;
export const SANDTABLE_DEPTH = 144;
export const WATER_Y = -0.35;
export const LAND_Y = 0.8;
export const RIVER_HALF_WIDTH = 12.2;

/**
 * 北仑河中心线 Z 坐标（负 Z 为北/中国东兴，正 Z 为南/越南芒街）
 * 呈西北 -> 东南微蜿蜒走向，确保一桥、二桥横跨且两岸空间比例协调
 */
export function getRiverCenterZ(x: number): number {
  return 8 + Math.sin(x * 0.022) * 10 - x * 0.04;
}

/**
 * 地形基础高度函数（不含建筑底座）：
 * - 河道平滑下切至河床 -2.2
 * - 中越友谊公园（文昌塔）区域自然隆起小丘
 */
export function getTerrainHeight(x: number, z: number): number {
  const riverZ = getRiverCenterZ(x);
  const distToRiver = Math.abs(z - riverZ);

  let baseY = LAND_Y;
  // 东侧入海口海湾拓宽（承载竹山「山海相连」实景三维半岛）
  const bayDist = Math.hypot((x - 88) * 0.95, (z - 16) * 1.05);
  if (distToRiver < RIVER_HALF_WIDTH - 2.0 || bayDist < 19.5) {
    baseY = -2.2;
  } else if (distToRiver < RIVER_HALF_WIDTH + 3.5) {
    const t = (distToRiver - (RIVER_HALF_WIDTH - 2.0)) / 5.5;
    const smooth = t * t * (3 - 2 * t);
    baseY = -2.2 + smooth * (LAND_Y + 2.2);
  } else if (bayDist < 24.5) {
    const bt = (bayDist - 19.5) / 5.0;
    const bs = bt * bt * (3 - 2 * bt);
    baseY = -2.2 + bs * (LAND_Y + 2.2);
  }

  // 中越友谊公园（文昌塔高地）柔和山丘
  if (z < riverZ - RIVER_HALF_WIDTH - 2) {
    const dx = x - 11;
    const dz = z - -26;
    const d2 = dx * dx + dz * dz;
    const hill = Math.exp(-d2 / 290) * 2.1;
    baseY += hill;

    // 郡望湖低洼水面切口
    const ldx = x - 27;
    const ldz = z - -19;
    const lakeDist = Math.sqrt((ldx * ldx) / 110 + (ldz * ldz) / 48);
    if (lakeDist < 1.0) {
      const lt = 1 - lakeDist;
      const ls = lt * lt * (3 - 2 * lt);
      baseY = Math.min(baseY, LAND_Y - ls * 1.45);
    }

    // 东北远景微缓丘陵（增加沙盘层次）
    const h2 = Math.exp(-((x - 75) ** 2 + (z + 52) ** 2) / 900) * 3.8;
    const h3 = Math.exp(-((x + 84) ** 2 + (z + 50) ** 2) / 800) * 3.2;
    baseY += h2 + h3;
  } else if (z > riverZ + RIVER_HALF_WIDTH + 3) {
    // 南岸越南芒街远景平缓起伏
    const mh = Math.exp(-((x + 65) ** 2 + (z - 52) ** 2) / 1100) * 2.2;
    baseY += mh;
  }

  return baseY;
}

export const OVERVIEW_CAMERA = {
  pos: [24, 108, 168] as [number, number, number],
  target: [18, 0, -4] as [number, number, number],
};

export const LANDMARKS: LandmarkMeta[] = [
  {
    id: 'bridge1',
    name: '国门一桥 · 老口岸',
    subtitle: '中越友谊大桥 / 大清国五号界碑',
    badge: '百年边关',
    color: '#ef4444',
    position: [-56, LAND_Y, getRiverCenterZ(-56)],
    labelOffsetY: 16,
    cameraPos: [-80, 26, 32],
    cameraTarget: [-56, 3.5, -4],
    specs: [
      { label: '桥梁全长', value: '约 111 米' },
      { label: '核心地标', value: '红白国界线 · 1369号界标' },
      { label: '周边街区', value: '中越风情街 · 骑楼老街' },
    ],
    description:
      '横跨北仑河的中越友谊大桥，桥面正中绘有标志性红白中越分界线，紧邻大清国五号界碑与南洋骑楼风情街，是“一步跨两国”的核心打卡点。',
    highlights: ['桥面红白中越国境分界线', '大清国五号界碑 / 1369号界标', '中越风情街与越南滴漏咖啡'],
    metrics: {
      settlementPrice: '¥6.5 / 人（套票分账）',
      monthlyVisitors: '3.8 万人次 / 月',
      revenueShare: 62,
      revenueLabel: '套票必含核心打卡点',
    },
  },
  {
    id: 'chengongguan',
    name: '陈公馆',
    subtitle: '陈济棠故居 · 民国法式建筑群',
    badge: '历史人文',
    color: '#d97706',
    position: [-25, LAND_Y, -34],
    labelOffsetY: 14,
    cameraPos: [-45, 22, -6],
    cameraTarget: [-25, 4, -34],
    specs: [
      { label: '院落占地', value: '约 8,680 ㎡' },
      { label: '建筑规制', value: '主楼 · 副楼 · 天桥 · 三炮楼' },
      { label: '建筑材质', value: '青砖墙体 · 法式拱券柱廊' },
    ],
    description:
      '建于 20 世纪 20 年代的法式别墅大院，采用传统青砖与西式拱廊结合，主副楼由空中天桥串联，配北/西炮楼与东侧门楼，现设陈济棠陈列馆与中越友谊馆。',
    highlights: ['主楼与副楼空中天桥相连', '三座特色碉堡炮楼与青砖院墙', '陈济棠陈列馆 & 中越友谊馆'],
    metrics: {
      settlementPrice: '¥10.0 / 人（套票分账）',
      monthlyVisitors: '2.4 万人次 / 月',
      revenueShare: 54,
      revenueLabel: '人文线路主力分账景点',
    },
  },
  {
    id: 'wenchangta',
    name: '文昌塔 · 友谊公园',
    subtitle: '7 层 49 米仿古阁塔 / 郡望湖',
    badge: '登高望越',
    color: '#0d9488',
    position: [11, getTerrainHeight(11, -26), -26],
    labelOffsetY: 25,
    cameraPos: [36, 28, 6],
    cameraTarget: [14, 10, -24],
    specs: [
      { label: '建筑高度', value: '7 层 · 高约 49 米' },
      { label: '所在园区', value: '中越友谊公园（约 260 亩）' },
      { label: '园林水景', value: '郡望湖 · 风雨桥 · 观景步道' },
    ],
    description:
      '矗立于中越友谊公园高地的七层八角仿古阁塔，飞檐翘角、逐层收分。登顶可 360° 俯瞰东兴城区、郡望湖风雨桥以及隔河相望的越南芒街市景。',
    highlights: ['7 层八角飞檐阁塔（高 49m）', '中越友谊公园郡望湖与风雨桥', '登塔远眺北仑河与芒街全景'],
    metrics: {
      settlementPrice: '¥5.0 / 人（套票分账）',
      singleTicket: '单票 ¥20 / 人',
      monthlyVisitors: '3.1 万人次 / 月',
      revenueShare: 48,
      revenueLabel: '支持单票 + 多套票组合',
    },
  },
  {
    id: 'bridge2',
    name: '国门二桥 · 新国门',
    subtitle: '北仑河二桥 / 68米“振翅双翼”国门楼',
    badge: '南疆地标',
    color: '#dc2626',
    position: [58, LAND_Y, -12],
    labelOffsetY: 25,
    cameraPos: [98, 38, 42],
    cameraTarget: [58, 11, -6],
    specs: [
      { label: '国门楼高', value: '总高 68 米（振翅双翼）' },
      { label: '大桥全长', value: '约 618 米（距一桥 3.2km）' },
      { label: '视觉配色', value: '中国红 · 国门白 · 金色国徽' },
    ],
    description:
      '祖国南疆规模宏大的现代化陆路口岸地标，“振翅双翼”红白国门大楼气势雄伟，兼具智慧口岸通关枢纽与高空国门文旅观光功能。',
    highlights: ['68m“振翅双翼”红白标志国门楼', '618m 现代化跨界河公路大桥', '高空观景平台俯瞰中越两岸'],
    metrics: {
      settlementPrice: '¥18.0 / 人（套票分账）',
      singleTicket: '单票 ¥28 / 人',
      monthlyVisitors: '4.6 万人次 / 月',
      revenueShare: 95,
      revenueLabel: '套票与单票营收第一引擎',
    },
  },
  {
    id: 'shanhai',
    name: '山海相连 · 实景三维',
    subtitle: '竹山村 · 中国大陆海岸线零公里起点（航拍实景）',
    badge: '航拍实景 3D',
    color: '#0284c7',
    position: [88, LAND_Y, 16],
    labelOffsetY: 13,
    cameraPos: [116, 22, 40],
    cameraTarget: [88, 3.2, 16],
    specs: [
      { label: '建模方式', value: '无人机航拍重建 + Blender 裁边精修' },
      { label: '模型规格', value: '1.8 MB · 4K 实景贴图' },
      { label: '核心地标', value: '红蓝山海雕塑 · 中国地图浮雕 · 亲水栈桥' },
    ],
    description:
      '位于北仑河入海口竹山村，由真实无人机 360° 航拍视频经云端实景重建并用 Blender 裁净边缘后，直接拼装融合到同一张东兴文旅沙盘中，展示“多景点实景融合”的最终形态。',
    highlights: ['真实无人机航拍 4K 贴图还原', 'Blender 无头脚本裁净边缘无缝入海', '可按同模式逐步替换其余四大景点'],
    metrics: {
      settlementPrice: '实景融合示范模块',
      monthlyVisitors: '竹山滨海热门打卡点',
      revenueShare: 74,
      revenueLabel: '实景 3D 升级示范样板',
    },
  },
];

/** 观光摆渡车串联闭环路线（连接一桥、陈公馆、文昌塔公园、国门二桥） */
export const SHUTTLE_WAYPOINTS: [number, number][] = [
  [-56, -15.5], // 一桥老口岸广场
  [-45, -18],
  [-36, -24],
  [-25, -24.5], // 陈公馆南门停靠点
  [-12, -24],
  [-2, -19],
  [9, -14.5],   // 中越友谊公园 / 文昌塔入口
  [26, -10.5],  // 郡望湖南侧滨河道
  [44, -8],
  [54, -18],    // 国门二桥广场
  [66, -24],
  [50, -34],    // 北侧景区大道返程
  [26, -40],
  [2, -40],
  [-25, -45],
  [-48, -36],
  [-62, -24],
];

export const PLATFORM_SUMMARY = {
  totalRevenue: '¥595,629',
  shuttleRoutes: '4 大景点 · 1 条观光环线',
  ticketTypes: '6 套票 + 2 单票',
  note: '沙盘示意数据对齐 2026 年国门景区套票结算口径',
};
