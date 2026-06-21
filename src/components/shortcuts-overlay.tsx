'use client';

import * as React from 'react';
import { LifeBuoy } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/lib/store';

const SHORTCUTS: { keys: string[]; label: string; group: string }[] = [
  { keys: ['⌘', 'K'], label: 'Open command palette', group: 'Global' },
  { keys: ['?'], label: 'Show this cheat sheet', group: 'Global' },
  { keys: ['Shift', '?'], label: 'Open Help & Search panel', group: 'Global' },
  { keys: ['F8'], label: 'Toggle Notifications / Activity Feed', group: 'Global' },
  { keys: ['Esc'], label: 'Close dialog / overlay', group: 'Global' },

  { keys: ['G', 'O'], label: 'Go to Overview', group: 'Navigation' },
  { keys: ['G', 'J'], label: 'Go to Jobs', group: 'Navigation' },
  { keys: ['G', 'B'], label: 'Go to Compare Jobs', group: 'Navigation' },
  { keys: ['G', 'T'], label: 'Go to Timeline', group: 'Navigation' },
  { keys: ['G', 'P'], label: 'Go to Pipeline Builder', group: 'Navigation' },
  { keys: ['G', 'A'], label: 'Go to Analytics', group: 'Navigation' },
  { keys: ['G', 'L'], label: 'Go to Job Lineage', group: 'Navigation' },
  { keys: ['G', 'E'], label: 'Go to Templates', group: 'Navigation' },
  { keys: ['G', 'R'], label: 'Go to RFD3 Designer', group: 'Navigation' },
  { keys: ['G', 'F'], label: 'Go to RF3 Folder', group: 'Navigation' },
  { keys: ['G', 'M'], label: 'Go to MPNN Designer', group: 'Navigation' },
  { keys: ['G', 'C'], label: 'Go to Checkpoints', group: 'Navigation' },
  { keys: ['G', 'D'], label: 'Go to Docs', group: 'Navigation' },
  { keys: ['G', 'H'], label: 'Go to Resources (Help Center)', group: 'Navigation' },
  { keys: ['G', 'S'], label: 'Go to Settings', group: 'Navigation' },

  { keys: ['?'], label: 'Toggle shortcuts (this overlay)', group: 'Help' },
  { keys: ['Shift', '?'], label: 'Open the Help & Search panel', group: 'Help' },
];

export function ShortcutsOverlay() {
  const open = useAppStore((s) => s.shortcutsOpen);
  const setOpen = useAppStore((s) => s.setShortcutsOpen);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setHelpOpen = useAppStore((s) => s.setHelpOpen);

  // g+key navigation
  React.useEffect(() => {
    if (!open) return;
    let pendingG = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.getAttribute('role') === 'textbox');
      if (isTyping) return;
      if (e.key === 'g' && !pendingG) {
        pendingG = true;
        timer = setTimeout(() => {
          pendingG = false;
        }, 800);
        return;
      }
      if (pendingG) {
        pendingG = false;
        if (timer) clearTimeout(timer);
        const map: Record<string, Parameters<typeof setActiveView>[0]> = {
          o: 'overview',
          j: 'jobs',
          b: 'compare',
          t: 'timeline',
          p: 'pipeline',
          a: 'analytics',
          l: 'lineage',
          e: 'templates',
          r: 'rfd3',
          f: 'rf3',
          m: 'mpnn',
          c: 'models',
          d: 'docs',
          h: 'resources',
          s: 'settings',
        };
        const view = map[e.key.toLowerCase()];
        if (view) {
          e.preventDefault();
          setActiveView(view);
          setOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, setActiveView, setOpen]);

  // Also register the g-prefix navigation globally when overlay is closed
  React.useEffect(() => {
    let pendingG = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const handler = (e: KeyboardEvent) => {
      // F8 toggles the Notifications / Activity Feed popover. Function keys
      // are not text input so we handle this BEFORE the typing-focus guard;
      // also works while the command palette / this overlay is open.
      if (e.key === 'F8') {
        e.preventDefault();
        useAppStore.getState().toggleNotif();
        return;
      }
      const target = e.target as HTMLElement | null;
      const isTyping =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.getAttribute('role') === 'textbox');
      if (isTyping) return;
      if (useAppStore.getState().commandOpen || useAppStore.getState().shortcutsOpen) return;
      if (e.key === 'g' && !pendingG) {
        pendingG = true;
        timer = setTimeout(() => {
          pendingG = false;
        }, 800);
        return;
      }
      if (pendingG) {
        pendingG = false;
        if (timer) clearTimeout(timer);
        const map: Record<string, Parameters<typeof setActiveView>[0]> = {
          o: 'overview',
          j: 'jobs',
          b: 'compare',
          t: 'timeline',
          p: 'pipeline',
          a: 'analytics',
          l: 'lineage',
          e: 'templates',
          r: 'rfd3',
          f: 'rf3',
          m: 'mpnn',
          c: 'models',
          d: 'docs',
          h: 'resources',
          s: 'settings',
        };
        const view = map[e.key.toLowerCase()];
        if (view) {
          e.preventDefault();
          setActiveView(view);
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setActiveView]);

  const groups = SHORTCUTS.reduce<Record<string, typeof SHORTCUTS>>((acc, s) => {
    (acc[s.group] ??= []).push(s);
    return acc;
  }, {});

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <span className="text-base">⌨️</span> Keyboard shortcuts
          </DialogTitle>
          <DialogDescription>
            Press <kbd className="kbd-key-17r">G</kbd> then a
            letter to jump to a view. Press <kbd className="kbd-key-17r">?</kbd> any
            time to open this cheat sheet.
          </DialogDescription>
        </DialogHeader>
        <div className="mb-2 flex flex-col gap-2 rounded-md border border-primary/30 bg-primary/5 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <LifeBuoy className="h-3.5 w-3.5 text-primary" aria-hidden />
              Looking for docs?
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Search every help article, CLI reference and model description in one place.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            className="shrink-0 gap-1.5"
            onClick={() => {
              setOpen(false);
              // Defer one tick so the dialog close doesn't race the help open.
              window.setTimeout(() => setHelpOpen(true), 0);
            }}
            aria-label="Open the Help & Search panel"
          >
            <LifeBuoy className="h-3.5 w-3.5" aria-hidden />
            Search help articles
            <kbd className="kbd-key-17r ml-1 !border-primary-foreground/30 !bg-primary-foreground/10 !text-primary-foreground">
              Shift+?
            </kbd>
          </Button>
        </div>
        <div className="space-y-4">
          {Object.entries(groups).map(([group, items]) => (
            <div key={group}>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group}
              </div>
              <div className="space-y-1">
                {items.map((s, i) => (
                  <div
                    key={`${s.label}-${i}`}
                    className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-accent/50"
                  >
                    <span className="text-foreground/90">{s.label}</span>
                    <span className="flex items-center gap-1">
                      {s.keys.map((k, j) => (
                        <kbd
                          key={`${k}-${j}`}
                          className="kbd-key-17r !text-[11px]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
