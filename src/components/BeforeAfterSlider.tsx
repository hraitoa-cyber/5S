import React, { useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import type { Lang } from '../shared/types';
import { t } from '../lib/i18n';

interface BeforeAfterSliderProps {
  lang: Lang;
  beforeUrl: string;
  afterUrl: string;
  beforeCaption?: string;
  afterCaption?: string;
}

export function BeforeAfterSlider({
  lang,
  beforeUrl,
  afterUrl,
  beforeCaption,
  afterCaption,
}: BeforeAfterSliderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [percent, setPercent] = useState(50);
  const [dragging, setDragging] = useState(false);

  function updateFromClientX(clientX: number) {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const raw = ((clientX - rect.left) / rect.width) * 100;
    setPercent(Math.min(100, Math.max(0, raw)));
  }

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          updateFromClientX(e.clientX);
        }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        className="relative w-full aspect-[16/10] max-h-[460px] rounded-2xl overflow-hidden bg-slate-900 select-none touch-none cursor-ew-resize border border-slate-200"
      >
        {/* After image (base layer) */}
        <img
          src={afterUrl}
          alt="After"
          draggable={false}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-contain bg-slate-900"
        />

        {/* Before image (clipped left layer) */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
        >
          <img
            src={beforeUrl}
            alt="Before"
            draggable={false}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain bg-slate-900"
          />
        </div>

        {/* Labels */}
        <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-amber-700/90 text-white text-xs font-semibold pointer-events-none">
          BEFORE {beforeCaption ? `· ${beforeCaption}` : ''}
        </div>
        <div className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-emerald-700/90 text-white text-xs font-semibold pointer-events-none">
          AFTER {afterCaption ? `· ${afterCaption}` : ''}
        </div>

        {/* Drag divider line & handle */}
        <div
          className="absolute inset-y-0 w-0.5 bg-white shadow-md pointer-events-none"
          style={{ left: `${percent}%` }}
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-10 w-10 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center border border-slate-200">
            <MoveHorizontal className="w-4 h-4" />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 text-xs text-slate-500">
        <span>{t(lang, 'kaizenSliderHint')}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(percent)}
          onChange={(e) => setPercent(Number(e.target.value))}
          aria-label="Before and After comparison slider"
          className="w-36 accent-slate-800 cursor-pointer"
        />
      </div>
    </div>
  );
}
