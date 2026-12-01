import { Badge } from './badge'
import { Divider } from './divider'

export function Stat({ title, value, badge, badgeColor = 'zinc', meta, footer, onClick, className = '' }) {
  const interactive = typeof onClick === 'function'
  const Wrapper = interactive ? 'button' : 'div'

  return (
    <Wrapper
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      className={[
        'group flex w-full flex-col text-left',
        interactive ? 'cursor-pointer rounded-lg transition-colors hover:bg-zinc-950/2.5 dark:hover:bg-white/2.5' : '',
        className,
      ].join(' ')}
    >
      <Divider />
      <div className="mt-4 flex items-center justify-between gap-2 text-sm/6 font-medium text-zinc-500 dark:text-zinc-400">
        <span className="flex items-center gap-1.5 truncate">{title}</span>
        {badge ? <Badge color={badgeColor}>{badge}</Badge> : null}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <div className="text-2xl/8 font-semibold tracking-tight text-zinc-950 tabular-nums dark:text-white">
          {value}
        </div>
        {meta ? (
          <div className="text-xs/5 font-medium text-zinc-500 tabular-nums dark:text-zinc-400">
            {meta}
          </div>
        ) : null}
      </div>
      {footer ? (
        <div className="mt-2.5 text-xs/5 text-zinc-500 dark:text-zinc-400">
          {footer}
        </div>
      ) : null}
    </Wrapper>
  )
}
