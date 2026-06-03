import { AlertTriangle } from 'lucide-react';

interface InlineErrorProps {
  message: string;
}

export default function InlineError({ message }: InlineErrorProps): JSX.Element {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
      <AlertTriangle className="mt-0.5 h-4 w-4 flex-none text-red-400" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
