import { ChevronLeft } from 'lucide-react'
import type { ComponentType } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CalculationTrainer } from '@/components/training/CalculationTrainer'
import { EndgameTrainer } from '@/components/training/EndgameTrainer'
import { MistakeReview } from '@/components/training/MistakeReview'
import { OpeningDrill } from '@/components/training/OpeningDrill'
import { TOUCH } from '@/components/layout/touch'
import { SECTIONS, type SectionId } from '@/components/training/sections'
import { TrainingHub } from '@/components/training/TrainingHub'
import { buttonClass, PageHeader } from '@/components/ui'

const VIEWS: Record<SectionId, ComponentType> = {
  calculation: CalculationTrainer,
  endgames: EndgameTrainer,
  openings: OpeningDrill,
  mistakes: MistakeReview,
}

export default function TrainingPage() {
  const [params] = useSearchParams()
  const id = params.get('section')
  if (!id || !Object.hasOwn(SECTIONS, id)) return <TrainingHub />
  const { title, intro } = SECTIONS[id as SectionId]
  const View = VIEWS[id as SectionId]
  return (
    <>
      <PageHeader
        title={title}
        intro={intro}
        actions={
          <div className={TOUCH}>
            <Link to="/training" className={buttonClass('secondary')}>
              <ChevronLeft size={16} aria-hidden />
              All training
            </Link>
          </div>
        }
      />
      <View />
    </>
  )
}
