'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpDown,
  Copy,
  ExternalLink,
  FileText,
  LifeBuoy,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppStore, type AppView } from '@/lib/store';
import {
  HELP_ARTICLES,
  HELP_ARTICLES_BY_CATEGORY,
  HELP_CATEGORY_LABELS,
  getArticleById,
  getPopularArticles,
  type HelpArticle,
  type HelpCategory,
} from '@/lib/help-content';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Tiny markdown-ish renderer
// ---------------------------------------------------------------------------

/** Parse a tiny markdown subset (see help-content.ts docstring) into React nodes. */
function renderMarkdown(body: string): React.ReactNode[] {
  const lines = body.split('\n');
  const out: React.ReactNode[] = [];
  let i = 0;
  let key = 0;
  const nextKey = () => `md-${key++}`;

  // Inline formatter: `code`, **bold**
  const inline = (text: string): React.ReactNode => {
    const nodes: React.ReactNode[] = [];
    // Tokenize: split on `…` and **…** while preserving delimiters.
    const regex = /(`[^`]+`|\*\*[^*]+\*\*)/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let k = 0;
    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        nodes.push(text.slice(lastIndex, match.index));
      }
      const token = match[0];
      if (token.startsWith('`')) {
        nodes.push(
          <code
            key={`inl-${k++}`}
            className="rounded bg-slate-900/90 px-1 py-0.5 font-mono text-[0.85em] text-slate-100 dark:bg-slate-800"
          >
            {token.slice(1, -1)}
          </code>,
        );
      } else if (token.startsWith('**')) {
        nodes.push(
          <strong key={`inl-${k++}`} className="font-semibold">
            {token.slice(2, -2)}
          </strong>,
        );
      }
      lastIndex = match.index + token.length;
    }
    if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
    return nodes;
  };

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i++;
      }
      i++; // consume closing ```
      out.push(
        <pre
          key={nextKey()}
          className="my-3 overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-xs leading-relaxed text-slate-100 dark:bg-slate-950"
        >
          <code>{buf.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      if (level === 1) {
        out.push(
          <h2 key={nextKey()} className="mt-4 mb-2 text-base font-semibold text-foreground">
            {inline(text)}
          </h2>,
        );
      } else if (level === 2) {
        out.push(
          <h3 key={nextKey()} className="mt-4 mb-2 text-sm font-semibold text-foreground">
            {inline(text)}
          </h3>,
        );
      } else {
        out.push(
          <h4 key={nextKey()} className="mt-3 mb-1 text-sm font-medium text-foreground/90">
            {inline(text)}
          </h4>,
        );
      }
      i++;
      continue;
    }

    // Tables — `| col | col |` rows separated by `| --- | --- |` divider
    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      if (tableLines.length >= 2 && /^\|[\s:|-]+\|$/.test(tableLines[1].replace(/\s+/g, '')) === false) {
        // Detect divider: second row contains only -, :, |, spaces
        const dividerRe = /^\|?[\s:|-]+\|?$/;
        const hasDivider = dividerRe.test(tableLines[1]);
        if (tableLines.length >= 2 && hasDivider) {
          const headerCells = tableLines[0].slice(1, -1).split('|').map((c) => c.trim());
          const bodyRows = tableLines.slice(2).map((r) => r.slice(1, -1).split('|').map((c) => c.trim()));
          out.push(
            <div key={nextKey()} className="my-3 overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border">
                    {headerCells.map((c, ci) => (
                      <th key={ci} className="px-2 py-1.5 text-left font-semibold text-foreground">
                        {inline(c)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bodyRows.map((row, ri) => (
                    <tr key={ri} className="border-b border-border/60 last:border-0">
                      {row.map((c, ci) => (
                        <td key={ci} className="px-2 py-1.5 align-top text-foreground/90">
                          {inline(c)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>,
          );
          continue;
        }
      }
      // fall through — treat each as a normal line
      for (const tl of tableLines) {
        out.push(
          <p key={nextKey()} className="my-1.5 text-sm leading-relaxed text-foreground/90">
            {inline(tl)}
          </p>,
        );
      }
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('> ')) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        buf.push(lines[i].trim().slice(2));
        i++;
      }
      out.push(
        <blockquote
          key={nextKey()}
          className="my-3 border-l-2 border-primary/60 bg-primary/5 px-3 py-2 text-sm italic text-foreground/80"
        >
          {inline(buf.join(' '))}
        </blockquote>,
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      out.push(
        <ul key={nextKey()} className="my-2 list-disc space-y-1 pl-5 text-sm text-foreground/90">
          {items.map((it, ii) => (
            <li key={ii}>{inline(it)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      out.push(
        <ol key={nextKey()} className="my-2 list-decimal space-y-1 pl-5 text-sm text-foreground/90">
          {items.map((it, ii) => (
            <li key={ii}>{inline(it)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Blank line — paragraph separator
    if (line.trim() === '') {
      i++;
      continue;
    }

    // Paragraph (accumulate consecutive non-blank, non-special lines)
    const buf: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('> ') &&
      !(lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|'))
    ) {
      buf.push(lines[i]);
      i++;
    }
    out.push(
      <p key={nextKey()} className="my-1.5 text-sm leading-relaxed text-foreground/90">
        {inline(buf.join(' '))}
      </p>,
    );
  }

  return out;
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

interface SearchResult {
  article: HelpArticle;
  score: number;
  /** Snippet of the body to display in results, truncated to ~140 chars. */
  snippet: string;
}

function normalize(s: string): string {
  return s.toLowerCase();
}

/** Very small fuzzy matcher: returns true if every char of `needle` appears in
 *  `haystack` in order (subsequence match). Useful for typing "rfd3" → matches
 *  "RFdiffusion3". */
function fuzzySubseq(haystack: string, needle: string): boolean {
  if (needle.length === 0) return true;
  let hi = 0;
  for (let ni = 0; ni < needle.length; ni++) {
    const c = needle[ni];
    let found = false;
    while (hi < haystack.length) {
      if (haystack[hi] === c) {
        found = true;
        hi++;
        break;
      }
      hi++;
    }
    if (!found) return false;
  }
  return true;
}

function buildSnippet(body: string, query: string): string {
  // Find the first occurrence of any query word in the body and return a
  // window around it. Fall back to the first paragraph.
  const q = query.trim().toLowerCase();
  if (!q) {
    const firstPara = body.split('\n\n')[0] ?? '';
    return firstPara.replace(/[#*`]/g, '').slice(0, 160);
  }
  const lower = body.toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  let bestIdx = -1;
  for (const w of words) {
    const idx = lower.indexOf(w);
    if (idx >= 0 && (bestIdx === -1 || idx < bestIdx)) bestIdx = idx;
  }
  if (bestIdx === -1) {
    const firstPara = body.split('\n\n')[0] ?? '';
    return firstPara.replace(/[#*`]/g, '').slice(0, 160);
  }
  const start = Math.max(0, bestIdx - 40);
  const end = Math.min(body.length, bestIdx + 120);
  const raw = body.slice(start, end).replace(/[#*`]/g, '').replace(/\n+/g, ' ');
  return (start > 0 ? '…' : '') + raw + (end < body.length ? '…' : '');
}

function searchArticles(query: string, category: HelpCategory | 'all'): SearchResult[] {
  const q = query.trim().toLowerCase();
  const pool =
    category === 'all'
      ? HELP_ARTICLES
      : HELP_ARTICLES_BY_CATEGORY[category] ?? [];

  if (!q) {
    return pool.map((article) => ({
      article,
      score: 0,
      snippet: buildSnippet(article.body, ''),
    }));
  }

  const results: SearchResult[] = [];
  for (const article of pool) {
    const title = normalize(article.title);
    const excerpt = normalize(article.excerpt);
    const keywords = article.keywords.map(normalize).join(' ');
    const body = normalize(article.body);
    const keywordArr = article.keywords.map(normalize);

    let score = 0;
    let matched = false;

    // Title — highest weight, both substring and fuzzy
    if (title.includes(q)) {
      score += 100 + (q.length / title.length) * 20;
      matched = true;
    } else if (fuzzySubseq(title, q)) {
      score += 50;
      matched = true;
    }

    // Keyword exact match
    if (keywords.includes(q)) {
      score += 60;
      matched = true;
    }
    // Individual keyword substring
    for (const k of keywordArr) {
      if (k.includes(q) || q.includes(k)) {
        score += 20;
        matched = true;
      }
    }

    // Excerpt
    if (excerpt.includes(q)) {
      score += 25;
      matched = true;
    } else if (fuzzySubseq(excerpt, q)) {
      score += 10;
      matched = true;
    }

    // Body
    if (body.includes(q)) {
      score += 12;
      matched = true;
    } else if (fuzzySubseq(body, q)) {
      score += 4;
      matched = true;
    }

    // Per-word matching (multi-word queries)
    const words = q.split(/\s+/).filter(Boolean);
    if (words.length > 1) {
      for (const w of words) {
        if (title.includes(w)) score += 8;
        else if (keywords.includes(w)) score += 5;
        else if (excerpt.includes(w)) score += 3;
        else if (body.includes(w)) score += 1;
      }
      matched = true; // multi-word queries are forgiving
    }

    if (matched) {
      results.push({
        article,
        score,
        snippet: buildSnippet(article.body, q),
      });
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results;
}

// ---------------------------------------------------------------------------
// Highlight helper
// ---------------------------------------------------------------------------

function highlight(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const words = q.split(/\s+/).filter(Boolean).map((w) => w.toLowerCase());
  if (words.length === 0) return text;

  // Build a regex that matches any query word (escaped).
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(re);
  return parts.map((part, i) =>
    re.test(part) ? (
      <mark
        key={i}
        className="rounded-sm bg-yellow-200 px-0.5 text-inherit dark:bg-yellow-900/50"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const CATEGORY_ORDER: HelpCategory[] = [
  'getting-started',
  'rfd3',
  'rf3',
  'mpnn',
  'pipeline',
  'cli',
  'troubleshooting',
  'faq',
];

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function HelpOverlay() {
  const open = useAppStore((s) => s.helpOpen);
  const setOpen = useAppStore((s) => s.setHelpOpen);
  const setActiveView = useAppStore((s) => s.setActiveView);

  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState<HelpCategory | 'all'>('all');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [mobileViewArticle, setMobileViewArticle] = React.useState(false);

  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const resultsRef = React.useRef<HTMLUListElement | null>(null);

  // Reduced motion preference (Framer Motion will respect it via useReducedMotion
  // but we also use the boolean to swap variants explicitly).
  const reducedMotion = usePrefersReducedMotion();

  // Reset internal state when opening.
  React.useEffect(() => {
    if (open) {
      setQuery('');
      setCategory('all');
      setSelectedId(null);
      setActiveIndex(0);
      setMobileViewArticle(false);
      // Focus the search input on next tick (after the dialog mounts).
      const id = window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  // Compute results whenever query/category changes.
  const results = React.useMemo(() => searchArticles(query, category), [query, category]);

  // Default selection: first result, or the most popular article when no query.
  React.useEffect(() => {
    if (results.length === 0) {
      setSelectedId(null);
      setActiveIndex(0);
      return;
    }
    setActiveIndex((prev) => Math.min(prev, results.length - 1));
    // Only auto-select when nothing is selected.
    setSelectedId((prev) => prev ?? results[0].article.id);
  }, [results]);

  // When user has typed a query and the first result changes, follow it.
  React.useEffect(() => {
    if (query.trim() && results.length > 0) {
      setSelectedId(results[0].article.id);
      setActiveIndex(0);
    }
  }, [query, results]);

  // Scroll the active result into view.
  React.useEffect(() => {
    if (!resultsRef.current) return;
    const el = resultsRef.current.querySelector<HTMLElement>(
      `[data-result-index="${activeIndex}"]`,
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  // Esc to close (handled here, not just in the command palette, because we
  // want it to fire even when the command palette is closed).
  // ArrowUp / ArrowDown / Enter are bound to the input.
  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (mobileViewArticle) {
        setMobileViewArticle(false);
        return;
      }
      setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = results[activeIndex];
      if (target) {
        setSelectedId(target.article.id);
        setMobileViewArticle(true);
      }
      return;
    }
  };

  const selectedArticle = selectedId ? getArticleById(selectedId) : null;

  const popularArticles = React.useMemo(() => getPopularArticles(5), []);
  const isShowingPopular = query.trim() === '' && category === 'all';

  // Counts per category for the sidebar chips.
  const categoryCounts = React.useMemo(() => {
    const counts: Record<HelpCategory, number> = {
      'getting-started': 0,
      rfd3: 0,
      rf3: 0,
      mpnn: 0,
      pipeline: 0,
      cli: 0,
      troubleshooting: 0,
      faq: 0,
    };
    for (const a of HELP_ARTICLES) counts[a.category]++;
    return counts;
  }, []);

  const panelMotion = reducedMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      }
    : {
        initial: { opacity: 0, y: -16, scale: 0.98 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: -16, scale: 0.98 },
        transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const },
      };

  const backdropMotion = reducedMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      }
    : {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.18 },
      };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="help-backdrop"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-3 backdrop-blur-sm sm:p-6"
          {...backdropMotion}
          onClick={(e) => {
            // Click on the backdrop (not inside the panel) closes.
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <motion.div
            key="help-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Help and documentation search"
            className="glass-strong relative mx-auto flex w-full max-w-5xl flex-col overflow-hidden rounded-2xl shadow-2xl"
            style={{ maxHeight: '80vh' }}
            {...panelMotion}
          >
            {/* Header — search input */}
            <div className="flex items-center gap-3 border-b px-4 py-3 sm:px-6">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <LifeBuoy className="h-4.5 w-4.5" aria-hidden />
              </div>
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Search help, docs, CLI, models…"
                  aria-label="Search help articles"
                  aria-controls="help-results-list"
                  aria-activedescendant={
                    results[activeIndex] ? `help-result-${activeIndex}` : undefined
                  }
                  className="h-11 w-full rounded-lg border bg-background/60 pl-10 pr-10 text-base text-foreground shadow-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      inputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                )}
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setOpen(false)}
                aria-label="Close help panel"
                className="shrink-0"
              >
                <span className="hidden sm:inline">Close</span>
                <kbd className="ml-1 hidden rounded border bg-muted px-1 font-mono text-[10px] sm:inline">
                  Esc
                </kbd>
                <X className="h-4 w-4 sm:hidden" aria-hidden />
              </Button>
            </div>

            {/* Body — 3-column on lg, stacked on mobile */}
            <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
              {/* Sidebar — categories */}
              <nav
                aria-label="Filter by category"
                className="hidden w-48 shrink-0 flex-col gap-1 border-r bg-background/30 p-3 lg:flex"
              >
                <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Categories
                </div>
                <CategoryChip
                  label="All articles"
                  count={HELP_ARTICLES.length}
                  active={category === 'all'}
                  onClick={() => setCategory('all')}
                />
                {CATEGORY_ORDER.map((cat) => (
                  <CategoryChip
                    key={cat}
                    label={HELP_CATEGORY_LABELS[cat]}
                    count={categoryCounts[cat]}
                    active={category === cat}
                    onClick={() => setCategory(cat)}
                  />
                ))}
                <div className="mt-auto px-2 pt-3 text-[10px] text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <ArrowUpDown className="h-3 w-3" aria-hidden />
                    <span>
                      <kbd className="rounded border bg-muted px-1 font-mono">↑</kbd>{' '}
                      <kbd className="rounded border bg-muted px-1 font-mono">↓</kbd>{' '}
                      to navigate
                    </span>
                  </div>
                  <div className="mt-1">
                    <kbd className="rounded border bg-muted px-1 font-mono">Enter</kbd>{' '}
                    to open
                  </div>
                </div>
              </nav>

              {/* Results list */}
              <div className="flex min-w-0 flex-1 flex-col">
                {/* Mobile category chips */}
                <div className="flex gap-1.5 overflow-x-auto border-b px-3 py-2 lg:hidden">
                  <MobileCategoryChip
                    label="All"
                    count={HELP_ARTICLES.length}
                    active={category === 'all'}
                    onClick={() => setCategory('all')}
                  />
                  {CATEGORY_ORDER.map((cat) => (
                    <MobileCategoryChip
                      key={cat}
                      label={HELP_CATEGORY_LABELS[cat]}
                      count={categoryCounts[cat]}
                      active={category === cat}
                      onClick={() => setCategory(cat)}
                    />
                  ))}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto" role="region" aria-label="Search results">
                  {isShowingPopular ? (
                    <PopularArticles
                      articles={popularArticles}
                      activeIndex={activeIndex}
                      onSelect={(id, idx) => {
                        setSelectedId(id);
                        setActiveIndex(idx);
                        setMobileViewArticle(true);
                      }}
                    />
                  ) : results.length === 0 ? (
                    <NoResults query={query} onOpenDocs={() => setActiveView('docs')} />
                  ) : (
                    <ul
                      id="help-results-list"
                      ref={resultsRef}
                      role="listbox"
                      aria-label="Help articles"
                      className="divide-y divide-border/60"
                    >
                      {results.map((r, idx) => {
                        const isActive = idx === activeIndex;
                        const isSelected = r.article.id === selectedId;
                        return (
                          <li
                            key={r.article.id}
                            data-result-index={idx}
                            role="option"
                            id={`help-result-${idx}`}
                            aria-selected={isSelected}
                          >
                            <button
                              type="button"
                              onMouseEnter={() => setActiveIndex(idx)}
                              onClick={() => {
                                setSelectedId(r.article.id);
                                setActiveIndex(idx);
                                setMobileViewArticle(true);
                              }}
                              className={cn(
                                'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors sm:px-6',
                                'border-l-2 hover:bg-accent/50',
                                isActive
                                  ? 'bg-accent border-primary'
                                  : 'border-transparent',
                              )}
                            >
                              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                                <FileText className="h-3.5 w-3.5" aria-hidden />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="truncate text-sm font-medium text-foreground">
                                    {highlight(r.article.title, query)}
                                  </span>
                                  <CategoryBadge category={r.article.category} />
                                </div>
                                <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                                  {highlight(r.article.excerpt, query)}
                                </p>
                                {query.trim() && (
                                  <p className="mt-1 line-clamp-1 text-[11px] text-muted-foreground/80">
                                    {highlight(r.snippet, query)}
                                  </p>
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              {/* Right panel — article preview (desktop) */}
              <aside
                aria-label="Article preview"
                className="hidden w-[42%] min-w-0 shrink-0 flex-col border-l bg-background/30 lg:flex"
              >
                {selectedArticle ? (
                  <ArticlePanel
                    article={selectedArticle}
                    query={query}
                    onNavigate={(view) => {
                      setActiveView(view);
                      setOpen(false);
                    }}
                    onSelectRelated={(id) => {
                      setSelectedId(id);
                      setActiveIndex(0);
                      setQuery('');
                    }}
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
                    <div>
                      <LifeBuoy className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" aria-hidden />
                      <p>Select an article to read it here.</p>
                      <p className="mt-1 text-xs">
                        Or press <kbd className="rounded border bg-muted px-1 font-mono">↑</kbd>{' '}
                        <kbd className="rounded border bg-muted px-1 font-mono">↓</kbd> and{' '}
                        <kbd className="rounded border bg-muted px-1 font-mono">Enter</kbd>.
                      </p>
                    </div>
                  </div>
                )}
              </aside>
            </div>

            {/* Mobile article modal — slides over the results when a result is tapped */}
            <AnimatePresence>
              {mobileViewArticle && selectedArticle && (
                <motion.div
                  key="mobile-article"
                  className="absolute inset-0 z-10 flex flex-col bg-background lg:hidden"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 24 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="flex items-center justify-between border-b px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setMobileViewArticle(false)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                      aria-label="Back to search results"
                    >
                      <X className="h-4 w-4" aria-hidden />
                      Results
                    </button>
                    <CategoryBadge category={selectedArticle.category} />
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto p-4">
                    <ArticleBody
                      article={selectedArticle}
                      onNavigate={(view) => {
                        setActiveView(view);
                        setOpen(false);
                      }}
                      onSelectRelated={(id) => {
                        setSelectedId(id);
                        setActiveIndex(0);
                        setQuery('');
                      }}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function CategoryChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors',
        active
          ? 'bg-primary/10 font-medium text-primary'
          : 'text-foreground/80 hover:bg-accent/60 hover:text-foreground',
      )}
    >
      <span className="truncate">{label}</span>
      <span
        className={cn(
          'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
          active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
        )}
      >
        {count}
      </span>
    </button>
  );
}

function MobileCategoryChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors',
        active
          ? 'border-primary bg-primary/10 font-medium text-primary'
          : 'border-border bg-background text-foreground/80',
      )}
    >
      <span className="truncate">{label}</span>
      <span className="text-[10px] tabular-nums text-muted-foreground">{count}</span>
    </button>
  );
}

function CategoryBadge({ category }: { category: HelpCategory }) {
  return (
    <Badge
      variant="outline"
      className="shrink-0 border-primary/30 bg-primary/5 text-[10px] text-primary"
    >
      {HELP_CATEGORY_LABELS[category]}
    </Badge>
  );
}

function PopularArticles({
  articles,
  activeIndex,
  onSelect,
}: {
  articles: HelpArticle[];
  activeIndex: number;
  onSelect: (id: string, idx: number) => void;
}) {
  return (
    <div className="p-4 sm:p-6">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Search className="h-3.5 w-3.5 text-primary" aria-hidden />
        Popular articles
      </div>
      <p className="mb-4 text-xs text-muted-foreground">
        Type to search all articles, or pick one below to get started.
      </p>
      <ul role="listbox" aria-label="Popular articles" className="divide-y divide-border/60">
        {articles.map((a, idx) => (
          <li key={a.id} role="option" aria-selected={idx === activeIndex}>
            <button
              type="button"
              onMouseEnter={() => onSelect(a.id, idx)}
              onClick={() => onSelect(a.id, idx)}
              className={cn(
                'flex w-full items-start gap-3 px-3 py-3 text-left transition-colors hover:bg-accent/50',
                'border-l-2',
                idx === activeIndex ? 'border-primary bg-accent' : 'border-transparent',
              )}
            >
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <FileText className="h-3.5 w-3.5" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-medium text-foreground">{a.title}</span>
                  <CategoryBadge category={a.category} />
                </div>
                <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{a.excerpt}</p>
              </div>
              <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NoResults({
  query,
  onOpenDocs,
}: {
  query: string;
  onOpenDocs: () => void;
}) {
  return (
    <div className="flex h-full items-center justify-center p-8 text-center">
      <div className="max-w-sm">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Search className="h-4 w-4" aria-hidden />
        </div>
        <p className="text-sm font-medium text-foreground">
          No articles found for &ldquo;{query}&rdquo;
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Try a different search term, or browse the full documentation in the Docs view.
        </p>
        <Button variant="outline" size="sm" className="mt-3 gap-1.5" onClick={onOpenDocs}>
          <FileText className="h-3.5 w-3.5" aria-hidden />
          Open Docs view
        </Button>
      </div>
    </div>
  );
}

function ArticlePanel({
  article,
  query,
  onNavigate,
  onSelectRelated,
}: {
  article: HelpArticle;
  query: string;
  onNavigate: (view: AppView) => void;
  onSelectRelated: (id: string) => void;
}) {
  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  // Scroll to top whenever the article changes.
  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [article.id]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ArticleToolbar article={article} onNavigate={onNavigate} />
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-6">
        <ArticleBody
          article={article}
          onNavigate={onNavigate}
          onSelectRelated={onSelectRelated}
        />
        {query.trim() && (
          <p className="sr-only" aria-live="polite">
            Showing article for search query: {query}
          </p>
        )}
      </div>
    </div>
  );
}

function ArticleToolbar({
  article,
  onNavigate,
}: {
  article: HelpArticle;
  onNavigate: (view: AppView) => void;
}) {
  const copyArticle = async () => {
    try {
      await navigator.clipboard.writeText(article.body);
      toast.success('Article copied to clipboard', {
        description: article.title,
      });
    } catch {
      toast.error('Could not copy article', {
        description: 'Clipboard API unavailable in this browser.',
      });
    }
  };

  const printArticle = () => {
    // Print the whole panel — the dialog is the topmost layer so the browser
    // will print only the visible (overlaid) content.
    toast.info('Opening print dialog…', {
      description: 'Tip: choose "Save as PDF" to export this article.',
    });
    window.setTimeout(() => window.print(), 200);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 border-b bg-background/40 px-4 py-2.5 sm:px-6">
      <CategoryBadge category={article.category} />
      <div className="ml-auto flex items-center gap-1.5">
        {article.relatedView && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs"
            onClick={() => onNavigate(article.relatedView as AppView)}
            aria-label={`Open the ${article.relatedView} view`}
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            Open {article.relatedView}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 text-xs"
          onClick={copyArticle}
          aria-label="Copy article body to clipboard"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden />
          Copy
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 text-xs"
          onClick={printArticle}
          aria-label="Print this article"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden />
          Print
        </Button>
      </div>
    </div>
  );
}

function ArticleBody({
  article,
  onNavigate,
  onSelectRelated,
}: {
  article: HelpArticle;
  onNavigate: (view: AppView) => void;
  onSelectRelated: (id: string) => void;
}) {
  const relatedArticles = React.useMemo(() => {
    if (!article.relatedArticleIds?.length) return [];
    return article.relatedArticleIds
      .map((id) => getArticleById(id))
      .filter((a): a is HelpArticle => !!a);
  }, [article.relatedArticleIds]);

  return (
    <article aria-labelledby={`help-article-title-${article.id}`}>
      <h2
        id={`help-article-title-${article.id}`}
        className="text-lg font-semibold tracking-tight text-foreground"
      >
        {article.title}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{article.excerpt}</p>
      <div className="mt-3">{renderMarkdown(article.body)}</div>

      {relatedArticles.length > 0 && (
        <nav aria-label="Related articles" className="mt-6 border-t pt-4">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Related articles
          </div>
          <ul className="space-y-1">
            {relatedArticles.map((ra) => (
              <li key={ra.id}>
                <button
                  type="button"
                  onClick={() => onSelectRelated(ra.id)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent/60"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-foreground/90">{ra.title}</span>
                  <CategoryBadge category={ra.category} />
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {article.relatedView && (
        <div className="mt-4">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs"
            onClick={() => onNavigate(article.relatedView as AppView)}
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            Open the {article.relatedView} view
          </Button>
        </div>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------
// Reduced-motion hook (avoids pulling in a separate lib; mirrors the pattern
// used in onboarding-tour.tsx).
// ---------------------------------------------------------------------------

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
    // Safari < 14 fallback
    mq.addListener(handler);
    return () => mq.removeListener(handler);
  }, []);
  return reduced;
}
