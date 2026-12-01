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

export const LEVEL_LABELS = {
  critical: '紧急',
  warning: '警告',
  info: '信息',
  audit: '审计',
};

export const SOURCE_LABELS = {
  outbox: '发件箱',
  console_error: '控制台异常',
  watchdog: '看门狗',
};

export function formatNumber(value, mode = 'compact') {
  return (mode === 'full' ? standard : compact).format(Number(value) || 0);
}

export function formatPercent(value) {
  return `${Number(value || 0).toFixed(value >= 10 ? 1 : 2)}%`;
}

export function formatUpdated(iso) {
  if (!iso) return '尚未更新';
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso)) / 1000));
  if (seconds < 5) return '刚刚更新';
  if (seconds < 60) return `${seconds} 秒前`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟前`;
  return `${Math.floor(seconds / 3600)} 小时前`;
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

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatStructureLabel(key) {
  return STRUCTURE_LABELS[key] || key;
}

export function formatLevelLabel(level) {
  return LEVEL_LABELS[level] || level;
}

export function formatSourceLabel(source) {
  return SOURCE_LABELS[source] || source;
}

export function energyRatio(room) {
  return room.energyCapacity ? (room.energyAvailable / room.energyCapacity) * 100 : 0;
}
