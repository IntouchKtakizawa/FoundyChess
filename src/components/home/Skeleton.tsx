import { Skeleton } from '@/components/ui'

const Lines = ({ rows }: { rows: number }) => (
  <div className="panel divide-y divide-line">
    <div className="px-4 py-3">
      <Skeleton className="h-4 w-36" />
    </div>
    {Array.from({ length: rows }, (_, row) => (
      <div key={row} className="flex items-center justify-between gap-6 px-4 py-2.5">
        <Skeleton className="h-3.5 w-2/5" />
        <Skeleton className="h-3.5 w-1/5" />
        <Skeleton className="h-3.5 w-10" />
      </div>
    ))}
  </div>
)

/** The first screen of Home while stored data is read. */
export function HomeSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading your overview</span>
      <Skeleton className="h-10 w-48" />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Lines rows={4} />
          <Lines rows={8} />
        </div>
        <div className="space-y-4">
          <Lines rows={5} />
          <Lines rows={3} />
        </div>
      </div>
    </div>
  )
}
