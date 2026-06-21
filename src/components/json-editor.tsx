'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

// A lightweight JSON editor: textarea + line numbers + minimal syntax-highlight overlay.
// Not a full code editor, but good enough for editing RFD3/RF3 input specs.
export interface JsonEditorProps {
  value: string;
  onChange: (v: string) => void;
  language?: 'json' | 'yaml' | 'bash';
  placeholder?: string;
  className?: string;
  minHeight?: number;
  readOnly?: boolean;
  ariaLabel?: string;
}

export function JsonEditor({
  value,
  onChange,
  language = 'json',
  placeholder,
  className,
  minHeight = 320,
  readOnly = false,
  ariaLabel,
}: JsonEditorProps) {
  const taRef = React.useRef<HTMLTextAreaElement>(null);
  const preRef = React.useRef<HTMLPreElement>(null);
  const lineCount = Math.max(value.split('\n').length, 1);

  const syncScroll = () => {
    if (taRef.current && preRef.current) {
      preRef.current.scrollTop = taRef.current.scrollTop;
      preRef.current.scrollLeft = taRef.current.scrollLeft;
    }
  };

  return (
    <div
      className={cn(
        'group relative flex overflow-hidden rounded-md border bg-background font-mono text-sm',
        className,
      )}
      style={{ minHeight }}
    >
      {/* line numbers */}
      <div
        aria-hidden
        className="select-none border-r bg-muted/40 px-2 py-3 text-right text-xs text-muted-foreground"
        style={{ minWidth: 44 }}
      >
        {Array.from({ length: lineCount }, (_, i) => (
          <div key={i} className="leading-6">
            {i + 1}
          </div>
        ))}
      </div>
      {/* highlight overlay + textarea */}
      <div className="relative flex-1">
        <pre
          ref={preRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-auto whitespace-pre p-3 text-sm leading-6"
        >
          <code dangerouslySetInnerHTML={{ __html: highlight(value, language) }} />
          {/* ensure trailing newline visible */}
          {'\n'}
        </pre>
        <textarea
          ref={taRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={syncScroll}
          spellCheck={false}
          readOnly={readOnly}
          aria-label={ariaLabel ?? `${language} editor`}
          placeholder={placeholder}
          className={cn(
            'absolute inset-0 resize-none overflow-auto whitespace-pre bg-transparent p-3 font-mono text-sm leading-6 text-transparent caret-primary outline-none',
            'selection:bg-primary/20',
          )}
        />
      </div>
    </div>
  );
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function highlight(src: string, language: string): string {
  let s = escapeHtml(src);
  if (language === 'json') {
    // strings
    s = s.replace(/("(?:[^"\\]|\\.)*")(\s*:)?/g, (_m, str, colon) => {
      if (colon) {
        return `<span style="color:var(--chart-3)">${str}</span>${colon}`;
      }
      return `<span style="color:var(--chart-2)">${str}</span>`;
    });
    // booleans / null / numbers
    s = s.replace(
      /\b(true|false|null)\b/g,
      '<span style="color:var(--chart-5)">$1</span>',
    );
    s = s.replace(
      /(?<![\w"])(-?\d+(?:\.\d+)?)/g,
      '<span style="color:var(--chart-4)">$1</span>',
    );
  } else if (language === 'bash') {
    // very light bash highlight: comments + flags
    s = s.replace(/(^|\n)(#[^\n]*)/g, '$1<span style="color:var(--muted-foreground)">$2</span>');
    s = s.replace(/(\s)(--?[\w-]+)/g, '$1<span style="color:var(--chart-3)">$2</span>');
    s = s.replace(/(^|\s)(\w+=)/g, '$1<span style="color:var(--chart-1)">$2</span>');
  } else if (language === 'yaml') {
    s = s.replace(/(^|\n)(\s*)([A-Za-z0-9_-]+)(:)/g, '$1$2<span style="color:var(--chart-3)">$3</span>$4');
    s = s.replace(/(:\s+)("[^"]*"|'[^']*')/g, '$1<span style="color:var(--chart-2)">$2</span>');
    s = s.replace(/(^|\n)(#[^\n]*)/g, '$1<span style="color:var(--muted-foreground)">$2</span>');
  }
  return s;
}
