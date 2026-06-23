'use client';

import * as React from 'react';
import { Boxes, Loader2, Maximize2, RotateCcw, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

// Minimal 3Dmol.js type — loaded from CDN
declare global {
  interface Window {
    $3Dmol?: {
      createViewer: (el: HTMLElement, cfg: Record<string, unknown>) => {
        addModel: (data: string, format: string) => unknown;
        setBackgroundColor: (hex: number, alpha?: number) => void;
        setStyle: (
          sel: Record<string, unknown>,
          style: Record<string, unknown>,
        ) => void;
        zoomTo: () => void;
        spin: (axis: string, speed?: number) => void;
        render: () => void;
        removeAllModels: () => void;
        addLabel?: (text: string, opts: Record<string, unknown>) => unknown;
      };
      builtinColorSchemes?: Record<string, unknown>;
    };
  }
}

interface StructureViewerProps {
  /** CIF or PDB-formatted string */
  data: string;
  /** File format: 'cif' or 'pdb' */
  format?: 'cif' | 'pdb';
  /** Display style: cartoon, stick, sphere, line */
  style?: 'cartoon' | 'stick' | 'sphere' | 'line';
  /** Color scheme: spectrum, chain, ss (secondary structure) */
  colorBy?: 'spectrum' | 'chain' | 'ss' | 'bfactor';
  /** Height in pixels (defaults to 360) */
  height?: number;
  /** Filename label shown in the header */
  filename?: string;
  /** className passthrough */
  className?: string;
}

let scriptPromise: Promise<boolean> | null = null;
function load3Dmol(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.$3Dmol) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    script.src =
      'https://cdn.jsdelivr.net/npm/3dmol@2.4.2/build/3Dmol-min.js';
    script.async = true;
    script.onload = () => resolve(!!window.$3Dmol);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export function StructureViewer({
  data,
  format = 'cif',
  style = 'cartoon',
  colorBy = 'spectrum',
  height = 360,
  filename,
  className,
}: StructureViewerProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const viewerRef = React.useRef<ReturnType<NonNullable<Window['$3Dmol']>['createViewer']> | null>(null);
  const [status, setStatus] = React.useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = React.useState<string>('');
  const [spin, setSpin] = React.useState(false);
  const [activeStyle, setActiveStyle] = React.useState(style);
  const [activeColor, setActiveColor] = React.useState(colorBy);

  // Load the library + initialize the viewer once
  React.useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    load3Dmol().then((ok) => {
      if (cancelled) return;
      if (!ok || !window.$3Dmol || !containerRef.current) {
        setStatus('error');
        setErrorMsg(
          'Could not load 3Dmol.js from CDN. Check your network connection and try again.',
        );
        return;
      }
      try {
        const el = containerRef.current;
        el.innerHTML = '';
        viewerRef.current = window.$3Dmol.createViewer(el, {
          backgroundColor: '0x00000000',
          antialias: true,
        });
        viewerRef.current?.setBackgroundColor(0, 0);
        setStatus('ready');
      } catch (e) {
        setStatus('error');
        setErrorMsg(e instanceof Error ? e.message : String(e));
      }
    });
    return () => {
      cancelled = true;
    };
     
  }, []);

  // Render the model whenever data/style/color changes
  React.useEffect(() => {
    if (status !== 'ready' || !viewerRef.current) return;
    if (!data || data.trim().length === 0) return;
    try {
      viewerRef.current.removeAllModels();
      const model = viewerRef.current.addModel(data, format);
      void model;
      const colorSpec = (() => {
        switch (activeColor) {
          case 'chain':
            return { colorscheme: 'chain' };
          case 'ss':
            return { colorscheme: 'ssJmol' };
          case 'bfactor':
            return { colorscheme: 'rasmol' };
          case 'spectrum':
          default:
            return { colorscheme: 'amino' };
        }
      })();
      const styleSpec = (() => {
        switch (activeStyle) {
          case 'stick':
            return { stick: { ...colorSpec, radius: 0.18 } };
          case 'sphere':
            return { sphere: { ...colorSpec, scale: 0.35 } };
          case 'line':
            return { line: { ...colorSpec, linewidth: 1.5 } };
          case 'cartoon':
          default:
            return { cartoon: { ...colorSpec, thickness: 0.7 } };
        }
      })();
      viewerRef.current.setStyle({}, styleSpec);
      viewerRef.current.zoomTo();
      if (spin) {
        viewerRef.current.spin('y', 0.5);
      } else {
        viewerRef.current.spin('', 0);
      }
      viewerRef.current.render();
    } catch (e) {
      setStatus('error');
      setErrorMsg(e instanceof Error ? e.message : String(e));
    }
     
  }, [status, data, format, activeStyle, activeColor, spin]);

  // Resize handling
  React.useEffect(() => {
    if (status !== 'ready' || !containerRef.current) return;
    const ro = new ResizeObserver(() => {
      viewerRef.current?.render();
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [status]);

  return (
    <div className={cn('overflow-hidden rounded-md border bg-gradient-to-br from-muted/30 to-background', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-background/60 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <Boxes className="h-3.5 w-3.5 text-primary" />
          <span className="truncate text-xs font-medium">
            {filename ?? `structure.${format}`}
          </span>
          <Badge variant="outline" className="text-[10px] uppercase">
            {format}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StyleToggle
            value={activeStyle}
            onChange={setActiveStyle}
          />
          <ColorToggle value={activeColor} onChange={setActiveColor} />
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-label={spin ? 'Stop rotation' : 'Start rotation'}
            onClick={() => setSpin((s) => !s)}
          >
            {spin ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-label="Reset view"
            onClick={() => {
              viewerRef.current?.zoomTo();
              viewerRef.current?.render();
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      <div className="relative" style={{ height }}>
        {status === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span>Loading 3Dmol.js viewer…</span>
          </div>
        )}
        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-xs text-muted-foreground">
            <Boxes className="h-8 w-8 text-muted-foreground/60" />
            <div className="font-medium text-foreground">3D viewer unavailable</div>
            <p className="max-w-sm text-[11px] leading-relaxed">{errorMsg}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-1 h-7 text-xs"
              onClick={() => {
                setStatus('loading');
                scriptPromise = null;
                load3Dmol().then((ok) => setStatus(ok ? 'ready' : 'error'));
              }}
            >
              <Maximize2 className="mr-1 h-3 w-3" /> Retry
            </Button>
          </div>
        )}
        <div
          ref={containerRef}
          className="absolute inset-0 h-full w-full"
          style={{ touchAction: 'none' }}
        />
      </div>
      <div className="border-t bg-background/60 px-3 py-1.5 text-[10px] text-muted-foreground">
        Drag to rotate · scroll to zoom · shift+drag to pan ·{' '}
        <span className="font-mono">{format === 'cif' ? 'mmCIF' : 'PDB'} format</span>
      </div>
    </div>
  );
}

function StyleToggle({
  value,
  onChange,
}: {
  value: 'cartoon' | 'stick' | 'sphere' | 'line';
  onChange: (v: 'cartoon' | 'stick' | 'sphere' | 'line') => void;
}) {
  const opts: { v: typeof value; label: string }[] = [
    { v: 'cartoon', label: 'Cartoon' },
    { v: 'stick', label: 'Stick' },
    { v: 'sphere', label: 'Sphere' },
    { v: 'line', label: 'Line' },
  ];
  return (
    <div className="flex rounded-md border bg-background/60 p-0.5">
      {opts.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            'rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors',
            value === o.v
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ColorToggle({
  value,
  onChange,
}: {
  value: 'spectrum' | 'chain' | 'ss' | 'bfactor';
  onChange: (v: 'spectrum' | 'chain' | 'ss' | 'bfactor') => void;
}) {
  const opts: { v: typeof value; label: string }[] = [
    { v: 'spectrum', label: 'Amino' },
    { v: 'chain', label: 'Chain' },
    { v: 'ss', label: '2° struct' },
    { v: 'bfactor', label: 'B-factor' },
  ];
  return (
    <div className="hidden rounded-md border bg-background/60 p-0.5 sm:flex">
      {opts.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            'rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors',
            value === o.v
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
