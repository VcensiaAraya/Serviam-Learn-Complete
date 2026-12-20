'use client';
import { useEffect, useState } from 'react';

/**
 * Seamless iframe container for the original Karya Ilmiah learning site.
 * Automatically resizes to match the embedded page height via same-origin postMessage,
 * eliminating nested scrolling while preserving the original interactive DOM & scripts verbatim.
 */
export default function KaryaFrame() {
  const [height, setHeight] = useState(760);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      const d = ev.data as { type?: string; height?: unknown } | null;
      if (d?.type === 'serviam-karya-height' && typeof d.height === 'number' && Number.isFinite(d.height)) {
        setHeight(Math.max(600, Math.min(20000, Math.ceil(d.height) + 16)));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  return (
    <iframe
      src="/belajar/konten"
      title="Materi Karya Ilmiah"
      loading="eager"
      scrolling="no"
      allow="autoplay; encrypted-media; picture-in-picture; clipboard-write"
      style={{ height: `${height}px` }}
      className="block w-full border-0 bg-brand-bg transition-[height] duration-150"
    />
  );
}
