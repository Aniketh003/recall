function SkeletonNavbar() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="skeleton h-7 w-7 rounded-lg" />
          <div className="skeleton h-5 w-16 rounded-md" />
          <div className="skeleton hidden h-5 w-20 rounded-full sm:block" />
        </div>
        <div className="flex items-center gap-2">
          <div className="skeleton h-8 w-8 rounded-lg sm:w-20" />
          <div className="skeleton h-8 w-8 rounded-lg sm:w-20" />
          <div className="skeleton h-8 w-8 rounded-lg" />
        </div>
      </div>
    </header>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-bg text-ink">
      <SkeletonNavbar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {/* Hero */}
        <div className="flex flex-col justify-between gap-6 border-b border-border pb-8 lg:flex-row lg:items-end">
          <div className="space-y-3">
            <div className="skeleton h-3 w-40 rounded" />
            <div className="skeleton h-10 w-64 rounded-lg sm:h-12 sm:w-80" />
            <div className="skeleton h-4 w-full max-w-md rounded" />
          </div>
          <div className="skeleton h-28 w-full rounded-2xl sm:w-[310px]" />
        </div>

        {/* Toolbar */}
        <div className="mt-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="skeleton h-10 w-full rounded-xl sm:max-w-sm" />
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <div className="skeleton h-9 w-full rounded-xl sm:w-24" />
            <div className="skeleton h-9 w-full rounded-xl sm:w-24" />
            <div className="skeleton h-9 w-full rounded-xl sm:w-28" />
            <div className="skeleton h-9 w-full rounded-xl sm:w-24" />
          </div>
        </div>

        {/* Deck Cards */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="skeleton h-6 w-40 rounded-md" />
                  <div className="skeleton h-5 w-14 rounded-full" />
                </div>
                <div className="skeleton mt-3 h-3 w-full rounded" />
                <div className="skeleton mt-2 h-3 w-2/3 rounded" />
              </div>
              <div className="mt-6 space-y-3">
                <div className="skeleton h-1.5 w-full rounded-full" />
                <div className="flex gap-2">
                  <div className="skeleton h-9 flex-1 rounded-xl" />
                  <div className="skeleton h-9 w-20 rounded-xl" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export function DeckDetailSkeleton() {
  return (
    <div className="min-h-screen bg-bg text-ink">
      <SkeletonNavbar />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-5 border-b border-border pb-6 lg:flex-row lg:items-end">
          <div className="space-y-2.5">
            <div className="skeleton h-3 w-20 rounded" />
            <div className="skeleton h-9 w-56 rounded-lg" />
            <div className="skeleton h-4 w-72 rounded" />
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="skeleton h-9 w-28 rounded-xl" />
            <div className="skeleton h-9 w-24 rounded-xl" />
            <div className="skeleton h-9 w-20 rounded-xl" />
            <div className="skeleton h-9 w-24 rounded-xl" />
          </div>
        </div>

        {/* QuickAdd Skeleton */}
        <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
          <div className="skeleton h-3 w-28 rounded" />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="skeleton h-24 rounded-xl" />
            <div className="skeleton h-24 rounded-xl" />
          </div>
        </div>

        {/* Card Rows */}
        <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 gap-4 p-4 md:grid-cols-[1fr_1fr_auto]"
            >
              <div className="space-y-2">
                <div className="skeleton h-2.5 w-12 rounded" />
                <div className="skeleton h-4 w-4/5 rounded" />
              </div>
              <div className="space-y-2">
                <div className="skeleton h-2.5 w-12 rounded" />
                <div className="skeleton h-4 w-3/4 rounded" />
              </div>
              <div className="skeleton h-5 w-16 rounded-full" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export function StudySessionSkeleton() {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-bg text-ink">
      <div className="h-1 w-full bg-surface-elevated">
        <div className="skeleton h-full w-1/3" />
      </div>

      <header className="mx-auto flex w-full max-w-4xl items-center justify-between gap-2 px-3 py-3 sm:px-6 sm:py-4">
        <div className="skeleton h-6 w-36 rounded-lg" />
        <div className="flex items-center gap-1.5">
          <div className="skeleton h-7 w-14 rounded-lg" />
          <div className="skeleton h-8 w-8 rounded-lg" />
          <div className="skeleton h-8 w-8 rounded-lg" />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-3 py-2 sm:px-6 sm:py-4">
        <div className="flex h-[calc(100dvh-13.5rem)] min-h-[340px] max-h-[600px] w-full flex-col justify-between rounded-3xl border border-border bg-surface p-6 shadow-xl sm:h-[460px] sm:p-8">
          <div className="flex items-center justify-between border-b border-border/60 pb-3">
            <div className="skeleton h-3 w-14 rounded" />
            <div className="skeleton h-5 w-24 rounded-full" />
          </div>
          <div className="mx-auto w-full max-w-md space-y-3">
            <div className="skeleton mx-auto h-6 w-5/6 rounded-lg" />
            <div className="skeleton mx-auto h-6 w-2/3 rounded-lg" />
          </div>
          <div className="skeleton mx-auto h-3 w-40 rounded" />
        </div>
      </main>

      <footer className="border-t border-border bg-bg/92 px-3 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] sm:px-4">
        <div className="mx-auto max-w-2xl">
          <div className="skeleton h-[52px] w-full rounded-2xl" />
        </div>
      </footer>
    </div>
  );
}
