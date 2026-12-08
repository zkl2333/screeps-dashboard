const compact = new Intl.NumberFormat('zh-CN', {notation: 'compact', maximumFractionDigits: 1});
const standard = new Intl.NumberFormat('zh-CN');

export const STRUCTURE_LABELS = {
  spawn: '母巢',
  extension: '扩展',
  road: '道路',
  container: '容器',
  storage: '仓库',
  tower: '塔',
  rampart: '城墙',
  constructedWall: '建筑墙壁',
  link: 'Link',
  extractor: '矿机',
  lab: '实验室',
  terminal: '终端',
  observer: '观察者',
  factory: '工厂',
  powerSpawn: '超能母巢',
  nuker: '核弹发射井',
  constructionSite: '建筑工地',
};

export const OFFICIAL_STAT_LABELS = {
  energyHarvested: '能量采集',
  energyConstruction: '建造投入',
  energyControl: '控制器升级',
  energyCreeps: '孵化与维护',
  creepsProduced: '孵化数量',
  creepsLost: '损耗单位',
  powerProcessed: '超能处理',
};

export const STORAGE_TABLE_LABELS = {
  outbox_events: '告警事件表',
  console_logs: '控制台日志表',
  shard_heartbeats: '分片心跳表',
  notification_deliveries: '推送投递表',
  mute_rules: '静默规则表',
  metrics_points: '历史指标表',
  room_snapshots: '房间快照表',
  leaderboard_snapshots: '竞速快照表',
};

export const LEVEL_LABELS = {
  critical: '紧急',
  warning: '警告',
  info: '信息',
  audit: '流水',
};

export const SOURCE_LABELS = {
  outbox: '游戏内发件箱',
  console_error: '控制台异常',
  watchdog: '分片看门狗',
};

export const ALERT_CATEGORY_LABELS = {
  nuke: '核弹预警',
  defense: '防区态势',
  combat: '交战警报',
  watchdog: '心跳看门狗',
  runtime_error: '脚本异常',
  economy: '经济资源',
  lab: '实验室',
  remote: '外矿',
  default: '通用通知',
};

export function formatNumber(value, mode = 'compact') {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  return (mode === 'full' ? standard : compact).format(num);
}

export function formatHits(value) {
  if (value === null || value === undefined) return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}k`;
  return String(num);
}

export function formatPercent(value) {
  const num = Number(value || 0);
  return `${num.toFixed(num >= 10 ? 1 : 2)}%`;
}

export function formatTicks(ticks) {
  if (ticks === null || ticks === undefined) return '—';
  const n = Math.max(0, Math.round(Number(ticks) || 0));
  return `${standard.format(n)} tick`;
}

export function formatUpdated(iso) {
  if (!iso) return '尚未采样';
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '—';
  const seconds = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (seconds < 5) return '刚刚';
  if (seconds < 60) return `${seconds} 秒前`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟前`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} 小时前`;
  return `${Math.floor(seconds / 86_400)} 天前`;
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatTimeShort(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDurationMs(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1000) return `${Math.round(n)} ms`;
  return `${(n / 1000).toFixed(1)} s`;
}

export function formatStructureLabel(key) {
  return STRUCTURE_LABELS[key] || key;
}

export function formatOfficialStatLabel(key) {
  return OFFICIAL_STAT_LABELS[key] || key;
}

export function formatStorageTableLabel(key) {
  return STORAGE_TABLE_LABELS[key] || key;
}

export function formatPollReasonLabel(reason) {
  if (!reason) return '—';
  const map = {
    scheduled_reconcile: '定时对账巡检',
    ws_degraded: 'WS 断线降级巡检',
    seq_gap: '序号缺口补漏',
    manual: '手动触发',
  };
  return map[reason] || reason;
}

export function formatLevelLabel(level) {
  return LEVEL_LABELS[level] || level;
}

export function formatSourceLabel(source) {
  return SOURCE_LABELS[source] || source;
}

export function formatCategoryLabel(category) {
  if (!category) return '通用';
  return ALERT_CATEGORY_LABELS[category] || category;
}

export function energyRatio(room) {
  return room?.energyCapacity ? (room.energyAvailable / room.energyCapacity) * 100 : 0;
}

export function computeGclProgress(gclPoints) {
  const points = Math.max(0, Number(gclPoints) || 0);
  const level = Math.floor(Math.pow(points / 1_000_000, 1 / 2.4)) + 1;
  const currentThreshold = Math.pow(level - 1, 2.4) * 1_000_000;
  const nextThreshold = Math.pow(level, 2.4) * 1_000_000;
  const span = Math.max(1, nextThreshold - currentThreshold);
  const progressPercent = Math.max(0, Math.min(100, ((points - currentThreshold) / span) * 100));
  return {
    level,
    points,
    currentThreshold,
    nextThreshold,
    progressPercent,
  };
}

const RESOURCE_CLASS_MAP = {
  energy: {bg: 'bg-amber-500/15', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-500/35'},
  battery: {bg: 'bg-amber-500/15', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-500/35'},
  H: {bg: 'bg-slate-500/15', text: 'text-slate-700 dark:text-slate-200', border: 'border-slate-500/35'},
  O: {bg: 'bg-slate-400/15', text: 'text-slate-700 dark:text-slate-100', border: 'border-slate-400/35'},
  U: {bg: 'bg-sky-500/15', text: 'text-sky-700 dark:text-sky-300', border: 'border-sky-500/35'},
  L: {bg: 'bg-emerald-500/15', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-500/35'},
  K: {bg: 'bg-violet-500/15', text: 'text-violet-700 dark:text-violet-300', border: 'border-violet-500/35'},
  Z: {bg: 'bg-yellow-500/15', text: 'text-yellow-700 dark:text-yellow-300', border: 'border-yellow-500/35'},
  X: {bg: 'bg-rose-500/15', text: 'text-rose-700 dark:text-rose-300', border: 'border-rose-500/35'},
  G: {bg: 'bg-zinc-500/15', text: 'text-zinc-800 dark:bg-white/15 dark:text-white', border: 'border-zinc-500/30 dark:border-white/30'},
  power: {bg: 'bg-rose-500/15', text: 'text-rose-700 dark:text-rose-300', border: 'border-rose-500/35'},
  ops: {bg: 'bg-cyan-500/15', text: 'text-cyan-700 dark:text-cyan-300', border: 'border-cyan-500/35'},
};

export function getResourceStyle(sym) {
  if (RESOURCE_CLASS_MAP[sym]) return RESOURCE_CLASS_MAP[sym];
  if (typeof sym === 'string') {
    if (sym.includes('X')) return RESOURCE_CLASS_MAP.X;
    if (sym.includes('G')) return RESOURCE_CLASS_MAP.G;
    if (sym.includes('L')) return RESOURCE_CLASS_MAP.L;
    if (sym.includes('K')) return RESOURCE_CLASS_MAP.K;
    if (sym.includes('U')) return RESOURCE_CLASS_MAP.U;
    if (sym.includes('Z')) return RESOURCE_CLASS_MAP.Z;
  }
  return {bg: 'bg-slate-500/15', text: 'text-slate-700 dark:text-slate-300', border: 'border-slate-500/30'};
}

const BASE_MINERALS = new Set(['H', 'O', 'U', 'L', 'K', 'Z', 'X', 'G']);
const ENERGY_AND_BATTERY = new Set(['energy', 'battery']);
const T1_COMPOUNDS = new Set(['OH', 'ZK', 'UL', 'UH', 'UO', 'KH', 'KO', 'LH', 'LO', 'ZH', 'ZO', 'GH', 'GO']);
const T2_COMPOUNDS = new Set(['UH2O', 'UHO2', 'KH2O', 'KHO2', 'LH2O', 'LHO2', 'ZH2O', 'ZHO2', 'GH2O', 'GHO2']);
const T3_COMPOUNDS = new Set(['XUH2O', 'XUHO2', 'XKH2O', 'XKHO2', 'XLH2O', 'XLHO2', 'XZH2O', 'XZHO2', 'XGH2O', 'XGHO2']);

export function classifyResource(sym) {
  if (ENERGY_AND_BATTERY.has(sym)) return 'energy';
  if (BASE_MINERALS.has(sym)) return 'base';
  if (T3_COMPOUNDS.has(sym)) return 't3';
  if (T2_COMPOUNDS.has(sym)) return 't2';
  if (T1_COMPOUNDS.has(sym)) return 't1';
  return 'other';
}

export const RESOURCE_GROUP_LABELS = {
  all: '全部资源',
  energy: '能量与电池',
  base: '基础元素',
  t1: 'T1 化合物',
  t2: 'T2 化合物',
  t3: 'T3 战备强化',
  other: 'ops 与商品',
};
