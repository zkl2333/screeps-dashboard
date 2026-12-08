import {createContext, useContext, useId, useMemo} from 'react';
import * as RechartsPrimitive from 'recharts';
import {cn} from '@/lib/utils';

const THEMES = {light: '', dark: '.dark'};
const ChartContext = createContext(null);

export function useChart() {
  const ctx = useContext(ChartContext);
  if (!ctx) {
    throw new Error('useChart must be used within a <ChartContainer />');
  }
  return ctx;
}

export function ChartStyle({id, config}) {
  const colorConfig = Object.entries(config || {}).filter(
    ([, item]) => item?.theme || item?.color,
  );
  if (!colorConfig.length) return null;

  const css = Object.entries(THEMES)
    .map(([theme, prefix]) => {
      const vars = colorConfig
        .map(([key, itemConfig]) => {
          const color = itemConfig.theme?.[theme] || itemConfig.color;
          return color ? `  --color-${key}: ${color};` : null;
        })
        .filter(Boolean)
        .join('\n');
      return `${prefix} [data-chart=${id}] {\n${vars}\n}`;
    })
    .join('\n');

  return <style dangerouslySetInnerHTML={{__html: css}} />;
}

export function ChartContainer({id, className, children, config = {}, ...props}) {
  const uniqueId = useId();
  const chartId = `chart-${id || uniqueId.replace(/:/g, '')}`;
  const value = useMemo(() => ({config}), [config]);

  return (
    <ChartContext.Provider value={value}>
      <div
        data-slot="chart"
        data-chart={chartId}
        className={cn(
          "[&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-reference-line_[stroke='#ccc']]:stroke-border flex justify-center text-xs [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-hidden [&_.recharts-sector]:outline-hidden [&_.recharts-surface]:outline-hidden",
          className,
        )}
        {...props}
      >
        <ChartStyle id={chartId} config={config} />
        <RechartsPrimitive.ResponsiveContainer width="100%" height="100%">
          {children}
        </RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
}

export const ChartTooltip = RechartsPrimitive.Tooltip;
export const ChartLegend = RechartsPrimitive.Legend;

export function ChartTooltipContent({
  active,
  payload,
  className,
  indicator = 'dot',
  hideLabel = false,
  label,
  labelFormatter,
  formatter,
  color,
  nameKey,
  labelKey,
}) {
  const {config} = useChart();
  if (!active || !payload?.length) return null;

  const tooltipLabel = (() => {
    if (hideLabel || !payload.length) return null;
    const item = payload[0];
    const key = String(labelKey || item?.dataKey || item?.name || 'value');
    const itemConfig = config[key];
    const raw =
      !labelKey && typeof label === 'string'
        ? itemConfig?.label || label
        : itemConfig?.label || item?.name || label;
    if (labelFormatter) {
      return <div className="font-medium text-foreground">{labelFormatter(raw, payload)}</div>;
    }
    return raw ? <div className="font-medium text-foreground">{raw}</div> : null;
  })();

  return (
    <div
      className={cn(
        'border-border/60 bg-popover text-popover-foreground grid min-w-[9rem] items-start gap-1.5 rounded-lg border px-2.5 py-2 text-xs shadow-md',
        className,
      )}
    >
      {tooltipLabel}
      <div className="grid gap-1">
        {payload.map((item, idx) => {
          const key = String(nameKey || item.name || item.dataKey || 'value');
          const itemConfig = config[key];
          const indicatorColor = color || item.payload?.fill || item.color;
          const displayVal = formatter ? formatter(item.value, item.name, item, idx, item.payload) : item.value;

          return (
            <div key={`${key}-${idx}`} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                {indicator === 'dot' && (
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{backgroundColor: indicatorColor}}
                  />
                )}
                {indicator === 'line' && (
                  <span
                    className="h-0.5 w-3 shrink-0 rounded-full"
                    style={{backgroundColor: indicatorColor}}
                  />
                )}
                <span>{itemConfig?.label || item.name}</span>
              </span>
              {displayVal !== undefined && displayVal !== null && (
                <span className="font-mono font-medium text-foreground tabular-nums">
                  {Array.isArray(displayVal) ? displayVal[0] : displayVal}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ChartLegendContent({className, payload, verticalAlign = 'bottom', nameKey}) {
  const {config} = useChart();
  if (!payload?.length) return null;

  return (
    <div
      className={cn(
        'flex items-center justify-center gap-4 text-xs',
        verticalAlign === 'top' ? 'pb-2' : 'pt-2',
        className,
      )}
    >
      {payload.map(item => {
        const key = String(nameKey || item.dataKey || 'value');
        const itemConfig = config[key];
        return (
          <div key={item.value} className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2 shrink-0 rounded-[2px]"
              style={{backgroundColor: item.color}}
            />
            <span>{itemConfig?.label || item.value}</span>
          </div>
        );
      })}
    </div>
  );
}
