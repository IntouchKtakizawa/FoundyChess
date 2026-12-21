import { Card } from '@/components/ui'
import type { OpeningBook } from '@/features/openings/book'
import { GroupTable, NotEnough } from './common'
import type { Data } from './model'
import { OpeningCards } from './OpeningCards'

export function OpeningsTab({ data, book }: { data: Data; book: OpeningBook | null }) {
  return (
    <>
      <Card title="Openings you play most" eyebrow="Cover art is where the theory ended">
        <OpeningCards games={data.own} book={book} limit={12} />
      </Card>
      <Card title="All openings" eyebrow="Ranked by games played">
        {data.openings.length ? <GroupTable rows={data.openings} first="Opening" limit={10} /> : <NotEnough>No games with a recognized opening in this selection.</NotEnough>}
      </Card>
    </>
  )
}
