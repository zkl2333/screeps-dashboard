import {useEffect, useMemo, useState} from 'react';
import {Badge} from '@/components/ui/badge';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Progress} from '@/components/ui/progress';
import {ScrollArea} from '@/components/ui/scroll-area';
import {formatHits, formatNumber, getResourceStyle} from '@/lib/format';
import {
  buildBadgeUrlMap,
  parseRoomFlags,
  selectObjectsAtTile,
  summarizeRoomObject,
} from '@/lib/live-room-helpers';
import {decodeTerrainMask, getTerrainLabel, isValidTerrainString} from '@/lib/terrain-cache';
import {cn} from '@/lib/utils';

export function LiveRoomInspector({
  roomName,
  roomState,
  terrain,
  selfUserId,
  selectedTile,
  headerActions = null,
  className = '',
}) {
  const [selectedObjectId, setSelectedObjectId] = useState(null);

  const badgeMap = useMemo(() => buildBadgeUrlMap(roomState?.users), [roomState?.users]);

  const allObjectsWithFlags = useMemo(() => {
    const list = Object.entries(roomState?.objects || {}).map(([id, item]) => (
      item && item._id === undefined ? {_id: id, ...item} : item
    ));
    return [...list, ...parseRoomFlags(roomState?.flags, roomName)];
  }, [roomState?.objects, roomState?.flags, roomName]);

  const tileObjects = useMemo(() => {
    if (!selectedTile) return [];
    return selectObjectsAtTile(allObjectsWithFlags, selectedTile.x, selectedTile.y);
  }, [allObjectsWithFlags, selectedTile]);

  useEffect(() => {
    if (!tileObjects.length) {
      setSelectedObjectId(null);
      return;
    }
    const stillExists = tileObjects.some(o => (o._id || `${o.type}:${o.x}:${o.y}`) === selectedObjectId);
    if (!stillExists) {
      const first = tileObjects[0];
      setSelectedObjectId(first._id || `${first.type}:${first.x}:${first.y}`);
    }
  }, [tileObjects, selectedObjectId]);

  const activeObject = useMemo(() => {
    if (!tileObjects.length) return null;
    return tileObjects.find(o => (o._id || `${o.type}:${o.x}:${o.y}`) === selectedObjectId) || tileObjects[0];
  }, [tileObjects, selectedObjectId]);

  const activeSummary = useMemo(
    () => (activeObject ? summarizeRoomObject(activeObject, roomState?.users, roomState?.gameTime) : null),
    [activeObject, roomState?.users, roomState?.gameTime],
  );

  const selectedTerrainLabel = useMemo(() => {
    if (!selectedTile || !isValidTerrainString(terrain)) return null;
    const mask = decodeTerrainMask(terrain.charCodeAt(selectedTile.y * 50 + selectedTile.x));
    return getTerrainLabel(mask);
  }, [selectedTile, terrain]);

  const roomQuickStats = useMemo(() => {
    const objs = Object.values(roomState?.objects || {});
    let creeps = 0;
    let hostiles = 0;
    let towers = 0;
    let spawns = 0;
    let controller = null;
    let storage = null;
    let terminal = null;
    for (const o of objs) {
      if (!o) continue;
      if (o.type === 'creep' || o.type === 'powerCreep') {
        if (selfUserId && o.user === selfUserId) creeps++;
        else hostiles++;
      } else if (o.type === 'tower') towers++;
      else if (o.type === 'spawn') spawns++;
      else if (o.type === 'controller') controller = o;
      else if (o.type === 'storage') storage = o;
      else if (o.type === 'terminal') terminal = o;
    }
    return {
      total: objs.length,
      creeps,
      hostiles,
      towers,
      spawns,
      rcl: controller?.level ?? null,
      storageEnergy: storage?.store?.energy ?? null,
      terminalEnergy: terminal?.store?.energy ?? null,
    };
  }, [roomState?.objects, selfUserId]);

  return (
    <Card className={cn('flex min-h-0 flex-col gap-0 py-0 text-xs', className)} data-live-inspector="true">
      <CardHeader className="border-b border-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="font-mono text-sm font-semibold">
            {selectedTile ? `瓦片 (${selectedTile.x}, ${selectedTile.y})` : `${roomName} 实时态势`}
          </CardTitle>
          <div className="flex items-center gap-1.5">
            {selectedTile && selectedTerrainLabel && (
              <Badge variant="outline">{selectedTerrainLabel}</Badge>
            )}
            {headerActions}
          </div>
        </div>
      </CardHeader>

      <ScrollArea className="min-h-0 flex-1">
        <CardContent className="space-y-4 p-4">
          {!selectedTile ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                <div className="rounded-lg border border-border bg-muted/35 p-2.5">
                  <div className="text-muted-foreground">实体总数</div>
                  <div className="mt-1 text-sm font-semibold">{roomQuickStats.total}</div>
                </div>
                <div className="rounded-lg border border-border bg-muted/35 p-2.5">
                  <div className="text-muted-foreground">单位 (己/外)</div>
                  <div className="mt-1 text-sm font-semibold">
                    {roomQuickStats.creeps} / {roomQuickStats.hostiles}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-muted/35 p-2.5">
                  <div className="text-muted-foreground">母巢 / 塔</div>
                  <div className="mt-1 text-sm font-semibold">
                    {roomQuickStats.spawns} / {roomQuickStats.towers}
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-muted/35 p-2.5">
                  <div className="text-muted-foreground">控制器</div>
                  <div className="mt-1 text-sm font-semibold">
                    {roomQuickStats.rcl != null ? `RCL ${roomQuickStats.rcl}` : '无'}
                  </div>
                </div>
              </div>

              {(roomQuickStats.storageEnergy != null || roomQuickStats.terminalEnergy != null) && (
                <div className="space-y-1.5 rounded-lg border border-border bg-card p-3 font-mono text-[11px] tabular-nums">
                  {roomQuickStats.storageEnergy != null && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">仓库能量</span>
                      <span>{formatNumber(roomQuickStats.storageEnergy, 'full')}</span>
                    </div>
                  )}
                  {roomQuickStats.terminalEnergy != null && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">终端能量</span>
                      <span>{formatNumber(roomQuickStats.terminalEnergy, 'full')}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-lg border border-dashed border-border p-4 text-center text-muted-foreground">
                点击左侧房间任意瓦片查看建筑、creep、资源与倒计时明细；滚轮缩小或按 Esc 退回大地图。
              </div>
            </div>
          ) : tileObjects.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">
              该瓦片暂无游戏对象（{selectedTerrainLabel || '空地'}）
            </div>
          ) : (
            <div className="space-y-4">
              {tileObjects.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {tileObjects.map(obj => {
                    const oid = obj._id || `${obj.type}:${obj.x}:${obj.y}`;
                    const sum = summarizeRoomObject(obj, roomState?.users, roomState?.gameTime);
                    const isSelected = oid === (activeObject._id || `${activeObject.type}:${activeObject.x}:${activeObject.y}`);
                    return (
                      <button
                        key={oid}
                        type="button"
                        data-live-object-tab={obj.type}
                        onClick={() => setSelectedObjectId(oid)}
                        className={cn(
                          'rounded-md border px-2 py-1 text-[11px] transition-colors',
                          isSelected
                            ? 'border-amber-500/60 bg-amber-500/15 font-semibold text-foreground'
                            : 'border-border bg-muted/30 text-muted-foreground hover:bg-accent/50',
                        )}
                      >
                        {sum?.title}{sum?.subtitle ? ` · ${sum.subtitle}` : ''}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeSummary && (
                <div className="space-y-3" data-live-object-detail={activeSummary.type}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-foreground">{activeSummary.title}</div>
                      {activeSummary.subtitle && (
                        <div className="mt-0.5 font-mono text-xs text-muted-foreground">{activeSummary.subtitle}</div>
                      )}
                    </div>
                    {activeSummary.owner && (
                      <div className="flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2 py-0.5">
                        {badgeMap[activeSummary.owner] && (
                          <img
                            src={badgeMap[activeSummary.owner]}
                            alt={activeSummary.owner}
                            className="size-4 rounded-full"
                          />
                        )}
                        <span className="font-mono text-[11px]">{activeSummary.owner}</span>
                      </div>
                    )}
                  </div>

                  {activeSummary.hits && (
                    <div className="space-y-1">
                      <div className="flex justify-between font-mono text-[11px] tabular-nums">
                        <span className="text-muted-foreground">耐久 (Hits)</span>
                        <span>
                          {formatHits(activeSummary.hits.current)}
                          {activeSummary.hits.max ? ` / ${formatHits(activeSummary.hits.max)}` : ''}
                        </span>
                      </div>
                      {activeSummary.hits.max > 0 && (
                        <Progress
                          value={Math.min(100, (activeSummary.hits.current / activeSummary.hits.max) * 100)}
                          indicatorClassName="bg-emerald-500"
                        />
                      )}
                    </div>
                  )}

                  {activeSummary.energy && activeSummary.energy.capacity > 0 && (
                    <div className="space-y-1">
                      <div className="flex justify-between font-mono text-[11px] tabular-nums">
                        <span className="text-muted-foreground">能量</span>
                        <span>
                          {formatNumber(activeSummary.energy.current, 'full')} / {formatNumber(activeSummary.energy.capacity, 'full')}
                        </span>
                      </div>
                      <Progress
                        value={Math.min(100, (activeSummary.energy.current / activeSummary.energy.capacity) * 100)}
                        indicatorClassName="bg-amber-500"
                      />
                    </div>
                  )}

                  {activeSummary.body && (
                    <div className="space-y-1.5 rounded-lg border border-border bg-muted/25 p-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-foreground">身体部件 ({activeSummary.body.total})</span>
                        {activeSummary.body.damaged > 0 && (
                          <Badge variant="destructive">受损 {activeSummary.body.damaged}</Badge>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {activeSummary.body.summary}
                      </div>
                      {Object.keys(activeSummary.body.boosts).length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {Object.entries(activeSummary.body.boosts).map(([boost, count]) => {
                            const st = getResourceStyle(boost);
                            return (
                              <span key={boost} className={cn('rounded border px-1.5 py-0.5 font-mono text-[10px]', st.bg, st.text, st.border)}>
                                {boost} ×{count}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {activeSummary.timers.length > 0 && (
                    <div className="space-y-1 rounded-lg border border-border bg-muted/25 p-2.5">
                      {activeSummary.timers.map((t, idx) => (
                        <div key={idx} className="flex justify-between font-mono text-[11px] tabular-nums">
                          <span className="text-muted-foreground">{t.label}</span>
                          <span>{t.value}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeSummary.store.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-foreground">库存资源明细</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {activeSummary.store.map(({resource, amount}) => {
                          const st = getResourceStyle(resource);
                          return (
                            <div key={resource} className="flex items-center justify-between rounded border border-border bg-card px-2 py-1">
                              <span className={cn('rounded border px-1 font-mono text-[10px]', st.bg, st.text, st.border)}>
                                {resource}
                              </span>
                              <span className="font-mono text-[11px] tabular-nums">{formatNumber(amount, 'full')}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {activeSummary.details.length > 0 && (
                    <div className="divide-y divide-border/60 rounded-lg border border-border px-2.5">
                      {activeSummary.details.map((row, idx) => (
                        <div key={idx} className="flex items-baseline justify-between gap-3 py-1.5 text-[11px]">
                          <span className="shrink-0 text-muted-foreground">{row.label}</span>
                          <span className="truncate font-mono text-right text-foreground">{row.value}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </ScrollArea>
    </Card>
  );
}
