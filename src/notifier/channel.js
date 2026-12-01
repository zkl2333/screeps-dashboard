export function buildEventDeepLink(publicBaseUrl, event) {
  const base = String(publicBaseUrl || '').trim().replace(/\/+$/, '');
  if (!base || !event) return undefined;
  const params = new URLSearchParams();
  params.set('view', 'alerts');
  if (event.shard) params.set('shard', event.shard);
  if (event.room) params.set('room', event.room);
  if (event.id) params.set('eventId', String(event.id));
  return `${base}/?${params.toString()}`;
}

export function formatAlertTitle(event, mergedCount = 1) {
  const prefix = event.level === 'critical'
    ? '紧急'
    : event.level === 'warning'
      ? '警告'
      : event.level === 'info'
        ? '通知'
        : '审计';
  const roomTag = event.room ? `[${event.room}]` : '';
  if (mergedCount > 1) {
    return `[${prefix}][${event.shard}]${roomTag} 合并 ${mergedCount} 条 (${event.category})`;
  }
  return `[${prefix}][${event.shard}]${roomTag} ${event.category}`;
}
