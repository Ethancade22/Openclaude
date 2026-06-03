interface StatCardProps {
  label: string;
  value: string | number;
  icon?: string;
  trend?: 'up' | 'down' | 'flat';
  color?: 'blue' | 'purple' | 'green' | 'amber' | 'cyan' | 'red';
}

const colorClasses: Record<NonNullable<StatCardProps['color']>, string> = {
  blue: 'border-l-blue-500 text-blue-700 dark:text-blue-300',
  purple: 'border-l-purple-500 text-purple-700 dark:text-purple-300',
  green: 'border-l-green-500 text-green-700 dark:text-green-300',
  amber: 'border-l-amber-500 text-amber-700 dark:text-amber-300',
  cyan: 'border-l-cyan-500 text-cyan-700 dark:text-cyan-300',
  red: 'border-l-red-500 text-red-700 dark:text-red-300',
};

const trendLabels = {
  up: 'up',
  down: 'down',
  flat: 'flat',
};

export default function StatCard({
  label,
  value,
  icon,
  trend,
  color = 'blue',
}: StatCardProps): JSX.Element {
  const valueText = String(value);
  const valueSize = valueText.length > 10 ? 'text-sm leading-5' : 'text-2xl';

  return (
    <article className={`rounded-lg border border-[var(--oc-border)] border-l-4 bg-[var(--oc-surface)] p-4 shadow-[var(--oc-shadow)] transition hover:border-[var(--oc-border-strong)] ${colorClasses[color]}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className={`${valueSize} break-words font-semibold tabular-nums text-[var(--oc-text)]`}>{value}</div>
          <div className="mt-1 text-xs text-[var(--oc-muted)]">{label}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {trend && <span className="rounded-full bg-[var(--oc-surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold uppercase">{trendLabels[trend]}</span>}
          {icon && <span className="text-lg opacity-80">{icon}</span>}
        </div>
      </div>
    </article>
  );
}
