'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Atom,
  Beaker,
  Boxes,
  ArrowLeftRight,
  BarChart3,
  CalendarRange,
  Command as CommandIcon,
  Dna,
  FlaskConical,
  GitCompare,
  LayoutDashboard,
  LayoutTemplate,
  ListChecks,
  Moon,
  Package,
  Search,
  Settings,
  BookOpen,
  Sun,
  Workflow,
  Share2,
  Menu,
  X,
  Github,
  ExternalLink,
  HelpCircle,
} from 'lucide-react';
import { useAppStore, type AppView } from '@/lib/store';
import { loadPreferences } from '@/lib/preferences';
import { MODELS } from '@/lib/foundry-data';
import { useTheme } from 'next-themes';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const NAV_GROUPS: {
  label: string;
  items: { view: AppView; label: string; icon: React.ElementType; description: string; modelType?: string }[];
}[] = [
  {
    label: 'Workspace',
    items: [
      { view: 'overview', label: 'Overview', icon: LayoutDashboard, description: 'Dashboard & quick stats' },
      { view: 'jobs', label: 'Jobs', icon: ListChecks, description: 'Queue & history' },
      { view: 'compare', label: 'Compare Jobs', icon: ArrowLeftRight, description: 'Side-by-side metrics' },
      { view: 'jobdiff', label: 'Job Diff', icon: GitCompare, description: 'Compare two jobs config' },
      { view: 'timeline', label: 'Timeline', icon: CalendarRange, description: 'Gantt & activity heatmap' },
      { view: 'pipeline', label: 'Pipeline Builder', icon: Workflow, description: 'Chain multi-stage designs' },
      { view: 'analytics', label: 'Analytics', icon: BarChart3, description: 'Trends & insights' },
      { view: 'lineage', label: 'Job Lineage', icon: Share2, description: 'Dependency graph' },
      { view: 'templates', label: 'Templates', icon: LayoutTemplate, description: 'Browse job templates' },
    ],
  },
  {
    label: 'Models',
    items: [
      { view: 'rfd3', label: 'RFD3 Designer', icon: Atom, description: 'RFdiffusion3 — de novo design', modelType: 'rfd3' },
      { view: 'rf3', label: 'RF3 Folder', icon: Boxes, description: 'RosettaFold3 — structure prediction', modelType: 'rf3' },
      { view: 'mpnn', label: 'MPNN Inverse Folder', icon: Workflow, description: 'ProteinMPNN / LigandMPNN / SolubleMPNN', modelType: 'protein_mpnn' },
    ],
  },
  {
    label: 'Manage',
    items: [
      { view: 'models', label: 'Checkpoints', icon: Package, description: 'Install & manage weights' },
      { view: 'docs', label: 'Docs & Examples', icon: BookOpen, description: 'CLI reference & tutorials' },
      { view: 'resources', label: 'Resources', icon: HelpCircle, description: 'FAQ, troubleshooting & glossary' },
      { view: 'settings', label: 'Settings', icon: Settings, description: 'Environment & paths' },
    ],
  },
];

const MODEL_ICON: Record<string, React.ElementType> = {
  Atom,
  Beaker,
  Dna,
  Boxes,
  Workflow,
  FlaskConical,
};

export function Sidebar() {
  const { activeView, setActiveView, sidebarOpen, setSidebarOpen } = useAppStore();

  // On first mount only, if the user's preference is sidebarDefaultOpen and
  // the viewport is lg+, sync the store state so the sidebar is "open" (this
  // also matters for future collapsible-on-lg behavior). Tracked via ref so
  // it never re-fires on re-render.
  const sidebarPrefApplied = React.useRef(false);
  React.useEffect(() => {
    if (sidebarPrefApplied.current) return;
    sidebarPrefApplied.current = true;
    if (typeof window === 'undefined') return;
    const prefs = loadPreferences();
    if (!prefs.sidebarDefaultOpen) return;
    const isLg = window.matchMedia('(min-width: 1024px)').matches;
    if (isLg) {
      setSidebarOpen(true);
    }
  }, [setSidebarOpen]);

  return (
    <>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r bg-sidebar text-sidebar-foreground transition-transform duration-300 lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {/* Brand */}
        <div className="flex items-center justify-between gap-2 border-b px-5 py-5">
          <Link href="/" className="hero-spotlight-18r focus-ring-soft-24r focus-ring-15d flex items-center gap-3">
            <div className="ambient-blob-15d icon-badge-20r relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-primary to-chart-2 text-primary-foreground shadow-sm">
              <Dna className="h-5 w-5" />
              {/* Subtle inner glow ring */}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-xl shadow-[inset_0_1px_4px_0_rgba(255,255,255,0.35)]"
              />
              <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-chart-4 ring-2 ring-sidebar" />
            </div>
            <div>
              <div className="text-base font-semibold leading-tight">Foundry</div>
              <div className="text-[11px] text-muted-foreground leading-tight">Protein Design Toolkit</div>
            </div>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="icon-button-15d focus-ring-15d lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Nav */}
        <nav className="scrollbar-thin-16e flex-1 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mb-5">
              <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.view;
                  return (
                    <button
                      key={item.view}
                      onClick={() => setActiveView(item.view)}
                      data-active={active ? 'true' : undefined}
                      className={cn(
                        'btn-shine-15d tab-underline-16e hover-lift-16e focus-ring-15d group relative flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left transition-colors btn-press',
                        active
                          ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                          : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground',
                      )}
                    >
                      {active && (
                        <>
                          <span className="sidebar-active-bar" aria-hidden />
                          {/* Task 18-d — extra primary dot cue next to the
                              active bar for additional visual emphasis.
                              Absolutely positioned so it doesn't shift the
                              flex layout (sits just right of the 3px bar). */}
                          <span
                            className="badge-dot-18r badge-glow-19r text-primary absolute left-2 top-1/2 -translate-y-1/2"
                            aria-hidden
                          />
                        </>
                      )}
                      <Icon
                        className={cn(
                          'mt-0.5 h-4 w-4 shrink-0',
                          active ? 'text-primary' : 'text-muted-foreground group-hover:text-primary',
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium leading-tight">{item.label}</div>
                        <div className="truncate text-[11px] text-muted-foreground">{item.description}</div>
                      </div>
                      {active && <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-primary" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Model status mini-list — Round 24-main: added per-item active
              state tracking + consistent border so all 6 entries share the
              same "title frame" format. Previously the mini-list had no
              active highlighting, making it look like you "couldn't switch
              back to RFD3" because there was no visual confirmation. */}
          <div className="mb-3 rounded-lg border bg-card/60 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Models
              </span>
              <Badge variant="secondary" className="text-[10px]">{MODELS.length}</Badge>
            </div>
            <div className="space-y-1">
              {MODELS.map((m) => {
                const Icon = MODEL_ICON[m.icon] ?? Atom;
                // Compute which view this model entry navigates to, and
                // whether that view is currently active. This lets the
                // mini-list show the same active-state cue as the main nav.
                const targetView =
                  m.type === 'rfd3' || m.type === 'rfd3na'
                    ? 'rfd3'
                    : m.type === 'rf3'
                      ? 'rf3'
                      : 'mpnn';
                const isActive = activeView === targetView;
                return (
                  <button
                    key={m.type}
                    onClick={() => setActiveView(targetView)}
                    data-active={isActive ? 'true' : undefined}
                    className={cn(
                      'focus-ring-15d flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-xs transition-colors btn-press',
                      // Unified frame for ALL entries (the "title frame" the
                      // user requested). Active entries get a primary-tinted
                      // border + bg; inactive entries get a subtle muted border.
                      isActive
                        ? 'border-primary/40 bg-primary/10 text-primary'
                        : 'border-border/50 hover:border-primary/30 hover:bg-accent',
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-3.5 w-3.5 shrink-0',
                        isActive ? 'text-primary' : 'text-muted-foreground',
                      )}
                    />
                    <span className="truncate font-medium">{m.shortName}</span>
                    <span
                      className={cn(
                        'ml-auto truncate text-[10px]',
                        isActive ? 'text-primary/70' : 'text-muted-foreground',
                      )}
                    >
                      {m.defaultCheckpointVariant ?? '·'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        {/* Footer */}
        <div className="border-t p-3">
          <button
            onClick={() => useAppStore.getState().setCommandOpen(true)}
            className="focus-ring-bright-23r focus-ring-15d mb-2 flex w-full items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground btn-press"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              Search…
            </span>
            <kbd className="kbd-hint-24r flex items-center gap-0.5 rounded border bg-background px-1 py-0.5 font-mono text-[10px]">
              <CommandIcon className="h-2.5 w-2.5" />K
            </kbd>
          </button>
          <div className="flex items-center justify-between">
            <a
              href="https://github.com/RosettaCommons/foundry"
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring-15d flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Github className="h-3.5 w-3.5" />
              RosettaCommons/foundry
              <ExternalLink className="h-3 w-3" />
            </a>
            <ThemeToggle />
          </div>
          <div className="mt-1 px-2 text-[10px] text-muted-foreground">
            UI · v0.2 · simulated CLI · <button onClick={() => useAppStore.getState().toggleShortcuts()} className="breadcrumb-link-20r focus-ring-15d hover:text-foreground">shortcuts</button>
          </div>
        </div>
      </aside>
    </>
  );
}

function ThemeToggle() {
  const [mounted, setMounted] = React.useState(false);
  const { theme, setTheme } = useTheme();
  React.useEffect(() => setMounted(true), []);
  if (!mounted) {
    return (
      <Button variant="ghost" size="icon" className="icon-button-15d focus-ring-15d h-7 w-7" aria-label="Toggle theme">
        <Sun className="h-3.5 w-3.5" />
      </Button>
    );
  }
  const isDark = theme === 'dark';
  return (
    <Button
      variant="ghost"
      size="icon"
      className="icon-button-15d focus-ring-15d h-7 w-7"
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
    >
      {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
    </Button>
  );
}

export function MobileTopBar() {
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  return (
    <div className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur lg:hidden">
      <Button
        variant="ghost"
        size="icon"
        className="icon-button-15d focus-ring-15d"
        onClick={() => setSidebarOpen(!sidebarOpen)}
        aria-label="Toggle navigation"
      >
        <Menu className="h-5 w-5" />
      </Button>
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Dna className="h-4 w-4 text-primary" />
        Foundry
      </div>
    </div>
  );
}
