'use client';
import { useState } from 'react';

const input = 'w-full rounded-xl border border-navy/15 bg-white px-3.5 py-2.5 text-sm text-navy outline-none transition focus:border-navy-2 focus:ring-4 focus:ring-sky/30 disabled:bg-slate-50';

/** Toggle between File upload (max 10 MB) and Link URL inside standard HTML forms. */
export function AttachmentToggle({
  disabled,
  allowFile = true,
  accept = '.pdf,.ppt,.pptx,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp,.zip',
  fileHint = 'Maksimal 10 MB.',
  linkPlaceholder = 'https://... atau tautan YouTube',
  defaultKind = 'none',
  required = false,
  kindFieldName,
  linkFieldName = 'link',
  defaultUrl = '',
}: {
  disabled?: boolean;
  allowFile?: boolean;
  accept?: string;
  fileHint?: string;
  linkPlaceholder?: string;
  defaultKind?: 'none' | 'file' | 'link';
  required?: boolean;
  kindFieldName?: string;
  linkFieldName?: string;
  defaultUrl?: string;
}) {
  const [kind, setKind] = useState<'none' | 'file' | 'link'>(allowFile ? defaultKind : (defaultKind === 'file' ? 'link' : defaultKind));

  return (
    <div className="space-y-2.5">
      {kindFieldName && <input type="hidden" name={kindFieldName} value={kind === 'none' ? 'link' : kind} />}
      <div className="flex flex-wrap gap-2 text-xs font-bold">
        {!required && (
          <button type="button" disabled={disabled} onClick={() => setKind('none')}
            className={`rounded-full px-3 py-1.5 transition ${kind === 'none' ? 'bg-navy text-white' : 'bg-sky-light text-navy-2 hover:bg-sky/40'}`}>
            Tanpa lampiran
          </button>
        )}
        {allowFile && (
          <button type="button" disabled={disabled} onClick={() => setKind('file')}
            className={`rounded-full px-3 py-1.5 transition ${kind === 'file' ? 'bg-navy text-white' : 'bg-sky-light text-navy-2 hover:bg-sky/40'}`}>
            📎 Unggah file
          </button>
        )}
        <button type="button" disabled={disabled} onClick={() => setKind('link')}
          className={`rounded-full px-3 py-1.5 transition ${kind === 'link' ? 'bg-navy text-white' : 'bg-sky-light text-navy-2 hover:bg-sky/40'}`}>
          🔗 Tautan / YouTube
        </button>
      </div>

      {kind === 'file' && allowFile && (
        <div>
          <input type="file" name="file" accept={accept} required={required} disabled={disabled}
            className="block w-full rounded-xl border border-dashed border-navy/25 bg-sky-light/30 px-3 py-2.5 text-sm text-navy file:mr-3 file:rounded-lg file:border-0 file:bg-navy file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white hover:file:bg-navy-2" />
          <p className="mt-1 text-xs text-navy-2/70">{fileHint}</p>
        </div>
      )}

      {kind === 'link' && (
        <div>
          <input type="url" name={linkFieldName} defaultValue={defaultUrl} required={required} disabled={disabled}
            placeholder={linkPlaceholder} className={input} />
          <p className="mt-1 text-xs text-navy-2/70">Tautan YouTube akan otomatis diputar langsung di halaman.</p>
        </div>
      )}
    </div>
  );
}
