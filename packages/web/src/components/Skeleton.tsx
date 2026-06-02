interface SkeletonProps {
  rows?: number;
}

export default function Skeleton({ rows = 3 }: SkeletonProps): JSX.Element {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="rounded-lg border border-gray-800 bg-gray-900/80 p-4">
          <div className="h-4 w-2/3 rounded bg-gray-800 animate-pulse" />
          <div className="mt-4 h-3 w-full rounded bg-gray-800/80 animate-pulse" />
          <div className="mt-2 h-3 w-5/6 rounded bg-gray-800/60 animate-pulse" />
        </div>
      ))}
    </div>
  );
}
