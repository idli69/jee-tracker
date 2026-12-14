# JEE Main 2027 — Accountability Tracker

A fast, no-friction accountability tracker for JEE Main 2027. Track 32 chapters across Physics, Chemistry, and Mathematics with three checkpoints each — **One-Shot**, **PYQs**, and **Revised** — plus full-length mock scores. Everything starts at **0% unchecked**, so the only thing that moves the needle is you.

Built with **Vite + Vanilla JavaScript (ES Modules) + hand-written CSS + Supabase JS v2** — no UI framework, no CSS framework, no runtime dependencies beyond Supabase.

![status](https://img.shields.io/badge/chapters-32-38bdf8) ![status](https://img.shields.io/badge/checkpoints-96-a78bfa) ![status](https://img.shields.io/badge/mocks-300%20marks-34d399)

## Features

- **Zero-lag load** — state is read from `localStorage` on first paint, then revalidated from Supabase in the background.
- **Instantly editable** — no PIN gate; check chapters, log PYQs, and add mocks the moment the page loads.
- **Optimistic sync** — changes hit the UI instantly and are upserted to Supabase after a 250ms debounce.
- **Live updates** — Supabase Realtime broadcasts changes to every open viewer.
- **Dual countdowns** — Attempt 1 (`20 Jan 2027`) and Attempt 2 (`02 Apr 2027`) show local days remaining plus the chapters-per-day pace still required.
- **Chapter PYQ logger** — every chapter has a `+5` / `+10` counter and a direct numeric field (clamped at zero). Totals roll into subject bars and the global PYQ count.
- **Daily PYQ goal + streak** — a compact `Today: X / 50 PYQs` bar resets at local midnight, and an `Xd streak` badge tracks consecutive active study days (any checkpoint toggle, PYQ log, or mock counts once per day).
- **Pick chapter** — the `Pick chapter` button scrolls to and highlights a random unstarted chapter (or a mastered-but-unrevised chapter when revising / Shift-clicked), killing decision fatigue.
- **Mock score trend + estimate** — a lightweight inline SVG sparkline shows recent mock scores, plus an estimated score projected from mastered chapters (scaling toward 150+ at 32/32).
- **Sectioned, minimal layout** — Chapters comes first, followed by Mocks and Plan. No decorative backgrounds, oversized cards, or animation. Search, `All` / `Pending` / `Mastered` filters, and a collapse-completed toggle stay out of the way.
- **Mastered badge** — a chapter is marked once **One-Shot + PYQs** are both checked.
- **One-click JSON backup** — `Export JSON` / `Import JSON` in the footer validates a backup before restoring it.
- **Keyboard polish** — press `/` to focus chapter search; compact bottom-right toasts confirm syncs, backups, and goal hits.
- **Minimal dark theme** — flat panels, hairline borders, and Inter + JetBrains Mono with tabular numbers. Responsive down to 320px.
- **Local fallback** — without Supabase credentials, the app still works and saves to this browser.

## Project structure

```text
.
├── index.html                  # Semantic layout, Google Fonts, mount points
├── src/
│   ├── style.css               # Flat dark theme, section layout, responsive rules
│   ├── main.js                 # Orchestrator, backup/import, shortcuts, event wiring
│   ├── data/
│   │   └── syllabus.js         # 32 chapters, exam attempts, state defaults/normalization
│   ├── lib/
│   │   ├── activity.js         # Daily PYQ goal + study streak (local-day)
│   │   ├── backup.js           # JSON export + schema validation
│   │   ├── progress.js         # Derived percentages and mastery stats
│   │   ├── supabase.js         # Client, cache, optimistic sync, realtime
│   │   └── toast.js            # Small auto-fading notification system
│   └── components/
│       ├── dashboard.js        # Plan section: countdowns, milestones, totals
│       ├── headerStats.js      # Streak, daily goal, sync status
│       ├── setupNotice.js      # Dismissible local-mode hint
│       ├── mocks.js            # Mock logger, sparkline, score estimate
│       └── chapters.js         # Search, filters, PYQ counters, roulette
├── .env.example
├── netlify.toml
├── vercel.json
└── README.md
```

## Quick start

Requirements: **Node.js 20.19+** (Node 22/24 recommended) and npm.

```bash
npm install
cp .env.example .env
npm run dev
```

Open the printed local URL. With placeholder credentials, the app runs in **local mode** and shows a dismissible setup notice.

```bash
npm run build     # production build in dist/
npm run preview   # preview the production build
```

## Environment variables

Create `.env` from `.env.example`:

```bash
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | No | Supabase Project URL (Project Settings → API). |
| `VITE_SUPABASE_ANON_KEY` | No | Supabase `anon` public key. Safe to expose in the browser. |

Placeholders are detected and treated as “not configured”, so the app falls back cleanly to localStorage.

## Supabase setup

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**.
3. Paste the entire SQL below and click **Run**.
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env` (or your hosting provider).
5. Restart `npm run dev` and rebuild/deploy.

```sql
-- ============================================================
-- JEE Main 2027 Accountability Tracker
-- Creates the single-row JSONB state table, public RLS policies,
-- seeds row id = 1 with all 32 chapters unchecked, and adds the
-- table to the Supabase Realtime publication.
-- Idempotent: safe to run more than once.
-- ============================================================

create table if not exists public.jee_tracker (
  id integer primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Public read/write policies are intentionally used because this app has
-- no user accounts. Treat the anon key as public and keep JSON backups.
alter table public.jee_tracker enable row level security;

grant select, insert, update on public.jee_tracker to anon, authenticated;

drop policy if exists "jee_tracker public read" on public.jee_tracker;
create policy "jee_tracker public read"
  on public.jee_tracker
  for select
  to anon, authenticated
  using (true);

drop policy if exists "jee_tracker public insert" on public.jee_tracker;
create policy "jee_tracker public insert"
  on public.jee_tracker
  for insert
  to anon, authenticated
  with check (id = 1);

drop policy if exists "jee_tracker public update" on public.jee_tracker;
create policy "jee_tracker public update"
  on public.jee_tracker
  for update
  to anon, authenticated
  using (id = 1)
  with check (id = 1);

-- Seed the all-unchecked state at id = 1. Every chapter starts with
-- zero checkpoints and a zero PYQ counter.
insert into public.jee_tracker (id, data)
select
  1,
  jsonb_build_object(
    'chapters',
    (
      select jsonb_object_agg(
        chapter_id,
        '{"oneshot": false, "pyqs": false, "rev": false, "pyqCount": 0}'::jsonb
      )
      from unnest(array[
        'phy-units-dimensions',
        'phy-kinematics',
        'phy-electrostatics',
        'phy-capacitance',
        'phy-current-electricity',
        'phy-gravitation',
        'phy-wpe-nlm',
        'phy-thermal',
        'phy-magnetic-effects',
        'phy-ray-optics',
        'phy-modern-physics',
        'phy-semiconductors',
        'chem-chemical-bonding',
        'chem-goc',
        'chem-periodic-table',
        'chem-atomic-structure',
        'chem-coordination',
        'chem-d-f-block',
        'chem-solutions',
        'chem-kinetics',
        'chem-electrochemistry',
        'chem-biomolecules',
        'math-sets-relations',
        'math-matrices',
        'math-determinants',
        'math-vectors',
        'math-2d-geometry',
        'math-3d-geometry',
        'math-sequences-series',
        'math-binomial',
        'math-statistics',
        'math-differential-equations'
      ]) as chapter_id
    ),
    'mocks', '[]'::jsonb,
    'activity', jsonb_build_object('days', '{}'::jsonb),
    'updatedAt', null
  )
on conflict (id) do nothing;

-- Add jee_tracker to the realtime publication exactly once.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'jee_tracker'
  ) then
    alter publication supabase_realtime add table public.jee_tracker;
  end if;
end
$$;
```

The app also auto-seeds row `id = 1` if it is missing, so you can run the app before the seed statement and it will create the row itself (assuming the insert policy exists).

### Verify Realtime

In the Supabase dashboard, go to **Database → Publications** and confirm `supabase_realtime` includes `jee_tracker`. Open the site in two tabs and toggle a checkbox in one tab — the other tab should update without a reload.

## Editing & security note

- The tracker is **immediately editable** on load (no PIN gate). This keeps the daily workflow frictionless.
- Because this is a single shared JSONB row with public anon policies, anyone with the project URL + anon key can read/write the row. That’s fine for a personal accountability tracker, but it is **not** real access control.
- For true authorization, add Supabase Auth and tighten RLS to authenticated users, or proxy writes through an Edge Function. Keep regular JSON backups (footer → Export JSON).

## State shape

The entire app state is one JSONB document in `public.jee_tracker.data`:

```json
{
  "chapters": {
    "phy-units-dimensions": {
      "oneshot": false,
      "pyqs": false,
      "rev": false,
      "pyqCount": 0
    }
  },
  "mocks": [
    {
      "id": "4f6c6c0e-8a8f-4a0e-9f7a-8f6f6c7c8f1a",
      "score": 142,
      "total": 300,
      "at": "2026-12-14T12:30:00.000Z"
    }
  ],
  "activity": {
    "days": {
      "2026-12-14": 18
    }
  },
  "updatedAt": "2026-12-14T12:30:00.000Z"
}
```

- Chapters missing from stored data are normalized to unchecked with `pyqCount: 0`.
- Chapter PYQ counts are whole numbers clamped to `0–999`; mock scores are clamped to `0–300`.
- Mocks are stored chronologically, capped at 500 entries.
- `activity.days` stores daily PYQ counts (local-day keys). Older rows without it are normalized safely.
- Sync is last-write-wins. The local cache is the source of truth while a write is pending.

## Deploy

Build output is static and lives in `dist/`.

### Vercel

```bash
npx vercel
npx vercel --prod
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in **Vercel → Project → Settings → Environment Variables**, then redeploy. `vercel.json` already sets the Vite framework, build command, and output directory.

### Netlify

```bash
npx netlify deploy --prod --dir=dist
```

Or connect the repo and use the included `netlify.toml` (`npm run build`, publish `dist`). Add the same environment variables in **Site settings → Environment variables**.

### Any static host

Run `npm run build` and upload `dist/`. Since Supabase is the backend, no server runtime is required.

## Notes

- Exam targets are **20 Jan 2027, 9:00 AM IST** (Attempt 1) and **2 Apr 2027, 9:00 AM IST** (Attempt 2). Update `EXAM_ATTEMPTS` in `src/data/syllabus.js` if the official dates change.
- The chapter pace in each countdown card is `pending chapters / local calendar days left`; a chapter is pending until all three checkpoints are complete.
- Initial state is always fully unchecked with zero PYQ counters; the first load shows `0 / 96` checkpoints and `0` mocks.
- The daily goal is **50 PYQs**, tracked in the browser’s local timezone and reset at local midnight.
- No analytics, no auth, no tracking. Only the Supabase URL/key you configure.
