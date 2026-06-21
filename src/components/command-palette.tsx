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
  HelpCircle,
  LayoutDashboard,
  LifeBuoy,
  LayoutTemplate,
  ListChecks,
  Moon,
  Package,
  PlayCircle,
  Rocket,
  Search,
  Settings,
  Sparkles,
  Sun,
  Terminal,
  Workflow,
  Share2,
  Zap,
} from 'lucide-react';
import { jobsApi } from '@/lib/api';
import { toast } from 'sonner';
import { useAppStore, type AppView } from '@/lib/store';
import {
  MODELS,
  RFD3_EXAMPLES,
  RF3_EXAMPLES,
  FOUNDRY_CLI_REFERENCE,
  JOB_TEMPLATES,
  type JobTemplate,
} from '@/lib/foundry-data';
import { useTheme } from 'next-themes';
import { usePreferences } from '@/hooks/use-preferences';
import type { DefaultModel } from '@/lib/preferences';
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
import { cn } from '@/lib/utils';

/**
 * Maps a DefaultModel preference to the designer view + human label used in
 * the command palette "Quick start with {x}" action (Task 15-e).
 */
const DEFAULT_MODEL_TARGET: Record<
  DefaultModel,
  { view: AppView; label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  rfd3: { view: 'rfd3', label: 'RFD3', icon: Atom },
  rf3: { view: 'rf3', label: 'RF3', icon: Boxes },
  protein_mpnn: { view: 'mpnn', label: 'ProteinMPNN', icon: Workflow },
  ligand_mpnn: { view: 'mpnn', label: 'LigandMPNN', icon: Workflow },
  soluble_mpnn: { view: 'mpnn', label: 'SolubleMPNN', icon: Workflow },
};

interface CommandAction {
  id: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Navigation' | 'Models' | 'Examples' | 'Templates' | 'Actions' | 'CLI' | 'Theme' | 'Links' | 'Quick Start';
  keywords?: string;
  shortcut?: string;
  run: () => void | Promise<void>;
}

export function CommandPalette() {
  const commandOpen = useAppStore((s) => s.commandOpen);
  const setCommandOpen = useAppStore((s) => s.setCommandOpen);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setShortcutsOpen = useAppStore((s) => s.setShortcutsOpen);
  const { setTheme } = useTheme();
  // Task 15-e — read defaultModel preference so the "Quick start" action and
  // the "Start a new job" action can both navigate to the user's preferred
  // designer.
  const defaultModel = usePreferences().defaultModel;
  const setActiveModel = useAppStore((s) => s.setActiveModel);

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
        // Shift+? opens the Help & Search panel; plain ? opens the shortcuts
        // cheat sheet. Both keys arrive as the literal character '?'; the
        // shiftKey flag distinguishes them.
        e.preventDefault();
        if (e.shiftKey) {
          useAppStore.getState().setHelpOpen(true);
        } else {
          useAppStore.getState().toggleShortcuts();
        }
        return;
      }
      if (e.key === 'Escape') {
        if (useAppStore.getState().commandOpen) {
          useAppStore.getState().setCommandOpen(false);
        } else if (useAppStore.getState().helpOpen) {
          useAppStore.getState().setHelpOpen(false);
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

  // Helper for the "popular templates" quick-launch items: stage the
  // template payload on the store, then navigate to the matching designer.
  const openTemplate = (t: JobTemplate) => {
    useAppStore.getState().setPendingTemplate({
      modelType: t.modelType,
      inputPayload: t.inputPayload,
      cliArgs: t.cliArgs,
      title: t.title,
    });
    if (t.modelType === 'rfd3' || t.modelType === 'rfd3na') {
      go('rfd3');
    } else if (t.modelType === 'rf3') {
      go('rf3');
    } else {
      useAppStore.getState().setActiveModel(t.modelType);
      go('mpnn');
    }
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
      { id: 'nav-templates', label: 'Templates', hint: 'Browse job templates', icon: LayoutTemplate, group: 'Navigation', shortcut: 'G E', run: () => go('templates') },
      { id: 'nav-rfd3', label: 'RFD3 Designer', hint: 'De novo protein design', icon: Atom, group: 'Navigation', shortcut: 'G R', run: () => go('rfd3') },
      { id: 'nav-rf3', label: 'RF3 Folder', hint: 'Structure prediction', icon: Boxes, group: 'Navigation', shortcut: 'G F', run: () => go('rf3') },
      { id: 'nav-mpnn', label: 'MPNN Inverse Folder', hint: 'Sequence design', icon: Workflow, group: 'Navigation', shortcut: 'G M', run: () => go('mpnn') },
      { id: 'nav-models', label: 'Checkpoints', hint: 'Install & manage weights', icon: Package, group: 'Navigation', shortcut: 'G C', run: () => go('models') },
      { id: 'nav-docs', label: 'Docs & Examples', hint: 'CLI reference & tutorials', icon: BookOpen, group: 'Navigation', shortcut: 'G D', run: () => go('docs') },
      { id: 'nav-resources', label: 'Resources', hint: 'FAQ, troubleshooting & glossary', icon: HelpCircle, group: 'Navigation', shortcut: 'G H', run: () => go('resources') },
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

    // Task 20-c — Quick Start pipeline scaffold command. Lives in its own
    // group so it shows at the top of the palette (above Navigation).
    const quickStartActions: CommandAction[] = [
      {
        id: 'qs-scaffold-pipeline',
        label: 'Quick start: scaffold a full design pipeline (RFD3 \u2192 MPNN \u2192 RF3)',
        hint: 'Creates 3 draft jobs and opens the Pipeline Builder',
        icon: Rocket,
        group: 'Quick Start',
        keywords: 'quick start scaffold pipeline rfd3 mpnn rf3 multi-stage draft chain builder',
        run: async () => {
          try {
            const rfd3Template = JOB_TEMPLATES.find((t) => t.modelType === 'rfd3');
            if (!rfd3Template) {
              toast.error('Failed to scaffold pipeline');
              return;
            }
            // Job 1 \u2014 RFD3 design (use the template's inputPayload + cliArgs)
            await jobsApi.create({
              modelType: 'rfd3',
              title: 'Quick-start: RFD3 design',
              inputPayload: rfd3Template.inputPayload,
              cliArgs: rfd3Template.cliArgs,
              outDir: `logs/rfd3/${Date.now()}`,
            });
            // Job 2 \u2014 ProteinMPNN inverse fold (sensible default cliArgs)
            await jobsApi.create({
              modelType: 'protein_mpnn',
              title: 'Quick-start: ProteinMPNN inverse fold',
              inputPayload: JSON.stringify(
                {
                  input_pdb: '/path/to/backbone.pdb',
                  num_seqs: 4,
                  sampling_temp: 0.1,
                  backbone_noise: 0.2,
                  ca_only: false,
                },
                null,
                2,
              ),
              cliArgs: 'model_type=protein_mpnn\nis_legacy_weights=True\nbatch_size=1\nseed=42',
              outDir: `logs/protein_mpnn/${Date.now()}`,
            });
            // Job 3 \u2014 RF3 fold (sensible default cliArgs)
            await jobsApi.create({
              modelType: 'rf3',
              title: 'Quick-start: RF3 fold',
              inputPayload: JSON.stringify(
                {
                  name: 'quick_start_fold',
                  components: [
                    {
                      seq: 'MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPILSRVGDGTQDNLSGAEK',
                      chain_id: 'A',
                    },
                  ],
                },
                null,
                2,
              ),
              cliArgs: 'dump_summary_confidences=True\nnum_seeds=1\nnum_samples=1',
              outDir: `logs/rf3/${Date.now()}`,
            });
            // Bump the global refresh tick so the Jobs list refetches.
            useAppStore.getState().bumpRefresh();
            toast.success('Scaffolded 3-job pipeline \u2014 opening Pipeline Builder');
            setCommandOpen(false);
            setActiveView('pipeline');
          } catch (e) {
            toast.error('Failed to scaffold pipeline');
          }
        },
      },
    ];

    const exampleActions: CommandAction[] = [
      ...RFD3_EXAMPLES.map((ex) => ({
        id: `ex-${ex.id}`,
        label: ex.name,
        hint: ex.contigHint,
        icon: Atom,
        group: 'Examples' as const,
        keywords: `rfd3 example ${ex.category} ${ex.description}`,
        run: () => go('rfd3'),
      })),
      ...RF3_EXAMPLES.map((ex) => ({
        id: `ex-${ex.id}`,
        label: ex.name,
        hint: ex.hasMsa ? 'with MSA' : 'no MSA',
        icon: Boxes,
        group: 'Examples' as const,
        keywords: `rf3 example ${ex.description}`,
        run: () => go('rf3'),
      })),
    ];

    // Curated subset of templates surfaced as quick-launch items. The full
    // gallery lives at the Templates view (G E), but these popular ones get
    // a dedicated "Templates" group in the palette so the user can load them
    // directly into the matching designer without first navigating to the
    // gallery.
    const POPULAR_TEMPLATE_IDS: string[] = [
      'tpl-rfd3-pdl1-binder',
      'tpl-rfd3-homotrimer',
      'tpl-rfd3-enzyme-graft',
      'tpl-rfd3-motif-scaffold',
      'tpl-rf3-monomer-fold',
      'tpl-rf3-msa-fold',
      'tpl-mpnn-default',
      'tpl-ligand-mpnn',
    ];
    const templateActions: CommandAction[] = POPULAR_TEMPLATE_IDS.flatMap((id) => {
      const t = JOB_TEMPLATES.find((jt) => jt.id === id);
      if (!t) return [];
      const Icon = iconFor(t.icon);
      return [{
        id: `tpl-${t.id}`,
        label: t.title,
        hint: `${t.modelType} · ${t.difficulty}`,
        icon: Icon,
        group: 'Templates' as const,
        keywords: `template ${t.modelType} ${t.category} ${t.tags.join(' ')} ${t.description}`,
        run: () => openTemplate(t),
      }];
    });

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
        hint: `Open the ${DEFAULT_MODEL_TARGET[defaultModel].label} designer`,
        icon: PlayCircle,
        group: 'Actions',
        run: () => {
          if (
            defaultModel === 'protein_mpnn' ||
            defaultModel === 'ligand_mpnn' ||
            defaultModel === 'soluble_mpnn'
          ) {
            setActiveModel(defaultModel);
          }
          go(DEFAULT_MODEL_TARGET[defaultModel].view);
        },
      },
      // Task 15-e — Quick-start action whose label names the user's preferred
      // model. Same target as "Start a new job" but the explicit model name
      // makes it easier to spot in command-palette search.
      {
        id: 'act-quick-start-default',
        label: `Quick start with ${DEFAULT_MODEL_TARGET[defaultModel].label}`,
        hint: `Open the ${DEFAULT_MODEL_TARGET[defaultModel].label} designer (your default model)`,
        icon: DEFAULT_MODEL_TARGET[defaultModel].icon,
        group: 'Actions',
        keywords: `quick start default model ${DEFAULT_MODEL_TARGET[defaultModel].label} ${defaultModel} designer`,
        run: () => {
          if (
            defaultModel === 'protein_mpnn' ||
            defaultModel === 'ligand_mpnn' ||
            defaultModel === 'soluble_mpnn'
          ) {
            setActiveModel(defaultModel);
          }
          go(DEFAULT_MODEL_TARGET[defaultModel].view);
        },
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
        id: 'act-help',
        label: 'Help & Documentation',
        hint: 'Search every help article, CLI ref, model description',
        icon: LifeBuoy,
        group: 'Actions',
        keywords: 'help docs search faq tutorial guide documentation',
        shortcut: 'Shift+?',
        run: () => {
          setCommandOpen(false);
          // Defer one tick so the palette's close transition doesn't conflict
          // with the help overlay mounting.
          window.setTimeout(() => useAppStore.getState().setHelpOpen(true), 0);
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
        run: () => {
          window.open('https://github.com/RosettaCommons/foundry', '_blank', 'noopener');
        },
      },
      {
        id: 'link-docs',
        label: 'Open official docs',
        hint: 'rosettacommons.github.io/foundry',
        icon: BookOpen,
        group: 'Links',
        run: () => {
          window.open('https://rosettacommons.github.io/foundry/', '_blank', 'noopener');
        },
      },
    ];

    return [...quickStartActions, ...nav, ...modelActions, ...exampleActions, ...templateActions, ...actionItems, ...cliActions, ...themeActions, ...linkActions];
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
                    <div className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
                      a.group === 'Quick Start'
                        ? 'icon-badge-20r bg-primary/10 text-primary'
                        : 'text-muted-foreground',
                    )}>
                      <Icon className="h-4 w-4" />
                    </div>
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
            <kbd className="kbd-key-20r rounded border bg-muted px-1 font-mono">⌘K</kbd>
            to toggle ·
            <kbd className="rounded border bg-muted px-1 font-mono">?</kbd>
            for shortcuts ·
            <kbd className="rounded border bg-muted px-1 font-mono">Shift+?</kbd>
            for help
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
