'use client';

/**
 * PreferencesExportImport (Task 18-c)
 *
 * Settings card with three sections: Export, Import, Reset everything.
 * Lets users back up / restore / wipe their full Foundry UI state
 * (preferences + favorites + recents + saved searches + tour flag).
 *
 * Uses the helpers in `lib/preferences-bundle.ts` for actual bundle
 * build / download / import / reset. Toasts come from `sonner`. The
 * "Reset everything" path goes through `useConfirmDestructive` so it
 * respects the user's `confirmDestructive` preference.
 *
 * Files in this component are EXCLUSIVE to Task 18-c.
 */

import * as React from 'react';
import {
  AlertTriangle,
  Download,
  FileJson,
  Info,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useConfirmDestructive } from '@/hooks/use-confirm-destructive';
import {
  clearAllFoundryLocalStorage,
  downloadPreferencesBundle,
  getCurrentBundleCounts,
  importPreferencesBundle,
} from '@/lib/preferences-bundle';

const PREF_FIELD_COUNT = 10;

export function PreferencesExportImport() {
  const { confirm, dialog } = useConfirmDestructive();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Counts shown in the "Includes: ..." summary. Computed on mount (after
  // hydration) so SSR renders zeros and the client updates without a
  // hydration warning.
  const [counts, setCounts] = React.useState({ favorites: 0, recents: 0, savedSearches: 0 });
  const [mounted, setMounted] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [importing, setImporting] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
    setCounts(getCurrentBundleCounts());
  }, []);

  const handleExport = React.useCallback(() => {
    setExporting(true);
    try {
      downloadPreferencesBundle();
      toast.success('Preferences exported', {
        description: 'A JSON file has been downloaded to your device.',
      });
    } catch (err) {
      toast.error('Export failed', {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setExporting(false);
    }
  }, []);

  const handleFileChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      // Always reset the input value so the same file can be re-selected
      // later (otherwise the change event won't fire the second time).
      e.target.value = '';
      if (!file) return;

      setImporting(true);
      const reader = new FileReader();
      reader.onerror = () => {
        setImporting(false);
        toast.error('Import failed', { description: 'Could not read the file.' });
      };
      reader.onload = () => {
        const text =
          typeof reader.result === 'string'
            ? reader.result
            : new TextDecoder().decode(reader.result as ArrayBuffer);
        const result = importPreferencesBundle(text);
        setImporting(false);
        if (!result.success || !result.summary) {
          toast.error('Import failed', {
            description: result.error ?? 'Unknown error.',
          });
          return;
        }
        toast.success('Preferences imported', {
          description: `Restored ${result.summary.favorites} favorites, ${result.summary.recents} recents, ${result.summary.savedSearches} saved searches.`,
        });
        // Give the toast a beat before reloading so the user actually sees it.
        window.setTimeout(() => window.location.reload(), 1500);
      };
      reader.readAsText(file);
    },
    [],
  );

  const handleResetEverything = React.useCallback(() => {
    confirm(
      () => {
        clearAllFoundryLocalStorage();
        toast.success('All Foundry UI state cleared', {
          description: 'Reloading the page…',
        });
        window.setTimeout(() => window.location.reload(), 800);
      },
      {
        title: 'Reset everything?',
        description:
          'This wipes your preferences, favorites, recents, saved searches, and tour completion flag from this browser. This cannot be undone.',
        confirmText: 'Reset everything',
        cancelText: 'Cancel',
      },
    );
  }, [confirm]);

  return (
    <Card className="hero-spotlight-18r hover-lift-card-19r depth-shadow-17r relative overflow-hidden">
      {/* Shimmer line — Task 18-d top-of-card accent. Sits flush at the
          top edge (absolute, 1px tall, full width) and scans horizontally. */}
      <span className="shimmer-line-18r" aria-hidden />
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="icon-tile-17r flex h-9 w-9 items-center justify-center">
            <FileJson className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="text-base">Export / Import preferences</CardTitle>
            <CardDescription>
              Back up your full Foundry UI state, or restore it on another browser.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* ---------------- Export ---------------- */}
        <section
          className="stagger-fade-17r space-y-3"
          style={{ animationDelay: '0ms' }}
        >
          <div className="flex items-center gap-2">
            <span className="icon-badge-20r flex h-7 w-7 rounded-md bg-primary/10 text-primary">
              <Download className="h-3.5 w-3.5" />
            </span>
            <h3 className="text-sm font-semibold">Export preferences</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Download all your preferences, favorites, recent templates, and saved searches as a JSON
            file. Useful for backup or transferring to another browser.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={handleExport} disabled={exporting} className="btn-press-16e elevated-button-18r">
              <Download className="mr-1.5 h-3.5 w-3.5" />
              {exporting ? 'Preparing…' : 'Download JSON'}
            </Button>
            <p className="text-[11px] text-muted-foreground">
              Includes: preferences ({PREF_FIELD_COUNT} fields)
              {mounted ? (
                <>
                  , favorites ({counts.favorites}), recents ({counts.recents}), saved searches (
                  {counts.savedSearches})
                </>
              ) : null}
            </p>
          </div>
        </section>

        <hr className="divider-gradient-15d" aria-hidden />

        {/* ---------------- Import ---------------- */}
        <section
          className="stagger-fade-17r space-y-3"
          style={{ animationDelay: '60ms' }}
        >
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Import preferences</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Restore preferences from a previously-exported JSON file. This will merge favorites and
            replace your current preferences.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
            aria-hidden
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="btn-press-16e elevated-button-18r"
            >
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              {importing ? 'Importing…' : 'Choose JSON file'}
            </Button>
            {importing ? (
              <p className="text-[11px] text-muted-foreground">Applying bundle and reloading…</p>
            ) : null}
          </div>
          <Alert className="border-primary/30 bg-primary/5">
            <Info className="h-4 w-4 text-primary" />
            <AlertTitle className="text-xs font-semibold">Replace vs. merge</AlertTitle>
            <AlertDescription className="text-[11px]">
              <strong>Preferences</strong> (accent, density, animations, etc.) are{' '}
              <strong>replaced wholesale</strong>. <strong>Favorites</strong> and{' '}
              <strong>recent templates</strong> are <strong>merged</strong> with your current set —
              you won&apos;t lose stars you&apos;ve added since the export.{' '}
              <strong>Saved searches</strong> are replaced if the bundle contains any; an empty
              bundle leaves your existing searches untouched.
            </AlertDescription>
          </Alert>
        </section>

        <hr className="divider-gradient-15d" aria-hidden />

        {/* ---------------- Reset everything ---------------- */}
        <section
          className="stagger-fade-17r space-y-3"
          style={{ animationDelay: '120ms' }}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400">
              Reset everything
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Wipe all Foundry UI state from this browser — preferences, favorites, recents, saved
            searches, and the tour completion flag. The page will reload with factory defaults.
          </p>
          <Button
            variant="ghost"
            onClick={handleResetEverything}
            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Reset everything
          </Button>
        </section>
      </CardContent>
      {dialog}
    </Card>
  );
}
