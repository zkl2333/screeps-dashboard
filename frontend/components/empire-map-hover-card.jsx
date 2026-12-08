import {useState} from 'react';
import {computeBadgeFallbackColor} from '../lib/empire-map-helpers.js';
import {cn} from '../lib/utils.js';

function MiniPlayerBadge({username, badgeUrl, size = 16}) {
  const [failed, setFailed] = useState(false);

  if (!username) return null;
  if (failed || !badgeUrl) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-full border border-black/60 font-mono text-[9px] font-bold text-white"
        style={{
          width: size,
          height: size,
          backgroundColor: computeBadgeFallbackColor(username),
        }}
      >
        {String(username).slice(0, 1).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      src={badgeUrl}
      alt={username}
      width={size}
      height={size}
      onError={() => setFailed(true)}
      className="shrink-0 rounded-full border border-black/60 bg-zinc-900 object-cover"
      style={{width: size, height: size}}
    />
  );
}

export function EmpireMapHoverCard({data, pointer, viewportSize}) {
  if (!data || !pointer || !viewportSize) return null;

  const cardWidth = 248;
  const estHeight = data.sign ? 170 : 108;
  const pad = 14;
  const maxLeft = Math.max(8, viewportSize.width - cardWidth - 10);
  const maxTop = Math.max(8, viewportSize.height - estHeight - 10);

  let left = pointer.x + pad;
  if (left > maxLeft) {
    left = Math.max(8, pointer.x - cardWidth - pad);
  }
  let top = pointer.y + pad;
  if (top > maxTop) {
    top = Math.max(8, pointer.y - estHeight - pad);
  }

  return (
    <div
      data-empire-hover-card="true"
      data-hover-room={data.roomName}
      style={{left, top, width: cardWidth}}
      className="pointer-events-none absolute z-30 rounded-md border border-white/15 bg-[#232428]/94 px-3 py-2.5 text-[11px] leading-snug text-zinc-200 shadow-2xl backdrop-blur-[2px]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[12px] font-semibold tracking-tight text-white">
          Room {data.roomName}
        </span>
        {data.headerBadgeText && (
          <span
            className={cn(
              'shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none',
              data.headerBadgeTone === 'rcl'
                ? 'bg-white/15 text-white'
                : data.headerBadgeTone === 'reserved'
                  ? 'bg-sky-500/20 text-sky-200'
                  : data.headerBadgeTone === 'closed'
                    ? 'bg-zinc-800 text-zinc-400'
                    : 'bg-white/10 text-zinc-300',
            )}
          >
            {data.headerBadgeText}
          </span>
        )}
      </div>

      {data.owner && (
        <div className="mt-1.5 flex items-center gap-1.5 text-zinc-300">
          <span className="shrink-0 text-zinc-400">
            {data.owner.isReserved ? '预订者：' : '所有者：'}
          </span>
          <MiniPlayerBadge key={data.owner.username} username={data.owner.username} badgeUrl={data.owner.badgeUrl} size={15} />
          <span className="truncate font-medium text-zinc-100">{data.owner.username}</span>
        </div>
      )}

      {data.mineral && (
        <div className="mt-1 flex items-center gap-1.5 text-zinc-300">
          <span className="shrink-0 text-zinc-400">矿物：</span>
          <span
            className="inline-flex size-4 items-center justify-center rounded-full border font-mono text-[10px] font-bold"
            style={{
              color: data.mineral.color,
              borderColor: data.mineral.border || data.mineral.color,
              backgroundColor: data.mineral.bg || 'rgba(15, 23, 42, 0.85)',
            }}
          >
            {data.mineral.type}
          </span>
          <span className="text-zinc-200">{data.mineral.label}</span>
        </div>
      )}

      {data.statLine && (
        <div className="mt-1 flex items-center justify-between gap-2 text-zinc-300">
          <span className="truncate text-zinc-400">{data.statLine.label}：</span>
          <span className="shrink-0 font-mono font-semibold text-amber-300 tabular-nums">
            {data.statLine.valueText}
          </span>
        </div>
      )}

      {(data.safeMode || data.isPowerEnabled) && (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {data.safeMode && (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-200">
              安全模式
            </span>
          )}
          {data.isPowerEnabled && (
            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-200">
              超能已启用
            </span>
          )}
        </div>
      )}

      {data.sign && (
        <div className="mt-2 border-t border-white/10 pt-1.5">
          <div className="text-[10px] text-zinc-400">签名：</div>
          {data.sign.text && (
            <div className="mt-0.5 line-clamp-4 break-words text-[11px] text-zinc-100">
              &ldquo;{data.sign.text}&rdquo;
            </div>
          )}
          <div className="mt-1 flex flex-col items-end text-right text-[10px] text-zinc-300">
            <div className="flex items-center gap-1">
              <span className="text-zinc-500">—</span>
              <MiniPlayerBadge key={data.sign.username} username={data.sign.username} badgeUrl={data.sign.badgeUrl} size={13} />
              <span className="font-medium text-zinc-200">{data.sign.username}</span>
            </div>
            {data.sign.dateText && (
              <div className="font-mono text-[10px] text-zinc-400">{data.sign.dateText}</div>
            )}
          </div>
        </div>
      )}

      {data.botSummary && (
        <div className="mt-1.5 border-t border-white/10 pt-1 font-mono text-[10px] text-sky-300/90">
          {data.botSummary}
        </div>
      )}
    </div>
  );
}
