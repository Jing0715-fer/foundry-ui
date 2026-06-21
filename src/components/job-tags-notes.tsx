'use client';

/**
 * JobTagsNotes (Task 19-c)
 *
 * Self-contained, reusable Card that lets a user annotate a single job
 * with tags + a free-text note. Tags render as removable chips with an
 * inline "add" input (Enter or comma to commit) and a top-5 autocomplete
 * dropdown sourced from the cross-job tag aggregation. Notes auto-save
 * 800ms after the user stops typing, with a live X / 1000 character
 * counter that turns amber >800 and rose at the cap.
 *
 * Files in this component are EXCLUSIVE to Task 19-c.
 */

import * as React from 'react';
import { Check, StickyNote, Tag, X } from 'lucide-react';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  MAX_NOTE_LENGTH,
  MAX_TAG_LENGTH,
  MAX_TAGS_PER_JOB,
} from '@/lib/job-meta';
import {
  useAllTags,
  useJobMeta,
  useJobMetaActions,
} from '@/hooks/use-job-meta';

interface JobTagsNotesProps {
  jobId: string;
  /** Optional className override for the outer Card. */
  className?: string;
}

const AUTOSAVE_DELAY_MS = 800;
const AUTOCOMPLETE_LIMIT = 5;

export function JobTagsNotes({ jobId, className }: JobTagsNotesProps) {
  const meta = useJobMeta(jobId);
  const allTags = useAllTags();
  const actions = useJobMetaActions();

  const tags = meta?.tags ?? [];
  const note = meta?.note ?? '';

  return (
    <Card className={cn('hover-lift-card-19r overflow-visible', className)}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Tag className="h-4 w-4 text-primary" />
          Tags &amp; Notes
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5 pt-0">
        <TagsSection
          jobId={jobId}
          tags={tags}
          allTags={allTags}
          onAdd={(t) => actions.addTag(jobId, t)}
          onRemove={(t) => actions.removeTag(jobId, t)}
        />
        <NotesSection
          jobId={jobId}
          note={note}
          onChange={(n) => actions.setNote(jobId, n)}
        />
      </CardContent>
    </Card>
  );
}

interface TagsSectionProps {
  jobId: string;
  tags: string[];
  allTags: { tag: string; count: number }[];
  onAdd: (tag: string) => void;
  onRemove: (tag: string) => void;
}

function TagsSection({ jobId, tags, allTags, onAdd, onRemove }: TagsSectionProps) {
  const [draft, setDraft] = React.useState('');
  const [isFocused, setIsFocused] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  const atCap = tags.length >= MAX_TAGS_PER_JOB;

  // Compute top-5 autocomplete suggestions for the current draft.
  // Empty draft → top 5 most-used tags overall (handy "recent tags" shortcut).
  const suggestions = React.useMemo(() => {
    const q = draft.trim().toLowerCase();
    const src = q
      ? allTags.filter((t) => t.tag.toLowerCase().includes(q))
      : allTags;
    return src.slice(0, AUTOCOMPLETE_LIMIT);
  }, [draft, allTags]);

  // Close the suggestion dropdown on outside click.
  React.useEffect(() => {
    if (!isFocused) return;
    const handler = (e: MouseEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(e.target as Node)) {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isFocused]);

  const commitDraft = React.useCallback(() => {
    // Comma-separated input → commit each non-empty piece as its own tag.
    const pieces = draft
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (pieces.length === 0) {
      setDraft('');
      return;
    }
    for (const p of pieces) onAdd(p);
    setDraft('');
  }, [draft, onAdd]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commitDraft();
    } else if (e.key === 'Backspace' && draft === '' && tags.length > 0) {
      // Backspace on an empty input removes the last tag (chip-edit UX).
      e.preventDefault();
      onRemove(tags[tags.length - 1]);
    } else if (e.key === 'Escape') {
      setIsFocused(false);
      setDraft('');
    }
  };

  const showSuggestions = isFocused && !atCap && suggestions.length > 0;

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <Tag className="h-3.5 w-3.5 text-primary" />
          Tags
        </div>
        <Badge
          variant="outline"
          className="border-primary/20 bg-primary/10 text-primary"
        >
          {tags.length} / {MAX_TAGS_PER_JOB}
        </Badge>
      </div>

      {/* Render existing tags as removable chips. */}
      {tags.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Job tags">
          {tags.map((tag) => (
            <li
              key={tag}
              className="tag-chip-19r group inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-xs text-primary"
            >
              <span>{tag}</span>
              <button
                type="button"
                onClick={() => onRemove(tag)}
                aria-label={`Remove tag ${tag}`}
                className="tag-chip-remove-19r ml-0.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-primary/70 transition-colors hover:bg-primary/20 hover:text-primary"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {/* Add-tag input + autocomplete. */}
      <div ref={containerRef} className="relative">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => {
            // Delay blur-hide so a suggestion click can register first.
            window.setTimeout(() => setIsFocused(false), 120);
          }}
          placeholder={atCap ? 'Tag limit reached' : 'Add a tag…'}
          disabled={atCap}
          maxLength={MAX_TAG_LENGTH * 2}
          className="h-8 text-xs"
          aria-label="Add a tag"
        />

        {showSuggestions ? (
          <div
            role="listbox"
            aria-label="Tag suggestions"
            className="autocomplete-popover-19r absolute z-30 mt-1 w-full overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md"
          >
            <ul className="max-h-48 overflow-auto py-0.5">
              {suggestions.map((s) => {
                const already = tags.some(
                  (t) => t.toLowerCase() === s.tag.toLowerCase(),
                );
                return (
                  <li key={s.tag}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        // Prevent input blur before the click fires.
                        e.preventDefault();
                      }}
                      onClick={() => {
                        onAdd(s.tag);
                        setDraft('');
                      }}
                      className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent"
                    >
                      <span className="flex items-center gap-1.5">
                        <Tag className="h-3 w-3 text-primary/70" />
                        <span className="truncate">{s.tag}</span>
                      </span>
                      <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <span className="rounded-sm bg-muted px-1 py-0.5 tabular-nums">
                          {s.count}
                        </span>
                        {already ? <Check className="h-3 w-3" /> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>

      <p className="text-[11px] text-muted-foreground">
        Press Enter or comma to add. Max {MAX_TAGS_PER_JOB} tags,{' '}
        {MAX_TAG_LENGTH} chars each.
        {atCap ? (
          <span className="ml-1 text-amber-600 dark:text-amber-400">
            Tag limit reached — remove one to add another.
          </span>
        ) : null}
      </p>

      {/* Hidden a11y label for screen readers — jobId is otherwise not announced. */}
      <span className="sr-only">Editing tags for job {jobId}</span>
    </section>
  );
}

interface NotesSectionProps {
  jobId: string;
  note: string;
  onChange: (note: string) => void;
}

function NotesSection({ jobId, note, onChange }: NotesSectionProps) {
  const [local, setLocal] = React.useState(note);
  const [dirty, setDirty] = React.useState(false);
  const [savedAt, setSavedAt] = React.useState<number | null>(null);
  const firstRunRef = React.useRef(true);

  // If the store value changes from elsewhere, pull it into local state —
  // but only when the user isn't mid-typing. First run is also a no-op.
  React.useEffect(() => {
    if (firstRunRef.current) {
      firstRunRef.current = false;
      setLocal(note);
      return;
    }
    if (!dirty && local !== note) {
      setLocal(note);
    }
    // We intentionally exclude `local` and `dirty` from deps — the
    // effect is a one-way "pull from store" sync.
  }, [note]);

  // Debounced autosave — 800ms after the user stops typing.
  React.useEffect(() => {
    if (!dirty) return;
    const handle = window.setTimeout(() => {
      onChange(local);
      setDirty(false);
      setSavedAt(Date.now());
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(handle);
  }, [dirty, local, onChange]);

  const count = local.length;
  // Task 19-d — char counter modifiers map to the `.warn` / `.danger`
  // modifiers on `.char-counter-19r` (amber / rose). Empty string falls
  // back to the base muted-foreground color.
  const counterModifier =
    count >= MAX_NOTE_LENGTH ? 'danger' : count > 800 ? 'warn' : '';

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <StickyNote className="h-3.5 w-3.5 text-primary" />
          Notes
        </div>
        <span className="text-[10px] text-muted-foreground">
          {dirty
            ? 'Saving…'
            : savedAt
              ? 'Saved'
              : note
                ? 'Saved'
                : 'Auto-saves 800ms after typing'}
        </span>
      </div>
      <Textarea
        value={local}
        onChange={(e) => {
          const v =
            e.target.value.length > MAX_NOTE_LENGTH
              ? e.target.value.slice(0, MAX_NOTE_LENGTH)
              : e.target.value;
          setLocal(v);
          setDirty(true);
        }}
        rows={3}
        placeholder="Add context — what was this attempt, what went well, what to try next…"
        className="note-textarea-19r"
        maxLength={MAX_NOTE_LENGTH}
        aria-label={`Notes for job ${jobId}`}
      />
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground">
          Markdown isn&apos;t parsed — plain text only.
        </span>
        <span className={cn('char-counter-19r', counterModifier)}>
          {count} / {MAX_NOTE_LENGTH}
        </span>
      </div>
    </section>
  );
}
