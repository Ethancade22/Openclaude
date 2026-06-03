interface SkeletonProps {
  rows?: number;
}

export default function Skeleton({ rows = 3 }: SkeletonProps): JSX.Element {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface)] p-4">
          <div className="h-4 w-2/3 animate-pulse rounded bg-[var(--oc-border)]" />
          <div className="mt-4 h-3 w-full animate-pulse rounded bg-[var(--oc-border)] opacity-80" />
          <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-[var(--oc-border)] opacity-60" />
        </div>
      ))}
    </div>
  );
}
