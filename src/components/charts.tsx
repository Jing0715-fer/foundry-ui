'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

interface SparklineProps {
  /** Numeric values to plot (left → right) */
  data: number[];
  /** Width in px (defaults to 100% via container) */
  width?: number;
  /** Height in px (defaults to 32) */
  height?: number;
  /** Stroke color (defaults to currentColor or var(--primary)) */
  color?: string;
  /** Fill color under the line (defaults to a transparent primary) */
  fill?: string;
  /** Stroke width in px (defaults to 1.5) */
  strokeWidth?: number;
  /** Show dots at each data point */
  showDots?: boolean;
  /** Show a subtle baseline grid */
  showGrid?: boolean;
  /** Min/max bounds; if omitted, derived from data */
  domain?: [number, number];
  className?: string;
  /** Optional aria-label */
  ariaLabel?: string;
}

export function Sparkline({
  data,
  width,
  height = 32,
  color = 'var(--primary)',
  fill,
  strokeWidth = 1.5,
  showDots = false,
  showGrid = false,
  domain,
  className,
  ariaLabel,
}: SparklineProps) {
  const ref = React.useRef<SVGSVGElement | null>(null);
  const [w, setW] = React.useState(width ?? 120);

  React.useEffect(() => {
    if (width) return;
    const el = ref.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) setW(Math.max(40, e.contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  if (!data || data.length === 0) {
    return (
      <svg
        ref={ref}
        width={width ?? '100%'}
        height={height}
        className={cn('text-muted-foreground/30', className)}
        aria-label={ariaLabel ?? 'empty chart'}
      >
        <line
          x1={0}
          y1={height / 2}
          x2={width ?? '100%'}
          y2={height / 2}
          stroke="currentColor"
          strokeWidth={1}
          strokeDasharray="2 3"
        />
      </svg>
    );
  }

  const pad = 2;
  const innerW = Math.max(1, w - pad * 2);
  const innerH = Math.max(1, height - pad * 2);
  const min = domain ? domain[0] : Math.min(...data);
  const max = domain ? domain[1] : Math.max(...data);
  const span = max - min || 1;
  const stepX = data.length > 1 ? innerW / (data.length - 1) : 0;
  const points = data.map((v, i) => {
    const x = pad + i * stepX;
    const y = pad + innerH - ((v - min) / span) * innerH;
    return [x, y] as const;
  });

  const linePath = points
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`)
    .join(' ');
  const fillPath =
    points.length > 0
      ? `M${pad},${pad + innerH} ` +
        points.map(([x, y]) => `L${x.toFixed(2)},${y.toFixed(2)}`).join(' ') +
        ` L${(pad + innerW).toFixed(2)},${(pad + innerH).toFixed(2)} Z`
      : '';

  const fillColor =
    fill ?? `color-mix(in oklch, ${color.startsWith('var') ? color : color} 18%, transparent)`;

  return (
    <svg
      ref={ref}
      width={width ?? '100%'}
      height={height}
      viewBox={`0 0 ${w} ${height}`}
      className={cn('overflow-visible', className)}
      aria-label={ariaLabel ?? 'sparkline chart'}
      role="img"
    >
      {showGrid && (
        <>
          <line x1={pad} y1={pad} x2={pad + innerW} y2={pad} stroke="var(--border)" strokeWidth={0.5} />
          <line x1={pad} y1={pad + innerH / 2} x2={pad + innerW} y2={pad + innerH / 2} stroke="var(--border)" strokeWidth={0.5} strokeDasharray="2 3" />
          <line x1={pad} y1={pad + innerH} x2={pad + innerW} y2={pad + innerH} stroke="var(--border)" strokeWidth={0.5} />
        </>
      )}
      {points.length > 1 && (
        <path d={fillPath} fill={fillColor} stroke="none" />
      )}
      {points.length > 1 && (
        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {showDots &&
        points.map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={strokeWidth + 0.6}
            fill={color}
            stroke="var(--background)"
            strokeWidth={0.6}
          />
        ))}
    </svg>
  );
}

interface MiniBarChartProps {
  data: { label: string; value: number; color?: string }[];
  height?: number;
  className?: string;
  formatValue?: (v: number) => string;
}

export function MiniBarChart({
  data,
  height = 60,
  className,
  formatValue,
}: MiniBarChartProps) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className={cn('flex items-end gap-1.5', className)} style={{ height }}>
      {data.map((d) => (
        <div
          key={d.label}
          className="group flex flex-1 flex-col items-center justify-end gap-1"
          title={`${d.label}: ${formatValue ? formatValue(d.value) : d.value}`}
        >
          <div className="flex w-full items-end justify-center" style={{ height: height - 18 }}>
            <div
              className="w-full rounded-t-sm transition-all duration-300 group-hover:opacity-80"
              style={{
                height: `${(d.value / max) * 100}%`,
                minHeight: 2,
                backgroundColor: d.color ?? 'var(--primary)',
              }}
            />
          </div>
          <span className="text-[9px] text-muted-foreground">{d.label}</span>
        </div>
      ))}
    </div>
  );
}
