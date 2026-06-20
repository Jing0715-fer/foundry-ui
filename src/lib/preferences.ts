/**
 * User Preferences system (Task 14-d)
 *
 * Persists UI customizations (accent color, density, animations, landing view,
 * default model, sidebar default state, font size, tooltip & confirm-destructive
 * toggles) to localStorage. Applies accent / font-size / density / animations
 * to the DOM via CSS custom properties and body classes.
 *
 * Files in this module are EXCLUSIVE to Task 14-d (no other subagent touches
 * them), so we keep the surface narrow and stable.
 */

export type AccentColor =
  | 'emerald'
  | 'teal'
  | 'rose'
  | 'amber'
  | 'violet'
  | 'orange'
  | 'cyan';

export type Density = 'compact' | 'comfortable';

export type LandingView =
  | 'overview'
  | 'jobs'
  | 'analytics'
  | 'timeline'
  | 'compare'
  | 'pipeline'
  | 'lineage'
  | 'models'
  | 'rfd3'
  | 'rf3'
  | 'mpnn'
  | 'docs'
  | 'settings';

export type DefaultModel =
  | 'rfd3'
  | 'rf3'
  | 'protein_mpnn'
  | 'ligand_mpnn'
  | 'soluble_mpnn';

export type FontSize = 'sm' | 'base' | 'lg';

export interface UserPreferences {
  accent: AccentColor;
  density: Density;
  animationsEnabled: boolean;
  landingView: LandingView;
  defaultModel: DefaultModel;
  sidebarDefaultOpen: boolean;
  /** Separate from animationsEnabled — this respects the OS prefers-reduced-motion setting. */
  reduceMotion: boolean;
  showTooltips: boolean;
  fontSize: FontSize;
  confirmDestructive: boolean;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  accent: 'emerald',
  density: 'comfortable',
  animationsEnabled: true,
  landingView: 'overview',
  defaultModel: 'rfd3',
  sidebarDefaultOpen: true,
  reduceMotion: false,
  showTooltips: true,
  fontSize: 'base',
  confirmDestructive: true,
};

const STORAGE_KEY = 'foundry:preferences';

/**
 * Color presets — each maps to OKLCH values for --primary, --ring and --chart-1.
 * `swatch` is a hex string used for the inline picker preview only (kept stable
 * across light/dark mode so the swatch is always recognizable).
 */
export const ACCENT_PRESETS: Record<
  AccentColor,
  { primary: string; ring: string; chart1: string; label: string; swatch: string }
> = {
  emerald: {
    primary: 'oklch(0.55 0.13 162)',
    ring: 'oklch(0.55 0.13 162)',
    chart1: 'oklch(0.55 0.13 162)',
    label: 'Emerald',
    swatch: '#10b981',
  },
  teal: {
    primary: 'oklch(0.55 0.10 195)',
    ring: 'oklch(0.55 0.10 195)',
    chart1: 'oklch(0.55 0.10 195)',
    label: 'Teal',
    swatch: '#14b8a6',
  },
  rose: {
    primary: 'oklch(0.59 0.20 12)',
    ring: 'oklch(0.59 0.20 12)',
    chart1: 'oklch(0.59 0.20 12)',
    label: 'Rose',
    swatch: '#f43f5e',
  },
  amber: {
    primary: 'oklch(0.70 0.18 60)',
    ring: 'oklch(0.70 0.18 60)',
    chart1: 'oklch(0.70 0.18 60)',
    label: 'Amber',
    swatch: '#f59e0b',
  },
  violet: {
    primary: 'oklch(0.55 0.20 290)',
    ring: 'oklch(0.55 0.20 290)',
    chart1: 'oklch(0.55 0.20 290)',
    label: 'Violet',
    swatch: '#8b5cf6',
  },
  orange: {
    primary: 'oklch(0.65 0.19 50)',
    ring: 'oklch(0.65 0.19 50)',
    chart1: 'oklch(0.65 0.19 50)',
    label: 'Orange',
    swatch: '#f97316',
  },
  cyan: {
    primary: 'oklch(0.60 0.13 200)',
    ring: 'oklch(0.60 0.13 200)',
    chart1: 'oklch(0.60 0.13 200)',
    label: 'Cyan',
    swatch: '#06b6d4',
  },
};

const FONT_SIZE_PX: Record<FontSize, string> = {
  sm: '14px',
  base: '16px',
  lg: '18px',
};

const ACCENT_KEYS = new Set<AccentColor>([
  'emerald',
  'teal',
  'rose',
  'amber',
  'violet',
  'orange',
  'cyan',
]);

const FONT_SIZE_KEYS = new Set<FontSize>(['sm', 'base', 'lg']);
const DENSITY_KEYS = new Set<Density>(['compact', 'comfortable']);
const LANDING_KEYS = new Set<LandingView>([
  'overview',
  'jobs',
  'analytics',
  'timeline',
  'compare',
  'pipeline',
  'lineage',
  'models',
  'rfd3',
  'rf3',
  'mpnn',
  'docs',
  'settings',
]);
const MODEL_KEYS = new Set<DefaultModel>([
  'rfd3',
  'rf3',
  'protein_mpnn',
  'ligand_mpnn',
  'soluble_mpnn',
]);

function isString<T extends string>(v: unknown, set: Set<T>): v is T {
  return typeof v === 'string' && set.has(v as T);
}

function isBoolean(v: unknown): v is boolean {
  return typeof v === 'boolean';
}

/**
 * Reads preferences from localStorage and merges with defaults. Invalid or
 * missing keys fall back to DEFAULT_PREFERENCES values, so this never throws.
 * Safe to call on the server (returns DEFAULT_PREFERENCES if window is undefined).
 */
export function loadPreferences(): UserPreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<Record<string, unknown>>;
    const merged: UserPreferences = { ...DEFAULT_PREFERENCES };
    if (isString(parsed.accent, ACCENT_KEYS)) merged.accent = parsed.accent;
    if (isString(parsed.density, DENSITY_KEYS)) merged.density = parsed.density;
    if (isString(parsed.landingView, LANDING_KEYS)) merged.landingView = parsed.landingView;
    if (isString(parsed.defaultModel, MODEL_KEYS)) merged.defaultModel = parsed.defaultModel;
    if (isString(parsed.fontSize, FONT_SIZE_KEYS)) merged.fontSize = parsed.fontSize;
    if (isBoolean(parsed.animationsEnabled)) merged.animationsEnabled = parsed.animationsEnabled;
    if (isBoolean(parsed.sidebarDefaultOpen)) merged.sidebarDefaultOpen = parsed.sidebarDefaultOpen;
    if (isBoolean(parsed.reduceMotion)) merged.reduceMotion = parsed.reduceMotion;
    if (isBoolean(parsed.showTooltips)) merged.showTooltips = parsed.showTooltips;
    if (isBoolean(parsed.confirmDestructive)) merged.confirmDestructive = parsed.confirmDestructive;
    return merged;
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

/**
 * Persists preferences to localStorage. No-op on the server.
 */
export function savePreferences(prefs: UserPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // localStorage may be unavailable (private mode, quota) — silently ignore.
  }
}

/**
 * Pushes preferences to the DOM:
 * - sets `--primary`, `--ring`, `--chart-1` from the accent preset
 * - sets `--font-size-base` based on fontSize
 * - toggles `density-compact` class on `<body>`
 * - toggles `animations-disabled` class on `<body>` when animationsEnabled is false
 * - toggles `reduce-motion` class on `<body>` when reduceMotion is true
 *
 * Safe to call on the server (no-op).
 */
export function applyPreferencesToDOM(prefs: UserPreferences): void {
  if (typeof window === 'undefined') return;
  const root = document.documentElement;
  const body = document.body;
  if (!root || !body) return;

  const preset = ACCENT_PRESETS[prefs.accent] ?? ACCENT_PRESETS.emerald;
  root.style.setProperty('--primary', preset.primary);
  root.style.setProperty('--ring', preset.ring);
  root.style.setProperty('--chart-1', preset.chart1);

  root.style.setProperty('--font-size-base', FONT_SIZE_PX[prefs.fontSize] ?? FONT_SIZE_PX.base);

  body.classList.toggle('density-compact', prefs.density === 'compact');
  body.classList.toggle('animations-disabled', !prefs.animationsEnabled);
  body.classList.toggle('reduce-motion', prefs.reduceMotion);
  body.classList.toggle('tooltips-disabled', !prefs.showTooltips);
}
