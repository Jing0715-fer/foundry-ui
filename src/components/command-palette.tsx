'use client';

import * as React from 'react';
import {
  Atom,
  Beaker,
  Boxes,
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  CalendarRange,
  Command as CommandIcon,
  Dna,
  FlaskConical,
  Github,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  Moon,
  Package,
  PlayCircle,
  Search,
  Settings,
  Sparkles,
  Sun,
  Terminal,
  Workflow,
  Share2,
  Zap,
} from 'lucide-react';
import { useAppStore, type AppView } from '@/lib/store';
import { MODELS, RFD3_EXAMPLES, RF3_EXAMPLES, FOUNDRY_CLI_REFERENCE } from '@/lib/foundry-data';
import { useTheme } from 'next-themes';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';

interface CommandAction {
  id: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Navigation' | 'Models' | 'Examples' | 'Actions' | 'CLI' | 'Theme' | 'Links';
  keywords?: string;
  shortcut?: string;
  run: () => void;
}

export function CommandPalette() {
  const commandOpen = useAppStore((s) => s.commandOpen);
  const setCommandOpen = useAppStore((s) => s.setCommandOpen);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setShortcutsOpen = useAppStore((s) => s.setShortcutsOpen);
  const { setTheme } = useTheme();

  // Register global hotkey: Cmd/Ctrl+K toggles palette, ? opens shortcuts
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.getAttribute('role') === 'textbox');

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useAppStore.getState().toggleCommand();
        return;
      }
      if (e.key === '?' && !isTyping) {
        e.preventDefault();
        useAppStore.getState().toggleShortcuts();
        return;
      }
      if (e.key === 'Escape') {
        if (useAppStore.getState().commandOpen) {
          useAppStore.getState().setCommandOpen(false);
        } else if (useAppStore.getState().shortcutsOpen) {
          useAppStore.getState().setShortcutsOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const go = (view: AppView) => {
    setActiveView(view);
    setCommandOpen(false);
  };

  const actions: CommandAction[] = (() => {
    const nav: CommandAction[] = [
      { id: 'nav-overview', label: 'Overview', hint: 'Dashboard & quick stats', icon: LayoutDashboard, group: 'Navigation', shortcut: 'G O', run: () => go('overview') },
      { id: 'nav-jobs', label: 'Jobs', hint: 'Queue & history', icon: ListChecks, group: 'Navigation', shortcut: 'G J', run: () => go('jobs') },
      { id: 'nav-compare', label: 'Compare Jobs', hint: 'Side-by-side metrics', icon: ArrowLeftRight, group: 'Navigation', shortcut: 'G B', run: () => go('compare') },
      { id: 'nav-timeline', label: 'Timeline', hint: 'Gantt & activity heatmap', icon: CalendarRange, group: 'Navigation', shortcut: 'G T', run: () => go('timeline') },
      { id: 'nav-pipeline', label: 'Pipeline Builder', hint: 'Chain multi-stage designs', icon: Workflow, group: 'Navigation', shortcut: 'G P', run: () => go('pipeline') },
      { id: 'nav-analytics', label: 'Analytics', hint: 'Trends & insights', icon: BarChart3, group: 'Navigation', shortcut: 'G A', run: () => go('analytics') },
      { id: 'nav-lineage', label: 'Job Lineage', hint: 'Dependency graph', icon: Share2, group: 'Navigation', shortcut: 'G L', run: () => go('lineage') },
      { id: 'nav-rfd3', label: 'RFD3 Designer', hint: 'De novo protein design', icon: Atom, group: 'Navigation', shortcut: 'G R', run: () => go('rfd3') },
      { id: 'nav-rf3', label: 'RF3 Folder', hint: 'Structure prediction', icon: Boxes, group: 'Navigation', shortcut: 'G F', run: () => go('rf3') },
      { id: 'nav-mpnn', label: 'MPNN Inverse Folder', hint: 'Sequence design', icon: Workflow, group: 'Navigation', shortcut: 'G M', run: () => go('mpnn') },
      { id: 'nav-models', label: 'Checkpoints', hint: 'Install & manage weights', icon: Package, group: 'Navigation', shortcut: 'G C', run: () => go('models') },
      { id: 'nav-docs', label: 'Docs & Examples', hint: 'CLI reference & tutorials', icon: BookOpen, group: 'Navigation', shortcut: 'G D', run: () => go('docs') },
      { id: 'nav-settings', label: 'Settings', hint: 'Environment & paths', icon: Settings, group: 'Navigation', shortcut: 'G S', run: () => go('settings') },
    ];

    const modelActions: CommandAction[] = MODELS.map((m) => ({
      id: `model-${m.type}`,
      label: m.name,
      hint: m.tagline,
      icon: iconFor(m.icon),
      group: 'Models',
      keywords: `${m.shortName} ${m.cliCommand} ${m.category}`,
      run: () => {
        if (m.type === 'rfd3' || m.type === 'rfd3na') go('rfd3');
        else if (m.type === 'rf3') go('rf3');
        else go('mpnn');
      },
    }));

    const exampleActions: CommandAction[] = [
      ...RFD3_EXAMPLES.map((ex) => ({
        id: `ex-${ex.id}`,
        label: ex.name,
        hint: ex.contigHint,
        icon: Atom,
        group: 'Examples',
        keywords: `rfd3 example ${ex.category} ${ex.description}`,
        run: () => go('rfd3'),
      })),
      ...RF3_EXAMPLES.map((ex) => ({
        id: `ex-${ex.id}`,
        label: ex.name,
        hint: ex.hasMsa ? 'with MSA' : 'no MSA',
        icon: Boxes,
        group: 'Examples',
        keywords: `rf3 example ${ex.description}`,
        run: () => go('rf3'),
      })),
    ];

    const actionItems: CommandAction[] = [
      {
        id: 'act-install-base',
        label: 'Install base models',
        hint: 'foundry install base-models',
        icon: Package,
        group: 'Actions',
        run: () => {
          go('models');
        },
      },
      {
        id: 'act-new-job',
        label: 'Start a new job',
        hint: 'Open the RFD3 designer',
        icon: PlayCircle,
        group: 'Actions',
        run: () => go('rfd3'),
      },
      {
        id: 'act-shortcuts',
        label: 'Show keyboard shortcuts',
        hint: 'Cheat sheet',
        icon: Zap,
        group: 'Actions',
        shortcut: '?',
        run: () => {
          setCommandOpen(false);
          setShortcutsOpen(true);
        },
      },
      {
        id: 'act-tour',
        label: 'Take onboarding tour',
        hint: 'Walk through the main views & features',
        icon: GraduationCap,
        group: 'Actions',
        keywords: 'onboarding tutorial walkthrough intro guide',
        run: () => {
          setCommandOpen(false);
          // Defer one tick so the palette's close transition doesn't conflict
          // with the tour overlay mounting.
          window.setTimeout(() => useAppStore.getState().startTour(), 0);
        },
      },
    ];

    const cliActions: CommandAction[] = FOUNDRY_CLI_REFERENCE.map((c) => ({
      id: `cli-${c.command.slice(0, 24)}`,
      label: c.command,
      hint: c.description,
      icon: Terminal,
      group: 'CLI',
      keywords: c.description,
      run: () => {
        navigator.clipboard?.writeText(c.command).catch(() => {});
      },
    }));

    const themeActions: CommandAction[] = [
      {
        id: 'theme-light',
        label: 'Switch to light theme',
        icon: Sun,
        group: 'Theme',
        run: () => setTheme('light'),
      },
      {
        id: 'theme-dark',
        label: 'Switch to dark theme',
        icon: Moon,
        group: 'Theme',
        run: () => setTheme('dark'),
      },
      {
        id: 'theme-system',
        label: 'Use system theme',
        icon: Sparkles,
        group: 'Theme',
        run: () => setTheme('system'),
      },
    ];

    const linkActions: CommandAction[] = [
      {
        id: 'link-github',
        label: 'Open GitHub repository',
        hint: 'RosettaCommons/foundry',
        icon: Github,
        group: 'Links',
        run: () => window.open('https://github.com/RosettaCommons/foundry', '_blank', 'noopener'),
      },
      {
        id: 'link-docs',
        label: 'Open official docs',
        hint: 'rosettacommons.github.io/foundry',
        icon: BookOpen,
        group: 'Links',
        run: () => window.open('https://rosettacommons.github.io/foundry/', '_blank', 'noopener'),
      },
    ];

    return [...nav, ...modelActions, ...exampleActions, ...actionItems, ...cliActions, ...themeActions, ...linkActions];
  })();

  const groups: [CommandAction['group'], CommandAction[]][] = (() => {
    const map = new Map<CommandAction['group'], CommandAction[]>();
    for (const a of actions) {
      const arr = map.get(a.group) ?? [];
      arr.push(a);
      map.set(a.group, arr);
    }
    return Array.from(map.entries());
  })();

  return (
    <CommandDialog
      open={commandOpen}
      onOpenChange={setCommandOpen}
      className="max-w-2xl"
      title="Foundry command palette"
      description="Search views, models, examples, CLI commands and more."
    >
      <CommandInput placeholder="Type a command or search…" />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        {groups.map(([group, items]) => (
          <React.Fragment key={group}>
            <CommandGroup heading={group}>
              {items.map((a) => {
                const Icon = a.icon;
                return (
                  <CommandItem
                    key={a.id}
                    value={`${a.label} ${a.hint ?? ''} ${a.keywords ?? ''}`}
                    onSelect={() => {
                      a.run();
                    }}
                  >
                    <Icon className="h-4 w-4 text-muted-foreground" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm">{a.label}</span>
                      {a.hint && (
                        <span className="truncate text-[11px] text-muted-foreground">{a.hint}</span>
                      )}
                    </div>
                    {a.shortcut && <CommandShortcut>{a.shortcut}</CommandShortcut>}
                  </CommandItem>
                );
              })}
            </CommandGroup>
            <CommandSeparator />
          </React.Fragment>
        ))}
        <div className="flex items-center justify-between px-3 py-2 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <CommandIcon className="h-3 w-3" />
            <kbd className="rounded border bg-muted px-1 font-mono">⌘K</kbd>
            to toggle ·
            <kbd className="rounded border bg-muted px-1 font-mono">?</kbd>
            for shortcuts
          </span>
          <span className="flex items-center gap-1">
            <Search className="h-3 w-3" />
            {actions.length} commands
          </span>
        </div>
      </CommandList>
    </CommandDialog>
  );
}

function iconFor(name: string): React.ComponentType<{ className?: string }> {
  switch (name) {
    case 'Atom':
      return Atom;
    case 'Beaker':
      return Beaker;
    case 'Dna':
      return Dna;
    case 'Boxes':
      return Boxes;
    case 'Workflow':
      return Workflow;
    case 'FlaskConical':
      return FlaskConical;
    default:
      return Atom;
  }
}
