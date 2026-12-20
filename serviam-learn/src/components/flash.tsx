import { Alert } from './ui';
import { ERR, OK } from '@/lib/messages';

/** Renders ?ok=KEY / ?error=KEY from an allow-list — never reflects arbitrary query text. */
export default function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (error && ERR[error]) return <div className="mb-4"><Alert kind="error">{ERR[error]}</Alert></div>;
  if (ok && OK[ok]) return <div className="mb-4"><Alert kind="ok">{OK[ok]}</Alert></div>;
  return null;
}
