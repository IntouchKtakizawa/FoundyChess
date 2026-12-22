import { ArrowRight, Import, ScanSearch } from 'lucide-react'
import { Link } from 'react-router'
import { buttonClass, Hero, IconTile } from '@/components/ui'
import { Avatar, PlatformBadge } from '@/components/ui/Avatar'
import type { GameSource } from '@/types'
import { plural } from '@/utils'
import type { Step } from './types'

export function HomeHero({ name, source, firstName, unreviewed, action }: { name: string | null; source: GameSource | null; firstName?: string; unreviewed: number; action: Step }) {
  return (
    <Hero className="returning">
      <div className="returning-content">
        <div className="flex items-center gap-2.5">
          {name && <Avatar name={name} size={28} />}
          <p className="eyebrow text-accent-text">{name ?? 'Your training'}</p>
          {source && <PlatformBadge source={source} />}
        </div>
        <h1 className="display mt-2 text-[1.75rem] sm:text-[2.25rem]">{`Welcome back${firstName ? `, ${firstName}` : ''}`}</h1>
        <p className="mt-1.5 max-w-prose text-muted">{unreviewed ? `${plural(unreviewed, 'game')} of yours ${unreviewed === 1 ? 'is' : 'are'} waiting for a review.` : 'Your reviews are up to date.'}</p>
        <div className="panel-well mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 p-3 pr-4">
          <IconTile icon={action.icon} hue={action.hue} size="lg" solid />
          <div className="min-w-0 flex-1 basis-48">
            <p className="eyebrow">Next best move</p>
            <p className="display text-lg leading-tight">{action.title}</p>
            <p className="text-[0.8125rem] text-muted">
              {action.note}{action.minutes ? ` · about ${action.minutes} min` : ''}
            </p>
          </div>
          <Link to={action.to} className={buttonClass('primary', 'lg')}>
            Start
            <ArrowRight size={18} aria-hidden />
          </Link>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link to="/import" className={buttonClass('ghost')}>
            <Import size={16} aria-hidden />
            Import games
          </Link>
          <Link to="/analysis" className={buttonClass('ghost')}>
            <ScanSearch size={16} aria-hidden />
            Quick analysis
          </Link>
        </div>
      </div>
    </Hero>
  )
}
