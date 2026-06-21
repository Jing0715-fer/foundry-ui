/**
 * Onboarding tour step definitions for Foundry UI.
 *
 * The tour is implemented in `src/components/onboarding-tour.tsx`; this module
 * only declares the ordered list of steps. Each step either:
 *   • has no `target` → renders as a centered modal (used for Welcome / Final),
 *   • or has a `target` CSS selector → renders a spotlight cutout + tooltip.
 *
 * When `view` is set, the tour calls `setActiveView(view)` before showing the
 * tooltip and waits ~300 ms for the new view to render before measuring the
 * target's position.
 *
 * Selectors used here target stable, existing elements:
 *   - `aside`               → the sidebar (unique on the page)
 *   - `[aria-label="Open command palette"]` → the header search button
 *   - `[data-tour="overview-hero"]` & `[data-tour="models-grid"]`
 *                            → attributes added to `overview.tsx`
 *   - `main`                → the active-view content area (used for view
 *                             switching steps; whatever view is currently
 *                             active lives inside `<main>`)
 */
import type { AppView } from '@/lib/store';

export type TourPlacement = 'bottom' | 'top' | 'left' | 'right';

export interface TourStep {
  /** Stable id (used as React key + for analytics if ever wired up). */
  id: string;
  /** CSS selector for the element to spotlight. Empty/undefined → centered modal. */
  target?: string;
  /** Tooltip heading. */
  title: string;
  /** Tooltip body copy (plain text — rendered with whitespace-pre-line). */
  body: string;
  /** If set, switch to this view before measuring the target. */
  view?: AppView;
  /** Preferred tooltip placement (auto-flips if not enough space). */
  placement?: TourPlacement;
  /** Lucide icon name to render next to the title. */
  icon?: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to Foundry UI',
    body: "Let's take a quick 30-second tour of the main views and features. You can skip at any time — the tour won't bother you again unless you reopen it from the header.",
    icon: 'Sparkles',
  },
  {
    id: 'sidebar',
    target: 'aside',
    title: 'Sidebar navigation',
    body: 'Use the sidebar to switch between the Overview, designers, Jobs, Compare, Timeline, Pipeline Builder, Checkpoints, Docs and Settings.',
    placement: 'right',
    icon: 'LayoutDashboard',
  },
  {
    id: 'overview-hero',
    target: '[data-tour="overview-hero"]',
    view: 'overview',
    title: 'Overview dashboard',
    body: 'The Overview shows your dashboard with installed-checkpoint stats, running/completed jobs, and quick-action buttons for the three main designers.',
    placement: 'bottom',
    icon: 'LayoutDashboard',
  },
  {
    id: 'models-grid',
    target: '[data-tour="models-grid"]',
    view: 'overview',
    title: 'Six models, four categories',
    body: 'Foundry supports 6 models across 4 categories — design (RFD3 / RFD3NA), folding (RF3), inverse folding (ProteinMPNN / LigandMPNN / SolubleMPNN). Click any card to jump to its designer.',
    placement: 'top',
    icon: 'Boxes',
  },
  {
    id: 'command-palette',
    target: '[aria-label="Open command palette"]',
    title: 'Command palette',
    body: 'Press Cmd+K (or Ctrl+K) anytime to open the command palette — jump to views, run CLI commands, switch themes, and more without touching the mouse.',
    placement: 'bottom',
    icon: 'Command',
  },
  {
    id: 'rfd3-designer',
    target: 'main',
    view: 'rfd3',
    title: 'RFD3 Designer',
    body: 'Design de novo protein backbones with RFdiffusion3 — pick an example, edit the JSON input spec, validate, and run. Supports contigs, hotspots, symmetries and motifs.',
    placement: 'right',
    icon: 'Atom',
  },
  {
    id: 'rf3-folder',
    target: 'main',
    view: 'rf3',
    title: 'RF3 Folder',
    body: 'Predict structures from sequences with RosettaFold3. Choose Latest / Preprint / Benchmark checkpoints, optionally supply an MSA, and inspect pTM / pLDDT confidence.',
    placement: 'right',
    icon: 'Boxes',
  },
  {
    id: 'mpnn-designer',
    target: 'main',
    view: 'mpnn',
    title: 'MPNN Inverse Folder',
    body: 'Inverse-fold backbones to sequences with the MPNN family — ProteinMPNN, LigandMPNN (handles non-protein atoms) and SolubleMPNN (tuned for soluble expression).',
    placement: 'right',
    icon: 'Workflow',
  },
  {
    id: 'jobs-view',
    target: 'main',
    view: 'jobs',
    title: 'Jobs view',
    body: 'All your runs live here — queue, history, live logs (streamed over WebSocket), and per-job result metrics / output files.',
    placement: 'right',
    icon: 'ListChecks',
  },
  {
    id: 'compare-view',
    target: 'main',
    view: 'compare',
    title: 'Compare Jobs',
    body: 'Pick 2–3 completed jobs to compare side-by-side — metric table, radar chart, duration bars and output-file summary. Best values are highlighted automatically.',
    placement: 'right',
    icon: 'ArrowLeftRight',
  },
  {
    id: 'pipeline-builder',
    target: 'main',
    view: 'pipeline',
    title: 'Pipeline Builder',
    body: 'Chain multiple jobs into a multi-stage pipeline (e.g. RFD3 → MPNN → RF3). Pick from pre-built templates, edit per-stage JSON, save/load to localStorage, and simulate the full run.',
    placement: 'right',
    icon: 'Workflow',
  },
  {
    id: 'final',
    title: "You're all set!",
    body: 'That covers the highlights. Check the Docs view for the full CLI reference (foundry / rfd3 / rf3 / mpnn) and copy-pasteable example commands. You can re-take this tour anytime from the header — look for the "Take tour" button.',
    icon: 'CheckCircle2',
  },
];

export const TOUR_STEP_COUNT = TOUR_STEPS.length;
