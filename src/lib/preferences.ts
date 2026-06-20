/**
 * User Preferences system (Task 14-d, extended in 16-d)
 *
 * Persists UI customizations (accent color, density, animations, landing view,
 * default model, sidebar default state, font size, tooltip & confirm-destructive
 * toggles, optional custom accent color) to localStorage. Applies accent /
 * font-size / density / animations to the DOM via CSS custom properties and
 * body classes.
 *
 * Files in this module are EXCLUSIVE to Task 14-d / 16-d (no other subagent
 * touches them), so we keep the surface narrow and stable.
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

/**
 * Custom accent color override (Task 16-d). When set, this takes precedence
 * over the preset-based accent (the `accent` field remains on record so users
 * can switch back without losing their preset selection).
 *
 * `primary` is a CSS color (typically a `#rrggbb` hex string). `label` is a
 * short human-readable label shown in the Settings UI.
 */
export interface CustomAccent {
  primary: string;
  label: string;
}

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
  /** Optional custom accent color that overrides the preset-based accent. */
  customAccent?: CustomAccent;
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
  customAccent: undefined,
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
 * Accepts `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgba(...)`, `oklch(...)`, named colors.
 * We intentionally keep this permissive — the DOM apply step will simply refuse
 * to use a value if the browser can't parse it.
 */
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const FUNCTION_COLOR_RE = /^(oklch|oklab|rgb|rgba|hsl|hsla|lab|lch|color)\([^)]+\)$/i;
const NAMED_COLOR_RE = /^[a-z]+$/i;

export function isValidColor(v: unknown): v is string {
  if (typeof v !== 'string' || v.length === 0 || v.length > 64) return false;
  const trimmed = v.trim();
  if (HEX_COLOR_RE.test(trimmed)) return true;
  if (FUNCTION_COLOR_RE.test(trimmed)) return true;
  if (NAMED_COLOR_RE.test(trimmed) && trimmed.length <= 24) return true;
  return false;
}

function isCustomAccent(v: unknown): v is CustomAccent {
  if (typeof v !== 'object' || v === null) return false;
  const obj = v as Record<string, unknown>;
  return isValidColor(obj.primary) && typeof obj.label === 'string' && obj.label.length > 0;
}

/**
 * Converts a `#rrggbb` hex color to an `oklch(L C H)` string using a minimal
 * sRGB→OKLCH conversion. If anything goes wrong (bad input, NaN, etc.), we
 * fall back to returning the hex string itself — modern browsers happily
 * accept `#hex` for CSS custom properties, so the apply step still works.
 */
export function hexToOklch(hex: string): string {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return hex;
  const int = parseInt(m[1], 16);
  const r = ((int >> 16) & 0xff) / 255;
  const g = ((int >> 8) & 0xff) / 255;
  const b = (int & 0xff) / 255;

  // sRGB → linear
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lr = lin(r);
  const lg = lin(g);
  const lb = lin(b);

  // linear sRGB → LMS (Björn Ottosson's matrix), then OKLab via cube roots
  const L = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const M = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const S = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const lCbrt = Math.cbrt(L);
  const mCbrt = Math.cbrt(M);
  const sCbrt = Math.cbrt(S);

  const labL = 0.2104542553 * lCbrt + 0.793617785 * mCbrt - 0.0040720468 * sCbrt;
  const labA = 1.9779984951 * lCbrt - 2.428592205 * mCbrt + 0.4505937099 * sCbrt;
  const labB = 0.0259040371 * lCbrt + 0.7827717662 * mCbrt - 0.808675766 * sCbrt;

  const C = Math.sqrt(labA * labA + labB * labB);
  const H = (Math.atan2(labB, labA) * 180) / Math.PI;
  const h = H < 0 ? H + 360 : H;

  if (!Number.isFinite(labL) || !Number.isFinite(C) || !Number.isFinite(h)) {
    return hex;
  }
  return `oklch(${labL.toFixed(4)} ${C.toFixed(4)} ${h.toFixed(2)})`;
}

/**
 * Returns a copy of `prefs` with `customAccent` cleared. Pure helper — does
 * NOT persist or touch the DOM.
 */
export function clearCustomAccent(prefs: UserPreferences): UserPreferences {
  return { ...prefs, customAccent: undefined };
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
    if (isCustomAccent(parsed.customAccent)) {
      merged.customAccent = { primary: parsed.customAccent.primary, label: parsed.customAccent.label };
    }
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

  if (prefs.customAccent && isValidColor(prefs.customAccent.primary)) {
    // Custom accent — convert hex to OKLCH when possible (falls back to the
    // raw hex value, which CSS custom properties also accept).
    const primary = hexToOklch(prefs.customAccent.primary);
    root.style.setProperty('--primary', primary);
    root.style.setProperty('--ring', primary);
    root.style.setProperty('--chart-1', primary);
  } else {
    const preset = ACCENT_PRESETS[prefs.accent] ?? ACCENT_PRESETS.emerald;
    root.style.setProperty('--primary', preset.primary);
    root.style.setProperty('--ring', preset.ring);
    root.style.setProperty('--chart-1', preset.chart1);
  }

  root.style.setProperty('--font-size-base', FONT_SIZE_PX[prefs.fontSize] ?? FONT_SIZE_PX.base);

  body.classList.toggle('density-compact', prefs.density === 'compact');
  body.classList.toggle('animations-disabled', !prefs.animationsEnabled);
  body.classList.toggle('reduce-motion', prefs.reduceMotion);
  body.classList.toggle('tooltips-disabled', !prefs.showTooltips);
}
