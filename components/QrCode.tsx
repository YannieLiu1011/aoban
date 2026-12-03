'use client';

import { useMemo } from 'react';
import { qrMatrix } from '@/lib/qr';

/** 二维码（SVG）。四周留 4 格空白，方便手机识别 */
export default function QrCode({ value, label }: { value: string; label: string }) {
  const path = useMemo(() => {
    try {
      const m = qrMatrix(value);
      let d = '';
      m.forEach((row, y) => row.forEach((on, x) => on && (d += `M${x + 4} ${y + 4}h1v1h-1z`)));
      return { d, size: m.length + 8 };
    } catch {
      return null;
    }
  }, [value]);
  if (!path) return null;
  return (
    <svg viewBox={`0 0 ${path.size} ${path.size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={path.size} height={path.size} fill="#fff" />
      <path d={path.d} fill="#14213D" />
    </svg>
  );
}
