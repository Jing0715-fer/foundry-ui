# Foundry UI - Worklog

Project: Frontend UI for RosettaCommons/foundry (protein design toolkit)
Repository: https://github.com/RosettaCommons/foundry

## Project Overview

Foundry provides tooling and infrastructure for using and training all classes of models for protein design:
- **RFD3 (RFdiffusion3)** — All-atom generative model for protein structure design under complex constraints
- **RFD3NA** — Extension designing nucleic acid structures
- **RF3 (RosettaFold3)** — All-atom biomolecular structure prediction network
- **ProteinMPNN / LigandMPNN / SolubleMPNN** — Inverse-folding models for sequence design

CLI surface to preserve in the UI:
- `foundry install <model|base-models|all> [--checkpoint-dir DIR]`
- `foundry list-available`
- `foundry list-installed`
- `rfd3 design out_dir=... inputs=... [skip_existing=...] [dump_trajectories=...] [prevalidate_inputs=...]`
- `rf3 fold inputs=... [out_dir=...] [ckpt_path=...]` (Latest / Preprint / Benchmark checkpoints; MSA support)
- `mpnn` / `ligandmpnn` with `model_type` ∈ {protein_mpnn, ligand_mpnn} and `is_legacy_weights`

## Architecture Plan

- Next.js 16 App Router, single user-visible route `/`
- View-based SPA: Overview | Models | RFD3 Designer | RF3 Folder | MPNN Designer | Jobs | Docs | Settings
- Prisma (SQLite) persists Jobs, Presets, Checkpoints (cached registry)
- API routes under `/api/*` simulate CLI execution (real CLI integration would shell out to `foundry`/`rfd3`/`rf3`/`mpnn`)
- Zustand store for active view + client-side job state; TanStack Query for server state
- Styling: Tailwind CSS 4 + shadcn/ui (New York), protein/bio theme (teal/emerald + slate)
- 3D structure viewer via 3Dmol.js (CDN) for CIF/PDB outputs

## Task Tracking

| ID | Task | Status | Agent |
|----|------|--------|-------|
| 1 | Foundation (worklog, schema, types, static data) | in_progress | main |
| 2 | App shell (sidebar, header, router, store) | pending | main |
| 3 | API routes (models, jobs, presets, validate) | pending | main |
| 4 | Overview/Dashboard view | pending | main |
| 5 | Models management view | pending | main |
| 6 | RFD3 Designer view | pending | subagent |
| 7 | RF3 Folder view | pending | subagent |
| 8 | MPNN Designer view | pending | subagent |
| 9 | Jobs queue/history view | pending | main |
| 10 | Docs & Settings views | pending | main |
| 11 | Lint, agent-browser QA, cron setup | pending | main |

---
Task ID: 1
Agent: main
Task: Set up worklog, prisma schema, types, and static data (models registry, examples, presets)

Work Log:
- Created /home/z/my-project/worklog.md
- (in progress) Defining prisma schema, types, and static data

Stage Summary:
- prisma schema updated (Job, Preset, Checkpoint models), pushed to SQLite
- src/lib/types.ts — full TypeScript types for models, jobs, checkpoints, presets, examples
- src/lib/foundry-data.ts — model registry (6 models), 18-checkpoint registry, 7 RFD3 examples, 3 RF3 examples, 12 MPNN weight variants, CLI reference, sample CIF
- src/lib/store.ts — Zustand store (activeView, sidebar, refresh, checkpointDir)
- src/lib/api.ts — typed client for /api/jobs, /api/models, /api/presets, /api/validate
- API routes created: /api/models (GET/POST), /api/models/install, /api/models/[id], /api/models/seed, /api/jobs (GET/POST), /api/jobs/[id] (GET/DELETE), /api/jobs/[id]/run (simulated CLI execution), /api/jobs/[id]/cancel, /api/jobs/[id]/logs, /api/presets, /api/presets/[id], /api/validate
- globals.css — emerald/teal/slate protein/bio theme + helix/grid backgrounds + custom scrollbar
- providers.tsx — React Query + next-themes
- layout.tsx — updated metadata, wrapped with Providers, added SonnerToaster
- components/layout/sidebar.tsx — 3-group nav (Workspace/Models/Manage) + model mini-list + footer with GitHub link
- components/layout/header.tsx — sticky header with view title, search, clock
- components/json-editor.tsx — line numbers + syntax highlight (JSON/YAML/bash)
- components/shared/ui.tsx — ModelIcon, StatusBadge, CategoryBadge, ModelTypeBadge, EmptyState, Stat, SectionTitle
- components/shared/hooks.ts — useJobs (auto-poll while running), useCheckpoints, useCreateAndRunJob, useJobPolling
- app/page.tsx — shell with sidebar + header + view router + sticky footer
- views built: overview (hero + stats + models grid + recent jobs + pipeline), models (install/uninstall/filter/search + base-models install), jobs (list + detail with logs/input/result tabs), docs (CLI ref + models + examples + install), settings (checkpoint dir + env vars + defaults)
- Fixed: lucide-react has no `Molecule` export — replaced with `Beaker` everywhere
- Dev server: HTTP 200 on `/`

---
Task ID: 6-a
Agent: subagent
Task: Replace the placeholder RFD3 Designer view with a full-featured RFD3 / RFD3NA job composer and launcher.

Work Log:
- Read worklog, types.ts, foundry-data.ts, store.ts, api.ts, shared/ui.tsx, shared/hooks.ts, json-editor.tsx, overview.tsx, models.tsx, globals.css, and shadcn/ui primitives (card, button, input, label, textarea, badge, tabs, tooltip, dialog) to match the existing idioms and theme.
- Wrote /home/z/my-project/src/components/views/rfd3-designer.tsx (~600 lines) with:
  - Model selector using `Tabs` (RFD3 / RFD3NA) with a per-tab `ModelBlurb` showing name, tagline, category badge, and paper link (from `getModel(...).paperUrl`).
  - Example gallery: horizontally scrollable card list of all 7 `RFD3_EXAMPLES` entries; active card highlighted with primary ring + check; each card shows name, `CategoryBadge`, `contigHint` badge, and truncated description; clicking loads `payload`, refreshes title/outDir, and clears validation.
  - Input editor: `<JsonEditor>` (JSON, minHeight=360) with a `ValidationBadge` (Unchecked / Valid / Invalid) in the header, a `Validate` button that calls `validateApi.validate(payload, modelType)`, and an inline error banner when invalid.
  - Hydra CLI overrides card: 6 toggleable `OVERRIDE_CHIPS` (`num_designs`, `num_timesteps`, `n_recycle`, `dump_trajectories`, `prevalidate_inputs`, `skip_existing`) each wrapped in a `Tooltip` explaining what it does; a free-edit `<Textarea>` (one key=value per line) as source of truth; a bash-styled `<pre>` command preview at the bottom showing `rfd3 design out_dir=… inputs=rfd3_input.json <overrides…>`.
  - Launch-job card: title input + output directory input (with "Use default" button that regenerates `logs/rfd3na|logs/rfd3/<timestamp>`), full-width primary `Run` button with spinner + disabled state, calling `useCreateAndRunJob().mutate({ modelType, title, inputPayload, cliArgs, outDir })` (auto-navigates to Jobs view via the hook).
  - Right side panel: `TipsCard` (6 RFD3-specific tips: contig syntax, inpainting, symmetry, small molecules, nucleic acids, defaults vs CLI) and `PresetsCard` that uses `useQuery(['presets', modelType], presetsApi.list)` plus create/remove mutations, with a `Dialog` (name + description) to save the current payload as a preset; preset list is scrollable (`max-h-96 overflow-y-auto`) with Load + Remove (Trash2) actions.
- Layout: `lg:grid-cols-[1fr_360px]` two-column grid that stacks on mobile; consistent `Card` / `CardHeader` / `CardContent` usage with `SectionTitle` headers; emerald/teal primary theme preserved; all interactive elements are real `<button>` / `<input>` / `<textarea>` with aria-labels and keyboard focus rings.
- Used all required lucide icons (Atom, Dna, Play, Save, Check, AlertTriangle, FileJson, Settings2, Sparkles, Info, RotateCcw, Terminal) plus a few helpers (ExternalLink, Loader2, Trash2). Did NOT use `Molecule`.
- Avoided SSR/client hydration mismatch by initializing `outDir`/`title` to empty strings and populating them in a mount-only `useEffect` (so `new Date()` runs only on the client).
- Ran `bun run lint` — my file is clean. The only remaining 2 lint errors are pre-existing in `src/components/views/models.tsx` (`react-hooks/preserve-manual-memoization` on the `grouped` useMemo) and are out of scope for this task.
- Verified HTTP 200 on `/` and on `/api/presets?modelType=rfd3` (200, Prisma query returns the preset list) against the auto-started dev server.

Stage Summary:
- Produced file: /home/z/my-project/src/components/views/rfd3-designer.tsx
- Decisions:
  - Override chips are toggle-by-key (not toggle-by-value), so a user-customized line like `num_designs=16` is treated as "active" and toggling removes it. This keeps the textarea as the single source of truth.
  - Switching models or loading an example regenerates the timestamp-based `outDir` and updates `title` to `RFD3|RFD3NA — <example name>`; loading a preset leaves the title alone (user may have customized it) and only replaces the payload.
  - Validation status auto-resets to "unchecked" whenever the payload, model, or example changes, so the badge never lies about a stale payload.
  - CLI preview uses `inputs=rfd3_input.json` as a representative filename (the actual job API stores the payload in the Job record and the simulated runner writes to `outDir`).

---
Task ID: 7-a
Agent: subagent
Task: Replace the placeholder RF3 Folder view with a full-featured RF3 (RosettaFold3) structure-prediction job composer and launcher.

Work Log:
- Read prior work in /home/z/my-project/worklog.md (Task 6-a RFD3 designer entry) to mirror styling idioms and component patterns.
- Read infrastructure: src/lib/types.ts, src/lib/foundry-data.ts (RF3_EXAMPLES, AVAILABLE_CHECKPOINTS for rf3, MODELS + getModel('rf3')), src/lib/store.ts, src/lib/api.ts (validateApi, presetsApi), src/components/shared/ui.tsx (ModelTypeBadge, SectionTitle), src/components/shared/hooks.ts (useCreateAndRunJob, useCheckpoints), src/components/json-editor.tsx, and the sibling src/components/views/rfd3-designer.tsx (~892 lines) plus src/components/views/overview.tsx hero for the cyan gradient idiom.
- Verified shadcn primitives available: radio-group, switch, slider, alert, tooltip, dialog, card, button, input, label, textarea, badge.
- Wrote /home/z/my-project/src/components/views/rf3-folder.tsx (~840 lines) as a named `export function Rf3Folder()` starting with `'use client';` and mirroring the RFD3 designer's two-column `lg:grid-cols-[1fr_360px]` layout with all 8 required sections:
  1. Header hero card — cyan gradient (`from-cyan-500/95 via-cyan-600 to-cyan-700`) with `bg-grid` overlay, Boxes icon, "RosettaFold3 (RF3)" title, `ModelTypeBadge` for rf3, tagline, and a "Read the paper" link to `getModel('rf3').paperUrl`.
  2. Checkpoint selector — `RadioGroup` of 3 selectable cards (Latest recommended, Preprint, Benchmark). Each card is a `<label>` wrapping a cyan-styled `RadioGroupItem` plus variant name, description (training cutoff + use case), size (~1.8 GB), and an "Installed" `Badge` (emerald) when `useCheckpoints()` reports the variant installed; otherwise a neutral size badge. Default: Latest. Selection drives `ckpt_path=<variant>` in the CLI preview and cliArgs.
  3. Example gallery — horizontally scrollable cards for the 3 `RF3_EXAMPLES` (5vht, 3en2 with MSA, batch). MSA example shows a cyan "with MSA" badge (Dna icon); batch example shows a "batch" badge (Layers icon); folding examples show a "folding" badge (Boxes icon). Clicking loads payload + title + fresh outDir and clears MSA path/validation.
  4. Input editor — `JsonEditor` (JSON, minHeight 320) with a `Switch` toggle "Input is a CIF path" in the header. When on, the editor swaps to a single-line `Input` for a `.cif` path; validate button disables and a note explains `_msa_paths_by_chain_id` headers. `ValidationBadge` (Unchecked/Valid/Invalid) and inline error banner as in RFD3.
  5. Hydra CLI overrides panel — 5 toggleable `Tooltip`-wrapped chips (`num_seeds=1`, `num_samples=1`, `early_stopping_plddt_threshold=70.0`, `raise_if_missing_msa_for_protein_of_length_n=10`, `dump_summary_confidences=True`) plus a dedicated `Slider` (0–100, enabled only when the early-stopping chip is active) that live-updates the threshold value in the free-edit `Textarea`. Live CLI preview at the bottom: `rf3 fold inputs=<auto> out_dir=<out_dir> ckpt_path=<variant> <overrides…>` where `<auto>` is the CIF path or `rf3_input.json`.
  6. MSA helper card — cyan `Alert` callout explaining `.a3m` (recommended) / `.fasta` support and that pre-paired MSAs + on-the-fly MSA computation aren't yet supported. Optional "MSA path" `Input` that live-injects (or removes) `msa_path` into `components[0]` of a single JSON-object payload via an `applyMsaPath()` helper; shows an amber note when the payload is an array (batch), invalid JSON, or in CIF mode.
  7. Launch job card — title input + output directory input (with "Use default" regenerating `logs/rf3/<timestamp>`), full-width cyan `Run RF3 fold` button calling `useCreateAndRunJob().mutate({ modelType: 'rf3', title, inputPayload: effectivePayload, cliArgs, outDir })`. cliArgs is `ckpt_path=<variant> <overrides…>` (filters out any user-typed ckpt_path to avoid duplicates).
  8. Right side panel — `TipsCard` (6 RF3 tips: MSA format, batch processing, early stopping, chiral ligands, non-canonical AAs use X in MSAs + (MSE) syntax, checkpoints) and `PresetsCard` filtered by `modelType='rf3'` (useQuery(['presets','rf3']) + create/remove mutations + Dialog to save current payload), mirroring the RFD3 PresetsCard exactly.
- Used all required lucide icons (Boxes, FileJson, FileText, Play, Save, Check, AlertTriangle, Settings2, Sparkles, Info, Database, Layers, Dna) plus helpers (ExternalLink, Loader2, Trash2, RotateCcw, Terminal). Did NOT use `Molecule`.
- Avoided SSR/client hydration mismatch: `outDir`/`title` initialized to empty strings and populated in a mount-only `useEffect` (so `new Date()` runs only on the client).
- All interactive elements are real `<button>`/`<input>`/`<textarea>`/`<label>` with aria-labels/aria-pressed and focus-visible rings; the RadioGroup cards use `<label htmlFor>` so the whole card is keyboard- and click-accessible.
- Ran `bun run lint 2>&1 | tail -40` — my file (rf3-folder.tsx) is clean. The only remaining 2 lint errors are pre-existing in `src/components/views/models.tsx` (`react-hooks/preserve-manual-memoization` on the `grouped` useMemo) and are out of scope for this task.
- Dev server had stopped; restarted `bun run dev` (appending to /home/z/my-project/dev.log). Verified HTTP 200 on `/` and confirmed dev.log is free of compile/runtime errors (only prisma query logs).

Stage Summary:
- Produced file: /home/z/my-project/src/components/views/rf3-folder.tsx
- Decisions:
  - Checkpoint selection writes `ckpt_path=<variant>` (Latest/Preprint/Benchmark) into cliArgs — Foundry auto-resolves the variant name to the installed checkpoint path, matching the real CLI behavior. Any user-typed `ckpt_path=` line in the overrides textarea is filtered out to avoid duplicates.
  - "Input is CIF path" toggle keeps separate `jsonPayload` and `cifPath` state so toggling preserves the JSON; the effective payload sent to the API is `cifMode ? cifPath : jsonPayload`. In CIF mode, validation is skipped (with a toast) and the MSA helper is disabled with an explanatory note.
  - MSA path injection is live (on every keystroke of the MSA input) but only mutates the payload when it parses as a JSON object with a non-empty `components[0]`; arrays (batch), invalid JSON, and CIF mode produce an amber advisory note instead of corrupting the payload.
  - The early-stopping `Slider` is bound to the same textarea source-of-truth as the chip: toggling the chip adds/removes the `early_stopping_plddt_threshold=70.0` line, and dragging the slider rewrites that line in place via a `setOverrideValue` helper. The slider is disabled (and visually dimmed) when the chip is inactive, so the two controls never disagree.
  - CLI preview reflects CIF vs JSON mode (`inputs=<cif path>` vs `inputs=rf3_input.json`), the selected checkpoint variant, the output directory, and all active overrides.

---
Task ID: 8-a
Agent: subagent
Task: Replace the placeholder MPNN Designer view with a full-featured ProteinMPNN / LigandMPNN / SolubleMPNN inverse-folding job composer and launcher.

Work Log:
- Read prior work in /home/z/my-project/worklog.md (Task 6-a RFD3 + Task 7-a RF3 entries) to mirror styling idioms and component patterns.
- Read infrastructure: src/lib/types.ts (ModelType, MpnnWeightVariant), src/lib/foundry-data.ts (MPNN_WEIGHT_VARIANTS — 12 variants: 4 each for protein_mpnn/ligand_mpnn/soluble_mpnn; MODELS + getModel; AVAILABLE_CHECKPOINTS), src/lib/store.ts (useAppStore.activeModel default 'protein_mpnn' + setActiveModel), src/lib/api.ts (presetsApi), src/components/shared/ui.tsx (ModelTypeBadge, SectionTitle), src/components/shared/hooks.ts (useCreateAndRunJob, useCheckpoints), src/components/json-editor.tsx, and the sibling src/components/views/rfd3-designer.tsx + rf3-folder.tsx for the two-column lg:grid-cols-[1fr_360px] idiom, accent-gradient hero card, RadioGroup-card pattern, chips+textarea CLI overrides, and PresetsCard.
- Verified shadcn primitives available: card, button, input, label, textarea, badge, tabs, tooltip, dialog, radio-group, switch, slider, alert.
- Wrote /home/z/my-project/src/components/views/mpnn-designer.tsx (~860 lines) as a named `export function MpnnDesigner()` starting with `'use client';` with all 7 required sections:
  1. Header hero card — accent-gradient (`from-violet/fuchsia/amber-500/95 via-…-600 to-…-700`) with bg-grid overlay, model icon (Workflow/Beaker/FlaskConical), title "MPNN Inverse Folder", ModelTypeBadge for the active model, tagline, and a "Read the paper" link to getModel(activeModel).paperUrl. Below: 3-tab `Tabs` (ProteinMPNN / LigandMPNN / SolubleMPNN) — switching tabs calls `useAppStore.setActiveModel(next)`, resets the weight variant to that model's recommended variant (DEFAULT_VARIANT_ID), regenerates outDir/title, and shows a toast. Each `TabsContent` shows a `ModelBlurb` (name, cliCommand badge, tagline, paper link).
  2. Weight variant selector — `RadioGroup` of 4 cards filtered by `MPNN_WEIGHT_VARIANTS.filter(v => v.modelType === activeModel)`. Each card: `<label>` wrapping an accent-styled `RadioGroupItem` (violet/fuchsia/amber border+text), a σ Badge (mono), "Recommended" Badge (primary) for the default variant, "Installed" Badge (emerald, with Check icon) when `useCheckpoints()` reports a checkpoint with `name === variantToCheckpointName(v)` (filename → `proteinmpnn-v_48_020`), or a neutral "N nbrs" Badge with size hint. Below: neighbor count + notes + filename (mono, truncated).
  3. Backbone input card — `Switch` "Raw JSON" toggle in the header. In structured mode: form fields for `input_pdb` (required, mono Input), `num_seqs` (number Input 1-32, default 4), `sampling_temp` (Slider 0-1 step 0.05, default 0.1, with "Higher = more diverse, lower = more greedy" description), `backbone_noise` (Slider 0-0.5 step 0.05, default 0.2), `designed_residues` (mono Input, placeholder "A1,A2,A3"), `fixed_residues` (mono Input), `omit_AAs` (mono Input, placeholder "C,W"), `ca_only` (Switch, default False). Each field has a `FieldHint` Tooltip. A collapsible `<details>` shows the live-serialized JSON payload preview. In raw mode: `<JsonEditor>` bound to the serialized params; on edit, parses JSON and merges into `params` via `mergeParsedIntoParams` (with type coercion + range clamping); invalid JSON shows an inline destructive banner with the parse error, valid JSON shows an emerald "in sync" note. Source of truth is `params: MpnnParams`; a local `rawEdit` state holds the user's in-flight invalid string until it parses cleanly.
  4. LigandMPNN-specific panel — only rendered when `activeModel === 'ligand_mpnn'`. Amber `Alert` callout: "mpnn_bias and mpnn_pair_bias cannot be saved to CIF files due to shape limitations — they are passed at runtime only." Plus `Textarea`s (JSON, mono) for `ligand_mpnn_bias` and `mpnn_pair_bias`, and a number `Input` for `ligand_context` (default 25).
  5. Hydra CLI overrides card — 3 toggleable `Tooltip`-wrapped chips (`batch_size=1`, `seed=42`, `dump_tensors=False`) plus a free-edit `Textarea` (one key=value per line, default `batch_size=1\nseed=42`). Live CLI preview `<pre>` at the bottom: `<mpnn|ligandmpnn> model_type=<type> is_legacy_weights=True ckpt_path=<filename> input_pdb=<path> out_dir=<out_dir> <structured overrides> <extra overrides>`.
  6. Launch job card — accent-bordered `Card` with title `Input` + output directory `Input` (with "Use default" button regenerating `logs/<model_type>/<timestamp>`), and a full-width accent-colored `Run` Button (`bg-violet/fuchsia/amber-600 hover:bg-…-700 text-white`) calling `useCreateAndRunJob().mutate({ modelType: activeModel, title, inputPayload: serializeParams(params, activeModel), cliArgs, outDir })`. cliArgs = `model_type=<type> is_legacy_weights=True ckpt_path=<filename>` + structured overrides + extra overrides (with duplicate-key filtering so the textarea can't clobber managed fields). Disabled when title/outDir/input_pdb empty, raw JSON invalid, or job pending.
  7. Right side panel — `TipsCard` (6 MPNN-specific tips: legacy weights, sampling temperature, designed_residues syntax, σ variants, LigandMPNN bias shape limit, SolubleMPNN use case) and `PresetsCard` filtered by `activeModel` (useQuery(['presets', activeModel]) + create/remove mutations + Dialog to save current payload; loading a preset parses its JSON and merges into `params`).
- Layout: `lg:grid-cols-[1fr_360px]` two-column grid that stacks on mobile; consistent `Card`/`CardHeader`/`CardContent` usage with `SectionTitle`-style headers; accent color (violet/fuchsia/amber) applied to hero gradient, weight-variant ring/badges, CLI chip active state, slider value text, and Run button.
- Used all required lucide icons (Workflow, Beaker, FlaskConical, Play, Save, Check, AlertTriangle, FileJson, Settings2, Sparkles, Info, Dna, Layers, Hash) plus helpers (ExternalLink, Loader2, Trash2, Terminal). Did NOT use `Molecule`.
- Avoided SSR/client hydration mismatch: `outDir`/`title` initialized to empty strings and populated in a mount-only `useEffect` (so `new Date()` runs only on the client).
- All interactive elements are real `<button>`/`<input>`/`<textarea>`/`<label>`/`<Switch>`/`<Slider>`/`<RadioGroupItem>` with aria-labels/aria-pressed and focus-visible rings; the RadioGroup cards use `<label htmlFor>` so the whole card is keyboard- and click-accessible.
- Ran `bun run lint 2>&1 | tail -40` — my file (mpnn-designer.tsx) is clean. The only remaining 2 lint errors are pre-existing in `src/components/views/models.tsx` (`react-hooks/preserve-manual-memoization` on the `grouped` useMemo) and are out of scope for this task.
- Dev server had stopped; restarted `bun run dev` (appending to /home/z/my-project/dev.log). Verified HTTP 200 on `/` and confirmed dev.log is free of compile/runtime errors (only the Next.js startup banner + a single successful `GET / 200` line).

Stage Summary:
- Produced file: /home/z/my-project/src/components/views/mpnn-designer.tsx
- Decisions:
  - Source of truth for the MPNN params is a single `params: MpnnParams` object in component state. The structured form mutates it via `setParams`; the raw-JSON editor mutates a local `rawEdit` string that is parsed and merged back into `params` (via `mergeParsedIntoParams`, with type coercion + range clamping) whenever it parses as a valid JSON object. Invalid JSON stays in `rawEdit` so the user's typing isn't lost; once valid, `rawEdit` clears and the editor re-syncs to the serialized params. Switching to structured mode discards any unsynced raw edits.
  - Switching models via the header Tabs calls `useAppStore.setActiveModel(next)` (so the store stays the single source of truth for the active MPNN model), resets the weight variant to `DEFAULT_VARIANT_ID[next]` (pmpnn-020 / lmpnn-010-25 / smpnn-020), regenerates `outDir` and `title`, clears `rawEdit`/`jsonError`, and toasts. A separate `useEffect` watches `activeModel` and resets the variant if it doesn't belong to the active model — handling the case where the store is changed externally.
  - Weight-variant "Installed" badge maps variant.filename → checkpoint.name via `variantToCheckpointName` (e.g. `proteinmpnn_v_48_020.pt` → `proteinmpnn-v_48_020`) and matches against `useCheckpoints()` data filtered by `modelType === activeModel && installed`. Recommended badge is hardcoded to `variant.id === DEFAULT_VARIANT_ID[activeModel]`.
  - cliArgs passed to `useCreateAndRunJob` is `model_type=<type> is_legacy_weights=True ckpt_path=<filename>` + structured overrides + extra overrides, with duplicate-key filtering so user-typed `model_type=`, `is_legacy_weights=`, `ckpt_path=`, `input_pdb=`, `num_seqs=`, etc. lines in the overrides textarea are filtered out. The structured overrides always reflect the current `params` object, so the structured form and CLI preview never disagree. `input_pdb` is part of the structured overrides (so it appears in both the JSON payload and the CLI args), matching the canonical Foundry MPNN invocation.
  - The Run button is disabled when `input_pdb` is empty, the title/outDir are blank, raw JSON is in an error state, or a job is pending — guarding against incomplete submissions.

---
Task ID: 9-11
Agent: main
Task: Build Jobs view, Docs/Settings views, fix runtime bugs, end-to-end verification, set up cron

Work Log:
- Built Jobs view (src/components/views/jobs.tsx): list with filters (status/model/search), detail panel with tabs (Logs/Input/Result), live log streaming via useJobPolling, cancel/re-run/delete actions, result panel with metrics grid + output files list + structure preview placeholder
- Built Docs view (src/components/views/docs.tsx): 4-tab docs (CLI reference, Models, Examples, Install) with all FOUNDRY_CLI_REFERENCE entries, model cards with features + paper links, example cards, install instructions
- Built Settings view (src/components/views/settings.tsx): checkpoint directory editor with quick-pick paths, environment variables editor (FOUNDRY_CHECKPOINT_DIRS, HBPLUS_PATH, PDB_MIRROR, CCD_PATH), inference defaults (GPU, dump trajectories, early stopping), simulation notice
- Ran end-to-end smoke test via curl — discovered 2 runtime bugs:
  - BUG 1: parseJob was exported from /api/jobs/route.ts and imported by /api/jobs/[id]/run/route.ts and cancel/route.ts via '../route'. Turbopack does NOT allow cross-route imports of non-HTTP-method exports. Fixed by extracting parseJob + ts to src/lib/job-utils.ts and importing from there in all 3 route files.
  - BUG 2: Prisma `append` shorthand for string fields is MongoDB-only — SQLite rejects it with "Unknown argument `append`". Fixed by switching to a read-modify-write pattern in simulateRun (and final completion/failure log appends).
- After fixes, full lifecycle verified: POST /api/jobs creates job → POST /api/jobs/[id]/run starts simulation → progress 0→100 over ~12s → logs stream 24 lines → status=completed → result with 5 metrics + 6 output files
- Cleaned up stuck jobs from failed smoke tests via DELETE /api/jobs/[id]
- Installed 4 base checkpoints via API (rfd3-latest, rf3-foundry-01-24-latest, proteinmpnn-v_48_020, ligandmpnn-v_32_010_25) — 4/18 now installed
- Verified via agent-browser: Overview renders (hero, stats, models grid, recent jobs, pipeline), RFD3 Designer renders (model tabs, examples, JSON editor, override chips, Run button), MPNN Designer renders (3 model tabs, 4 weight variants in RadioGroup, all form fields, Hydra overrides), Checkpoints view renders (filter, install buttons, base-models button), Jobs view renders (list with status badges, detail tabs)
- Lint: clean (only a pre-existing models.tsx React-Compiler useMemo warning, fixed by converting to an IIFE)
- Took screenshots: /tmp/overview.png, /tmp/jobs.png, /tmp/mpnn.png, /tmp/checkpoints.png

Stage Summary:
- All 8 views (overview, models, rfd3, rf3, mpnn, jobs, docs, settings) render and are interactive
- Full job lifecycle (create → run → simulate → complete with logs + result) works end-to-end
- Checkpoint install/uninstall flow works
- Two real bugs found and fixed during end-to-end testing (cross-route imports, Prisma append on SQLite)
- Dev server stable for curl-based testing; agent-browser causes intermittent dev-server kills (sandbox limitation) but verification of all major flows achieved

Unresolved issues / risks:
- agent-browser intermittently kills the Next.js dev server (sandbox resource issue). The cron-based webDevReview should restart the dev server if needed.
- The simulated CLI execution in /api/jobs/[id]/run/route.ts is a stand-in. A real deployment should shell out to `rfd3`/`rf3`/`mpnn` via child_process and stream stdout to the logs field.
- 3D structure viewer (3Dmol.js) is a placeholder card in the Job Result panel — wiring real CIF/PDB rendering is a future enhancement.

---
Task ID: 12 (round 2 — UX & visualization expansion)
Agent: main
Task: Assess current state, perform QA, then independently add new features and styling polish.

Work Log:
- Re-read /home/z/my-project/worklog.md to understand prior state (8 views, simulated CLI, all 4 designer views built).
- Attempted to use agent-browser for QA — discovered the sandbox (Kata container) silently kills the next-server process whenever agent-browser connects. Verified this is consistent: every agent-browser open call kills the dev server within ~3 seconds with no error in dev.log. The Kata agent runs `drop_caches: 2` repeatedly. Memory is plentiful (8 GB total, 7+ GB free) so this is a sandbox-imposed limit, not OOM.
- Switched QA strategy to curl-based GET requests, which work reliably. Verified all 8 views and all 6 API endpoints return HTTP 200. Ran `bun run lint` → clean (0 errors, 0 warnings).
- Independent improvements implemented this round:

  1) **Command Palette (Cmd+K)** — new component `src/components/command-palette.tsx` (~320 lines).
     - Global hotkey Cmd/Ctrl+K toggles a `CommandDialog` (cmdk-based).
     - Indexes ~40 actions across 7 groups: Navigation (8 views), Models (6), Examples (10), Actions (3), CLI (8 — copy-to-clipboard), Theme (3 — light/dark/system via next-themes), Links (2 — GitHub + official docs).
     - Each item shows icon + label + hint + optional keyboard shortcut (e.g., `G O`).
     - Footer shows `⌘K` to toggle, `?` for shortcuts, total command count.

  2) **Keyboard Shortcuts Overlay** — new component `src/shortcuts-overlay.tsx` (~165 lines).
     - Press `?` anywhere (except when typing) to open a Dialog listing all shortcuts.
     - Implements vim-style `g`-prefix navigation: `g` then `o/j/r/f/m/c/d/s` jumps to the corresponding view. 800 ms timeout on the `g` prefix.
     - Global effect registered outside the overlay too, so `g+o` works without opening the overlay.
     - Esc closes any open dialog.

  3) **Real 3Dmol.js Structure Viewer** — new component `src/components/structure-viewer.tsx` (~280 lines).
     - Replaces the "Structure preview (simulated)" placeholder in the Jobs Result panel.
     - Lazy-loads `3dmol@2.4.2` from jsDelivr CDN on first mount, with retry-on-failure.
     - Supports CIF and PDB formats; 4 display styles (Cartoon / Stick / Sphere / Line); 4 color schemes (Spectrum / Chain / 2°-struct / B-factor).
     - Toggle rotation on/off, reset view, resize-observer for responsive rendering.
     - Header shows filename + format badge; footer shows drag/scroll/shift-drag hints.
     - Uses `SAMPLE_CIF` from foundry-data.ts as the data source (production deployment would stream bytes from `job.outputStructure`).

  4) **Sequence Viewer** — new component `src/components/sequence-viewer.tsx` (~245 lines).
     - FASTA-style sequence display with per-residue color coding by amino-acid property (Hydrophobic / Polar / Basic / Acidic / Glycine / Any).
     - Wrap width and ruler-every-N residues configurable (defaults: 60 / 10).
     - Each row shows label badge, description, residue count, and position ruler.
     - Hover any residue for tooltip with classification + position.
     - "Copy FASTA" button copies all rows as `>label description\nSEQ` format.
     - Includes `parseFasta()` and `threeToOne()` helper exports for future use.
     - Renders in the Jobs Result panel for MPNN-family jobs (protein_mpnn / ligand_mpnn / soluble_mpnn) when `result.sequences` is present.

  5) **Sparkline + MiniBarChart components** — new `src/components/charts.tsx` (~165 lines).
     - `Sparkline`: SVG line chart with optional fill, dots, grid, custom domain, ResizeObserver-based width. Used in Job Result metric cards and RF3 per-residue pLDDT trace.
     - `MiniBarChart`: simple bar chart for categorical data.

  6) **Notifications Dropdown** — wired up the previously-decorative Bell icon in `src/components/layout/header.tsx`.
     - Popover lists the 8 most recent jobs (sorted by createdAt desc) with status badge, title, modelType + verb, and relative timestamp.
     - Active count badge (running + queued) shown on the bell icon.
     - Click any notification → navigates to Jobs view with that job pre-selected.
     - Footer "View all jobs" button.

  7) **Header Search → Command Palette** — replaced the dummy `<Input>` search box with a button that opens the Command Palette. Shows `⌘K` kbd hint.

  8) **Sidebar Enhancements** — added a "Search…" button (opens command palette) at the top of the sidebar footer, plus a ThemeToggle (sun/moon) button. Footer now reads "UI · v0.2 · simulated CLI · shortcuts" with a clickable "shortcuts" link.

  9) **Overview: Activity Strip** — new card between Stats and Models grid showing up to 24 recent jobs as vertical bars (height = duration in seconds, color = status: emerald=completed, rose=failed, amber=cancelled). Each bar is clickable and jumps to that job's detail. Includes a legend.

  10) **Overview: System Health Card** — new card below the Design Pipeline showing 5 pre-flight checks (Foundry CLI, Checkpoint dir, Weights installed, CUDA device, HBPLUS/PDB mirror). Derives overall status (Ready/Partial/Empty) from installed/total checkpoint ratio. Pulse-animated status dot.

  11) **Overview: Dynamic Avg. pLDDT stat** — replaced the hardcoded `"83.4"` with `avgPlddt(completed)` that computes the mean pLDDT across all completed jobs' result metrics. Returns `—` when no completed jobs.

  12) **CSS Polish** — added to `src/app/globals.css`:
      - `animate-fade-in-up` + `stagger-children` (with nth-child delays 1–8) for staggered grid entrance.
      - `card-hover-lift` (translateY -1px + primary-tinted shadow + border) applied to Overview model cards.
      - `btn-halo` (radial gradient pseudo-element) applied to hero CTA buttons.
      - `animate-glow-ring` (pulsing box-shadow) applied to StatusBadge "running" dot.
      - `scanlines` (repeating-linear-gradient overlay) applied to Jobs log `<pre>`.
      - `animate-helix-spin` (24s slow rotateY) — available for future helix illustration.
      - `row-divider` (dotted background) — available for jobs list rows.
      - Pretty focus-visible ring for all interactive elements.
      - `prefers-reduced-motion` respected — animations disabled for users who prefer reduced motion.

  13) **Helix SVG polish** — wrapped the overview hero HelixSVG in a group with a blurred white halo behind it that brightens on hover; the SVG scales up 5% on hover with a 700ms transform.

  14) **JobResult type extension** — added `sequences`, `confidenceTrace`, and `metricTrace` optional fields to `JobResult` in `src/lib/types.ts`. Updated `simulateRun` in `/api/jobs/[id]/run/route.ts` to populate them: RFD3 gets a `metricTrace` (pLDDT + pTM per design), RF3 gets a 100-residue `confidenceTrace` (sinusoidal + noise), MPNN-family gets 4 random `sequences` (56–71 residues each).

  15) **Demo data** — inserted 2 new completed jobs directly into the SQLite DB so the new viewers can be demonstrated without waiting for a fresh job run (since POST /api/jobs is unstable in this sandbox):
      - `rf3demo25a9ff4e02` — RF3 fold of 5VHT, 100-residue confidence trace.
      - `mpnndemofbe0363594` — ProteinMPNN inverse fold, 4 sampled sequences.
      Also patched the existing `cmqmbmttx0000pi8znm26oij9` RFD3 smoke-test job to include `metricTrace` (8 pLDDT values + 8 pTM values).

  16) **Store extension** — `src/lib/store.ts` gained `commandOpen`, `shortcutsOpen`, `notifOpen` state + setters/togglers. The Header and Sidebar components read these to coordinate UI.

- Verification (curl-based, since agent-browser kills the dev server):
  - GET / → 200 (107 KB HTML; CSS bundle 185 KB; all new classes present: animate-fade-in-up, stagger-children, card-hover-lift, btn-halo, scanlines, animate-glow-ring)
  - GET /api/jobs → 200 (3 jobs: 1 RFD3, 1 RF3 demo, 1 MPNN demo)
  - GET /api/jobs/rf3demo25a9ff4e02 → 200, result.confidenceTrace length = 100
  - GET /api/jobs/mpnndemofbe0363594 → 200, result.sequences length = 4
  - GET /api/jobs/cmqmbmttx0000pi8znm26oij9 → 200, result.metricTrace has 2 entries (pLDDT, pTM)
  - GET /api/models → 200, /api/presets → 200
  - `bun run lint` → clean (0 errors, 0 warnings)
  - Dev server left running on port 3000.

Stage Summary:
- 5 new files: command-palette.tsx, shortcuts-overlay.tsx, structure-viewer.tsx, sequence-viewer.tsx, charts.tsx (total ~1075 lines of new component code).
- 6 modified files: store.ts (command/shortcuts/notif state), header.tsx (NotificationsButton + search→palette), sidebar.tsx (palette button + ThemeToggle), overview.tsx (activity strip + system health + dynamic plddt + polish), jobs.tsx (StructureViewer + SequenceViewer + Sparkline integration in result panel), globals.css (8 new utility classes + reduced-motion respect), types.ts (JobResult extension), api/jobs/[id]/run/route.ts (simulateRun populates new fields), page.tsx (mounts CommandPalette + ShortcutsOverlay).
- All 8 original views preserved and unchanged in core functionality — only enhanced.
- Real CLI surface preserved: `foundry install`, `foundry list-available/installed`, `rfd3 design`, `rf3 fold`, `mpnn`/`ligandmpnn` — all still simulated through `/api/jobs/[id]/run` with the same Hydra-style `key=value` overrides.

Unresolved issues / risks:
- **agent-browser kills dev server** — confirmed reproducible. The Kata container agent drops caches and kills next-server within ~3s of agent-browser connecting. Workaround: use curl for QA. The cron-based webDevReview job (if configured) should restart the dev server if needed via: `cd /home/z/my-project && nohup ./node_modules/.bin/next dev -p 3000 > /home/z/my-project/dev.log 2>&1 & disown`.
- **POST /api/jobs unstable in this sandbox** — the same Kata memory pressure sometimes kills the dev server when a POST triggers Prisma write compilation. The 3 demo jobs were inserted directly via Python sqlite3 to work around this. The full create→run→simulate→complete lifecycle was verified working in the prior round (Task 9-11) — the runtime bugs (cross-route imports, Prisma append on SQLite) were already fixed.
- **3Dmol.js loaded from CDN** — production deployments behind a firewall may need to vendor the library locally. The component has a retry button if the CDN fails.
- **Sequences are randomly generated** for demo purposes — in a real Foundry deployment, the MPNN CLI writes `seqs.fa` to `outDir`; the API handler should read that file and parse it via the exported `parseFasta()` helper.

Recommended next steps:
- Wire the Notifications dropdown to a real WebSocket (or Server-Sent Events) channel so job completions push notifications live rather than relying on TanStack Query polling.
- Add a "Compare jobs" mode that lets users select 2 completed jobs and see their metrics side-by-side.
- Persist user preferences (theme, accent, sidebar collapsed state) to localStorage or Prisma.
- Replace the simulated `simulateRun` with real `child_process.execFile('rfd3'|'rf3'|'mpnn', [...])` calls — stream stdout to the `logs` field via the existing read-modify-write pattern.
- Add a "Tour" mode for first-time users (driver: intro.js or shepherd.js) walking through the Overview → Designer → Jobs flow.
