import { Bookmark, FolderPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n-context';

interface SaveFolderDialogProps {
  open: boolean;
  folders: string[];
  onSelect: (folder: string) => void;
  onClose: () => void;
}

export default function SaveFolderDialog({ open, folders, onSelect, onClose }: SaveFolderDialogProps): JSX.Element | null {
  const { locale, t } = useI18n();
  const isZh = locale === 'zh';
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showNew && inputRef.current) inputRef.current.focus();
  }, [showNew]);

  useEffect(() => {
    if (!open) { setShowNew(false); setNewName(''); }
  }, [open]);

  if (!open) return null;

  const handleConfirm = (): void => {
    const folder = showNew ? newName.trim() : '';
    if (!folder) return;
    onSelect(folder);
  };

  return (
    <div className="absolute bottom-full left-0 z-30 mb-2 w-64 overflow-hidden rounded-lg border border-[var(--oc-border)] bg-[var(--oc-surface)] shadow-2xl shadow-black/20">
      <div className="px-3 py-2.5 text-xs font-semibold text-[var(--oc-muted-strong)]">
        {isZh ? '收藏到文件夹' : 'Save to folder'}
      </div>

      <div className="max-h-40 overflow-y-auto px-1.5 pb-1">
        {folders.map((folder) => (
          <button
            key={folder}
            type="button"
            onClick={(): void => onSelect(folder)}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-[var(--oc-text)] transition hover:bg-[var(--oc-surface-muted)]"
          >
            <Bookmark className="h-3.5 w-3.5 text-[var(--oc-accent)]" aria-hidden="true" />
            {folder}
          </button>
        ))}
      </div>

      {!showNew ? (
        <button
          type="button"
          onClick={(): void => setShowNew(true)}
          className="flex w-full items-center gap-2 border-t border-[var(--oc-border)] px-3 py-2.5 text-sm text-[var(--oc-accent-strong)] transition hover:bg-[var(--oc-surface-muted)]"
        >
          <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
          {isZh ? '新建文件夹' : 'New folder'}
        </button>
      ) : (
        <div className="border-t border-[var(--oc-border)] px-3 py-2.5">
          <input
            ref={inputRef}
            type="text"
            value={newName}
            onChange={(e): void => setNewName(e.target.value)}
            onKeyDown={(e): void => { if (e.key === 'Enter') handleConfirm(); if (e.key === 'Escape') onClose(); }}
            placeholder={isZh ? '文件夹名称...' : 'Folder name...'}
            className="w-full rounded-md border border-[var(--oc-border)] bg-[var(--oc-surface-muted)] px-3 py-1.5 text-sm text-[var(--oc-text)] placeholder-[var(--oc-muted)] focus:border-[var(--oc-accent)] focus:outline-none"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={(): void => { setShowNew(false); setNewName(''); }}
              className="rounded-md px-2.5 py-1 text-xs text-[var(--oc-muted-strong)] hover:bg-[var(--oc-surface-muted)]"
            >
              {isZh ? '取消' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!newName.trim()}
              className="rounded-md bg-[var(--oc-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--oc-accent-strong)] disabled:opacity-40"
            >
              {isZh ? '确定' : 'OK'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
