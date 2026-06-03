import { Loader2, Send, Terminal } from 'lucide-react';
import { useState } from 'react';
import type { CommandExecutionResult } from '@openclaude/shared';
import { useI18n } from '../i18n-context';

interface SlashCommandBarProps {
  loading: boolean;
  result: CommandExecutionResult | null;
  onSubmit: (command: string) => Promise<void> | void;
}

export default function SlashCommandBar({
  loading,
  result,
  onSubmit,
}: SlashCommandBarProps): JSX.Element {
  const { t } = useI18n();
  const [value, setValue] = useState('');

  return (
    <div className="grid gap-2">
      <form
        className="flex items-center gap-2 rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface)] px-2 py-2 shadow-[var(--oc-shadow)]"
        onSubmit={(event): void => {
          event.preventDefault();
          const command = value.trim();
          if (!command) return;
          void onSubmit(command);
          setValue('');
        }}
      >
        <Terminal className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
        <input
          value={value}
          onChange={(event): void => setValue(event.target.value)}
          placeholder={t('command.placeholder')}
          aria-label={t('command.label')}
          className="min-w-0 flex-1 bg-transparent text-sm text-[var(--oc-text)] outline-none placeholder:text-[var(--oc-muted)]"
        />
        <button
          type="submit"
          disabled={loading || value.trim().length === 0}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-cyan-500/30 bg-cyan-500/10 text-cyan-700 transition hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:text-cyan-100"
          aria-label={t('command.submit')}
          title={t('command.submit')}
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
        </button>
      </form>

      {result && (
        <div className={`rounded-md border px-3 py-2 text-xs animate-fade-in ${
          result.status === 'error'
            ? 'border-red-500/30 bg-red-50 text-red-800 dark:bg-red-950/30 dark:text-red-100'
            : result.status === 'success'
              ? 'border-green-500/30 bg-green-50 text-green-800 dark:bg-green-950/30 dark:text-green-100'
              : 'border-cyan-500/30 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/30 dark:text-cyan-100'
        }`}>
          <div className="font-medium">{result.message}</div>
          {result.details && result.details.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1.5 text-[var(--oc-text-soft)]">
              {result.details.map((detail) => (
                <span key={detail} className="rounded border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-2 py-0.5">
                  {detail}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
