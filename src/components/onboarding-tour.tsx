'use client';

/**
 * Onboarding Tour overlay.
 *
 * Renders a full-screen overlay with a 4-div "spotlight" cutout around the
 * current step's target element (computed via getBoundingClientRect), plus a
 * Framer Motion animated tooltip card placed near the target.
 *
 * Behavior:
 *  - Reads `tourActive` / `tourStep` from the Zustand store.
 *  - When `step.view` is set, calls `setActiveView(view)` before measuring and
 *    waits ~300 ms for the new view to mount.
 *  - Re-measures on window resize and (captured) scroll events.
 *  - Tooltip placement auto-flips when there isn't enough room.
 *  - Esc = skip · ArrowRight = next (or finish) · ArrowLeft = prev.
 *  - Body scroll is locked while the tour is active.
 *  - prefers-reduced-motion disables slide/scale animations.
 *
 * The tour steps themselves are declared in `src/lib/tour-steps.ts`.
 */
import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import * as LucideIcons from 'lucide-react';
import {
  ChevronLeft,
  ChevronRight,
  X,
  Check,
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { TOUR_STEPS, type TourPlacement } from '@/lib/tour-steps';

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}
interface Size {
  width: number;
  height: number;
}

const SPOTLIGHT_PADDING = 8; // px around target the cutout extends
const TOOLTIP_GAP = 16; // px between target rect and tooltip
const VIEWPORT_MARGIN = 16; // px margin from viewport edges
const VIEW_SWITCH_DELAY = 300; // ms to wait after setActiveView before measure

function getTargetRect(target?: string): Rect | null {
  if (!target || typeof document === 'undefined') return null;
  const el = document.querySelector<HTMLElement>(target);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

function fits(
  p: TourPlacement,
  rect: Rect,
  ts: Size,
  vp: Size,
): boolean {
  if (p === 'bottom') return rect.top + rect.height + TOOLTIP_GAP + ts.height < vp.height - VIEWPORT_MARGIN;
  if (p === 'top') return rect.top - TOOLTIP_GAP - ts.height > VIEWPORT_MARGIN;
  if (p === 'left') return rect.left - TOOLTIP_GAP - ts.width > VIEWPORT_MARGIN;
  return rect.left + rect.width + TOOLTIP_GAP + ts.width < vp.width - VIEWPORT_MARGIN;
}

const OPPOSITE: Record<TourPlacement, TourPlacement> = {
  bottom: 'top',
  top: 'bottom',
  left: 'right',
  right: 'left',
};

function resolvePlacement(
  preferred: TourPlacement,
  rect: Rect,
  ts: Size,
  vp: Size,
): TourPlacement {
  if (fits(preferred, rect, ts, vp)) return preferred;
  if (fits(OPPOSITE[preferred], rect, ts, vp)) return OPPOSITE[preferred];
  const order: TourPlacement[] = ['bottom', 'top', 'right', 'left'];
  for (const p of order) {
    if (p !== preferred && p !== OPPOSITE[preferred] && fits(p, rect, ts, vp)) {
      return p;
    }
  }
  return preferred; // give up — keep preferred even if it overflows
}

function placeTooltip(
  p: TourPlacement,
  rect: Rect,
  ts: Size,
  vp: Size,
): { top: number; left: number } {
  let top = 0;
  let left = 0;
  if (p === 'bottom') {
    top = rect.top + rect.height + TOOLTIP_GAP;
    left = rect.left + rect.width / 2 - ts.width / 2;
  } else if (p === 'top') {
    top = rect.top - TOOLTIP_GAP - ts.height;
    left = rect.left + rect.width / 2 - ts.width / 2;
  } else if (p === 'left') {
    top = rect.top + rect.height / 2 - ts.height / 2;
    left = rect.left - TOOLTIP_GAP - ts.width;
  } else {
    top = rect.top + rect.height / 2 - ts.height / 2;
    left = rect.left + rect.width + TOOLTIP_GAP;
  }
  left = Math.max(VIEWPORT_MARGIN, Math.min(left, vp.width - ts.width - VIEWPORT_MARGIN));
  top = Math.max(VIEWPORT_MARGIN, Math.min(top, vp.height - ts.height - VIEWPORT_MARGIN));
  return { top, left };
}

function slideOffset(p: TourPlacement): { x: number; y: number } {
  switch (p) {
    case 'bottom':
      return { x: 0, y: 8 };
    case 'top':
      return { x: 0, y: -8 };
    case 'left':
      return { x: -8, y: 0 };
    case 'right':
      return { x: 8, y: 0 };
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function OnboardingTour() {
  const tourActive = useAppStore((s) => s.tourActive);
  const tourStep = useAppStore((s) => s.tourStep);
  const nextTourStep = useAppStore((s) => s.nextTourStep);
  const prevTourStep = useAppStore((s) => s.prevTourStep);
  const endTour = useAppStore((s) => s.endTour);
  const setTourActive = useAppStore((s) => s.setTourActive);
  const setTourStep = useAppStore((s) => s.setTourStep);
  const setActiveView = useAppStore((s) => s.setActiveView);

  const step = TOUR_STEPS[Math.min(tourStep, TOUR_STEPS.length - 1)];
  const isModal = !step?.target;
  const isFirst = tourStep === 0;
  const isLast = tourStep === TOUR_STEPS.length - 1;

  // Live tooltip element — used to measure its actual size for placement.
  const [tooltipEl, setTooltipEl] = React.useState<HTMLDivElement | null>(null);
  const tooltipRef = React.useCallback((el: HTMLDivElement | null) => {
    setTooltipEl(el);
  }, []);

  const [rect, setRect] = React.useState<Rect | null>(null);
  const [placement, setPlacement] = React.useState<TourPlacement>(
    step?.placement ?? 'bottom',
  );
  const [tooltipPos, setTooltipPos] = React.useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  // "Don't show again" checkbox — defaults to true (write localStorage) on the
  // final step. Unchecking means the auto-tour will fire again next visit.
  const [dontShowAgain, setDontShowAgain] = React.useState(true);
  const [reducedMotion, setReducedMotion] = React.useState(false);

  // Re-measure the current target on demand. Depends on `step` (not
  // `step?.target`) so the React Compiler can preserve memoization.
  const measure = React.useCallback(() => {
    if (!step?.target) {
      setRect(null);
      return;
    }
    setRect(getTargetRect(step.target));
  }, [step]);

  // When the step changes: clear, switch view if needed, wait, then measure.
  React.useEffect(() => {
    if (!tourActive) return;
    let cancelled = false;
    setRect(null);
    setTooltipPos({ top: 0, left: 0 });

    if (step?.view) {
      setActiveView(step.view);
    }
    const id = window.setTimeout(
      () => {
        if (cancelled) return;
        measure();
      },
      step?.view ? VIEW_SWITCH_DELAY : 60,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [tourActive, tourStep, step?.view, step?.target, setActiveView, measure]);

  // After the rect is set AND the tooltip has rendered, compute the actual
  // placement + position synchronously (useLayoutEffect → no flash).
  React.useLayoutEffect(() => {
    if (!rect || isModal || !tooltipEl) return;
    const ts: Size = {
      width: tooltipEl.offsetWidth,
      height: tooltipEl.offsetHeight,
    };
    const vp: Size = {
      width: window.innerWidth,
      height: window.innerHeight,
    };
    const preferred = step?.placement ?? 'bottom';
    const fp = resolvePlacement(preferred, rect, ts, vp);
    setPlacement(fp);
    setTooltipPos(placeTooltip(fp, rect, ts, vp));
  }, [rect, isModal, tooltipEl, step?.placement]);

  // Re-measure on resize and (capture-phase) scroll.
  React.useEffect(() => {
    if (!tourActive) return;
    const handler = () => measure();
    window.addEventListener('resize', handler);
    window.addEventListener('scroll', handler, true);
    return () => {
      window.removeEventListener('resize', handler);
      window.removeEventListener('scroll', handler, true);
    };
  }, [tourActive, measure]);

  // Lock body scroll while the tour is active.
  React.useEffect(() => {
    if (!tourActive) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [tourActive]);

  // Track prefers-reduced-motion.
  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Keyboard navigation.
  React.useEffect(() => {
    if (!tourActive) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        endTour();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (isLast) endTour();
        else nextTourStep();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (!isFirst) prevTourStep();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [tourActive, isFirst, isLast, endTour, nextTourStep, prevTourStep]);

  if (!tourActive || !step) return null;

  // Resolve Lucide icon by name (fallback: Sparkles).
  const IconLib = LucideIcons as unknown as Record<string, React.ElementType>;
  const Icon = step.icon ? (IconLib[step.icon] ?? LucideIcons.Sparkles) : LucideIcons.Sparkles;

  const handleNext = () => {
    if (isLast) {
      // On the final step, respect the "Don't show again" checkbox.
      if (dontShowAgain) {
        endTour(); // writes localStorage
      } else {
        setTourActive(false);
        setTourStep(0);
      }
    } else {
      nextTourStep();
    }
  };
  const handlePrev = () => {
    if (!isFirst) prevTourStep();
  };
  // Skipping always opts out of the auto-tour (writes localStorage).
  const handleSkip = () => endTour();

  // ---- Spotlight (4 dark divs + pulsing border) ---------------------------
  const renderSpotlight = () => {
    if (!rect) {
      // No target yet (still switching views / measuring) — full-screen dim.
      return <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" aria-hidden />;
    }
    const pad = SPOTLIGHT_PADDING;
    const top = Math.max(0, rect.top - pad);
    const left = Math.max(0, rect.left - pad);
    const width = rect.width + pad * 2;
    const height = rect.height + pad * 2;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    return (
      <>
        {/* Top strip */}
        <div
          className="fixed inset-x-0 top-0 bg-black/70 backdrop-blur-sm"
          style={{ height: top }}
          aria-hidden
        />
        {/* Bottom strip */}
        <div
          className="fixed inset-x-0 bg-black/70 backdrop-blur-sm"
          style={{ top: top + height, height: Math.max(0, vh - (top + height)) }}
          aria-hidden
        />
        {/* Left strip */}
        <div
          className="fixed left-0 bg-black/70 backdrop-blur-sm"
          style={{ top, width: left, height }}
          aria-hidden
        />
        {/* Right strip */}
        <div
          className="fixed bg-black/70 backdrop-blur-sm"
          style={{ top, left: left + width, width: Math.max(0, vw - (left + width)), height }}
          aria-hidden
        />
        {/* Pulsing primary border around the cutout */}
        <div
          className="animate-glow-ring pointer-events-none fixed rounded-lg border-4 border-primary"
          style={{ top, left, width, height }}
          aria-hidden
        />
      </>
    );
  };

  // ---- Tooltip motion variants -------------------------------------------
  const slide = slideOffset(placement);
  const tooltipMotion = reducedMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      }
    : {
        initial: { opacity: 0, x: slide.x, y: slide.y },
        animate: { opacity: 1, x: 0, y: 0 },
        exit: { opacity: 0, x: slide.x, y: slide.y },
        transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const },
      };

  const modalMotion = reducedMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      }
    : {
        initial: { opacity: 0, scale: 0.96, y: 8 },
        animate: { opacity: 1, scale: 1, y: 0 },
        exit: { opacity: 0, scale: 0.96, y: 8 },
        transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
      };

  // ---- Progress dots (shared) --------------------------------------------
  const renderDots = () => (
    <div className="mt-4 flex flex-wrap items-center gap-1.5">
      {TOUR_STEPS.map((s, i) => (
        <span
          key={s.id}
          className={`h-2 w-2 rounded-full transition-colors ${
            i < tourStep
              ? 'bg-primary'
              : i === tourStep
                ? 'bg-primary ring-2 ring-primary/30'
                : 'bg-muted-foreground/25'
          }`}
        />
      ))}
    </div>
  );

  // ---- Footer buttons (shared) -------------------------------------------
  const renderFooter = (skipHidden = false) => (
    <div className="mt-4 flex items-center justify-between gap-2">
      {!skipHidden ? (
        <button
          type="button"
          onClick={handleSkip}
          className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
        >
          Skip tour
        </button>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-2">
        {!isFirst && (
          <button
            type="button"
            onClick={handlePrev}
            className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ChevronLeft className="h-4 w-4" /> Prev
          </button>
        )}
        <button
          type="button"
          onClick={handleNext}
          className="inline-flex items-center gap-1 rounded-md bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
        >
          {isLast ? (
            <>
              <Check className="h-4 w-4" /> Got it
            </>
          ) : (
            <>
              Next <ChevronRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[100]"
      role="dialog"
      aria-modal="true"
      aria-label={`Onboarding tour: ${step.title}`}
    >
      {isModal ? (
        // ---- Centered modal (Welcome / Final) -----------------------------
        <AnimatePresence mode="wait">
          <motion.div
            key={step.id}
            className="fixed inset-0 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="w-full max-w-md overflow-hidden rounded-xl border bg-card text-card-foreground shadow-2xl"
              {...modalMotion}
            >
              {/* Gradient header */}
              <div className="relative h-24 bg-gradient-to-br from-primary via-primary to-chart-2">
                <div className="mesh-gradient absolute inset-0 opacity-40" aria-hidden />
                <button
                  type="button"
                  onClick={handleSkip}
                  className="absolute right-3 top-3 rounded-md p-1.5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                  aria-label="Skip tour"
                >
                  <X className="h-4 w-4" />
                </button>
                <div className="absolute -bottom-6 left-6 flex h-14 w-14 items-center justify-center rounded-2xl border bg-card shadow-md">
                  <Icon className="h-7 w-7 text-primary" />
                </div>
              </div>

              <div className="px-6 pb-6 pt-9">
                <div className="mb-2 flex items-center gap-2">
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                    {isFirst ? 'Welcome' : 'Done'} · {tourStep + 1} / {TOUR_STEPS.length}
                  </span>
                </div>
                <h3 className="text-lg font-semibold leading-tight">{step.title}</h3>
                <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">
                  {step.body}
                </p>

                {isLast && (
                  <label className="mt-4 flex cursor-pointer items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={dontShowAgain}
                      onChange={(e) => setDontShowAgain(e.target.checked)}
                      className="accent-[var(--primary)]"
                    />
                    Don&apos;t auto-start this tour on future visits
                  </label>
                )}

                {renderDots()}
                {renderFooter()}
              </div>
            </motion.div>
          </motion.div>
        </AnimatePresence>
      ) : (
        // ---- Spotlight + tooltip ------------------------------------------
        <>
          {renderSpotlight()}
          <AnimatePresence mode="wait">
            {rect && (
              <motion.div
                key={step.id}
                ref={tooltipRef}
                className="fixed z-[101] rounded-xl border bg-card text-card-foreground shadow-2xl"
                style={{
                  top: tooltipPos.top,
                  left: tooltipPos.left,
                  width: 'min(320px, calc(100vw - 32px))',
                }}
                {...tooltipMotion}
              >
                {/* Header */}
                <div className="flex items-start gap-3 border-b p-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1">
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                        {tourStep + 1} / {TOUR_STEPS.length}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold leading-tight">
                      {step.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleSkip}
                    className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    aria-label="Skip tour"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Body */}
                <div className="p-4">
                  <p className="whitespace-pre-line text-sm text-muted-foreground">
                    {step.body}
                  </p>

                  {renderDots()}
                  {renderFooter()}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
}
