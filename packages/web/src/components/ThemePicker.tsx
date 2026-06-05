import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n-context';
import { ACCENT_PALETTES, ACCENT_THEMES, type AccentTheme } from '../themes';

interface ThemePickerProps {
  value: AccentTheme;
  onChange: (theme: AccentTheme) => void;
}

export default function ThemePicker({ value, onChange }: ThemePickerProps): JSX.Element {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent): void {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent): void {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={(): void => setOpen(!open)}
        aria-label={t('theme.pick')}
        title={t('theme.pick')}
        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] transition hover:bg-[var(--oc-surface-strong)]"
      >
        <span
          className="block h-4 w-4 rounded-full border-2 border-white/30"
          style={{ backgroundColor: ACCENT_PALETTES[value].dot }}
        />
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-2 flex gap-2 rounded-xl border border-[var(--oc-border)] bg-[var(--oc-surface)] p-3 shadow-lg animate-fade-in z-50"
          role="listbox"
          aria-label={t('theme.pick')}
        >
          {ACCENT_THEMES.map((id) => {
            const palette = ACCENT_PALETTES[id];
            const isSelected = id === value;
            const label = t(`theme.${id}` as 'theme.classic');
            return (
              <button
                key={id}
                type="button"
                role="option"
                aria-selected={isSelected}
                aria-label={label}
                title={label}
                onClick={(): void => {
                  onChange(id);
                  setOpen(false);
                }}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition ${
                  isSelected
                    ? 'ring-2 ring-[var(--oc-accent)] ring-offset-2 ring-offset-[var(--oc-surface)]'
                    : 'hover:scale-110'
                }`}
              >
                <span
                  className="block h-5 w-5 rounded-full"
                  style={{ backgroundColor: palette.dot }}
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
