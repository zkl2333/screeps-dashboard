import clsx from 'clsx'

export function Progress({ value = 0, className, barClassName }) {
  const safe = Math.max(0, Math.min(100, Number(value) || 0))
  return (
    <div
      className={clsx(
        'h-1.5 w-full overflow-hidden rounded-full bg-zinc-950/10 dark:bg-white/10',
        className,
      )}
    >
      <div
        className={clsx(
          'h-full rounded-full bg-sky-500 transition-[width] duration-300',
          barClassName,
        )}
        style={{ width: `${safe}%` }}
      />
    </div>
  )
}
