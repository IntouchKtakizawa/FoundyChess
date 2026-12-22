import { Link } from 'react-router'
import { buttonClass } from '@/components/ui'
import { PLAN_METHOD, type MissingData, type Recommendation } from '@/features/training/recommend'
import { cx } from '@/utils'

const textLink = 'font-medium text-accent-text underline underline-offset-4 pointer-coarse:inline-flex pointer-coarse:min-h-[44px] pointer-coarse:items-center'

/** One finding: what, how often, where to see it, what to do, and which number should change. */
export function PlanItem({ item, rank, lead, narrow }: { item: Recommendation; rank?: number; lead?: boolean; /** One column, for a side panel. */ narrow?: boolean }) {
  return (
    <div className={cx('grid gap-x-6 gap-y-3 px-4 py-3.5', !narrow && 'md:grid-cols-[minmax(0,1fr)_13rem]')}>
      <div className="min-w-0">
        <h3 className="flex items-baseline gap-2.5 text-[0.9375rem] font-semibold">
          {rank !== undefined && <span className="stat-num w-3 shrink-0 text-sm text-muted">{rank}</span>}
          {item.finding}
        </h3>
        <div className={cx('mt-1 space-y-1 text-[0.8125rem] text-muted', rank !== undefined && 'md:pl-[1.375rem]')}>
          <p className="text-text">{item.evidence}</p>
          <p>{item.why}</p>
          <p>
            <span className="font-medium text-text">Progress: </span>
            {item.measure}
          </p>
          {item.examples.length > 0 && (
            <p className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
              <span>See</span>
              {item.examples.map((link) => (
                <Link key={link.to} to={link.to} className={textLink}>
                  {link.label}
                </Link>
              ))}
            </p>
          )}
        </div>
      </div>
      <div className={cx('flex flex-wrap items-center gap-x-4 gap-y-1.5', !narrow && 'md:flex-col md:flex-nowrap md:items-stretch md:gap-y-1 md:text-center')}>
        <Link to={item.task.to} className={buttonClass(lead ? 'primary' : 'secondary', 'md')}>
          {item.task.label}
        </Link>
        <p className="text-[0.8125rem] text-muted">{item.task.detail}</p>
        {item.also && (
          <Link to={item.also.to} className={cx(textLink, 'text-[0.8125rem] pointer-coarse:justify-center')}>
            {item.also.label}
          </Link>
        )}
      </div>
    </div>
  )
}

/** What cannot be said yet, how far along it is, and where to go for the rest. */
export function MissingList({ missing }: { missing: MissingData[] }) {
  return (
    <ul className="divide-y divide-line" data-testid="plan-missing">
      {missing.map((item) => (
        <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-[0.8125rem]">
          <span className="min-w-0 flex-1 basis-56 text-muted">
            <Link to={item.to} className={cx(textLink, 'mr-2 text-sm')}>
              {item.need}
            </Link>
            {item.reason}
          </span>
          <span className="text-muted tabular-nums">
            {item.have} of {item.goal}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function PlanMethod() {
  return (
    <details className="border-t border-line px-4 py-2.5 text-[0.8125rem] text-muted">
      <summary className="cursor-pointer font-medium pointer-coarse:min-h-[44px] pointer-coarse:py-3">How the plan is worked out</summary>
      <div className="mt-2 max-w-prose space-y-2 pb-1">
        {PLAN_METHOD.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>
    </details>
  )
}
