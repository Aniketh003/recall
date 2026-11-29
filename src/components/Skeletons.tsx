function SkeletonShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-bg text-ink lg:flex">
      {/* Desktop Sidebar Skeleton */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-border lg:bg-surface/60">
        <div className="flex h-14 items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <div className="skeleton h-7 w-7 rounded-lg" />
            <div className="skeleton h-5 w-16 rounded-md" />
          </div>
          <div className="skeleton h-5 w-10 rounded-full" />
        </div>
        <div className="px-3 pb-3">
          <div className="skeleton h-8 w-full rounded-lg" />
        </div>
        <div className="space-y-1.5 px-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="skeleton h-8 w-full rounded-lg" />
          ))}
        </div>
        <div className="mt-6 space-y-2 border-t border-border/80 px-3 pt-4">
          <div className="skeleton h-3 w-20 rounded" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-7 w-full rounded-lg" />
          ))}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header Skeleton */}
        <header className="flex h-14 items-center justify-between border-b border-border bg-bg/90 px-4 lg:hidden">
          <div className="flex items-center gap-2.5">
            <div className="skeleton h-7 w-7 rounded-lg" />
            <div className="skeleton h-5 w-16 rounded-md" />
          </div>
          <div className="flex items-center gap-1.5">
            <div className="skeleton h-9 w-9 rounded-lg" />
            <div className="skeleton h-9 w-9 rounded-lg" />
          </div>
        </header>

        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <SkeletonShell>
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        <div className="flex flex-col justify-between gap-5 border-b border-border pb-7 lg:flex-row lg:items-end">
          <div className="space-y-3">
            <div className="skeleton h-3 w-44 rounded" />
            <div className="skeleton h-11 w-64 rounded-lg sm:w-80" />
            <div className="skeleton h-4 w-full max-w-md rounded" />
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="skeleton h-10 w-36 rounded-lg" />
            <div className="skeleton h-10 w-24 rounded-lg" />
            <div className="skeleton h-10 w-24 rounded-lg" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="skeleton h-32 rounded-xl" />
          <div className="skeleton h-32 rounded-xl" />
          <div className="skeleton h-32 rounded-xl" />
        </div>

        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div className="flex gap-2.5">
            <div className="skeleton h-9 w-56 rounded-lg" />
            <div className="skeleton h-9 w-52 rounded-lg" />
          </div>
          <div className="skeleton h-9 w-40 rounded-lg" />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5"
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
                  <div className="skeleton h-9 flex-1 rounded-lg" />
                  <div className="skeleton h-9 w-20 rounded-lg" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </SkeletonShell>
  );
}

export function DeckDetailSkeleton() {
  return (
    <SkeletonShell>
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        <div className="space-y-4 border-b border-border pb-6">
          <div className="skeleton h-3 w-36 rounded" />
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div className="space-y-2.5">
              <div className="skeleton h-9 w-60 rounded-lg" />
              <div className="skeleton h-4 w-72 rounded" />
              <div className="skeleton h-3 w-64 rounded" />
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="skeleton h-9 w-28 rounded-lg" />
              <div className="skeleton h-9 w-24 rounded-lg" />
              <div className="skeleton h-9 w-20 rounded-lg" />
              <div className="skeleton h-9 w-24 rounded-lg" />
            </div>
          </div>
        </div>

        <div className="skeleton h-12 w-full rounded-xl" />

        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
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
    </SkeletonShell>
  );
}

export function SettingsSkeleton() {
  return (
    <SkeletonShell>
      <main className="mx-auto max-w-4xl space-y-8 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        <div className="space-y-3 border-b border-border pb-6">
          <div className="skeleton h-3 w-32 rounded" />
          <div className="skeleton h-10 w-64 rounded-lg" />
          <div className="skeleton h-4 w-80 rounded" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="skeleton h-28 rounded-xl" />
          <div className="skeleton h-28 rounded-xl" />
          <div className="skeleton h-28 rounded-xl" />
        </div>
        <div className="skeleton h-72 rounded-xl" />
      </main>
    </SkeletonShell>
  );
}

export function StudySessionSkeleton() {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-bg text-ink">
      <div className="h-[3px] w-full bg-surface-elevated">
        <div className="skeleton h-full w-1/3" />
      </div>

      <header className="mx-auto flex w-full max-w-4xl items-center justify-between gap-2 px-3 py-3 sm:px-6 sm:py-4">
        <div className="skeleton h-6 w-36 rounded-lg" />
        <div className="flex items-center gap-1.5">
          <div className="skeleton h-7 w-20 rounded-lg" />
          <div className="skeleton h-8 w-8 rounded-lg" />
          <div className="skeleton h-8 w-8 rounded-lg" />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-3 py-2 sm:px-6 sm:py-4">
        <div className="mx-auto flex h-[calc(100dvh-14.5rem)] min-h-[340px] max-h-[560px] w-full max-w-[740px] flex-col justify-between rounded-2xl border border-border bg-surface p-6 shadow-xl sm:h-[490px] sm:p-8">
          <div className="flex items-center justify-between border-b border-border/60 pb-3">
            <div className="skeleton h-3 w-16 rounded" />
            <div className="skeleton h-5 w-24 rounded-full" />
          </div>
          <div className="mx-auto w-full max-w-md space-y-3">
            <div className="skeleton mx-auto h-6 w-5/6 rounded-lg" />
            <div className="skeleton mx-auto h-6 w-2/3 rounded-lg" />
          </div>
          <div className="skeleton mx-auto h-3 w-44 rounded" />
        </div>
      </main>

      <footer className="border-t border-border bg-bg/92 px-3 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] sm:px-6">
        <div className="mx-auto max-w-[740px]">
          <div className="skeleton h-[52px] w-full rounded-xl" />
        </div>
      </footer>
    </div>
  );
}
