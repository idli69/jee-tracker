import './style.css';
import { MOCK_TOTAL } from './data/syllabus.js';
import { DAILY_PYQ_GOAL, recordActivity } from './lib/activity.js';
import { downloadBackup, parseBackup } from './lib/backup.js';
import { hasRemote, tracker } from './lib/supabase.js';
import { toast } from './lib/toast.js';
import { mountSetupNotice } from './components/setupNotice.js';
import { createDashboard } from './components/dashboard.js';
import { createHeaderStats } from './components/headerStats.js';
import { createMocks } from './components/mocks.js';
import { createChapters } from './components/chapters.js';

const dashboardRoot = document.getElementById('dashboard-root');
const headerStatsRoot = document.getElementById('header-stats');
const mocksRoot = document.getElementById('mocks-root');
const chaptersRoot = document.getElementById('chapters-root');
const setupNoticeRoot = document.getElementById('setup-notice');
const exportButton = document.getElementById('export-json');
const importButton = document.getElementById('import-json');
const importFile = document.getElementById('import-file');

function createMockId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mock-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/* ------------------------------------------------------------------ */
/* Backup / restore                                                    */
/* ------------------------------------------------------------------ */

function handleExport() {
  downloadBackup(tracker.getState());
  toast('Backup exported', { tone: 'success', duration: 2200 });
}

async function handleImport(file) {
  if (!file) return;

  try {
    const next = parseBackup(await file.text());

    tracker.update((draft) => {
      draft.chapters = next.chapters;
      draft.mocks = next.mocks;
      draft.activity = next.activity;
    });

    toast(
      `Backup imported — ${next.mocks.length} mock${next.mocks.length === 1 ? '' : 's'} restored.`,
      { tone: 'success', duration: 3600 },
    );
  } catch (error) {
    console.warn('[jee-tracker] Import rejected', error);
    toast(error.message || 'Import failed — choose a valid tracker backup.', {
      tone: 'danger',
      duration: 5600,
    });
  } finally {
    if (importFile) importFile.value = '';
  }
}

/* ------------------------------------------------------------------ */
/* Views                                                               */
/* ------------------------------------------------------------------ */

const headerStats = createHeaderStats({
  root: headerStatsRoot,
  onLogPyqs(amount) {
    tracker.update((draft) => recordActivity(draft, { pyqsDelta: amount }));
  },
  onGoalHit() {
    toast(`Daily goal hit! ${DAILY_PYQ_GOAL} PYQs logged today.`, {
      tone: 'success',
      duration: 4500,
    });
  },
});

const dashboard = createDashboard({ root: dashboardRoot });

const chapters = createChapters({
  root: chaptersRoot,
  onToggle(chapterId, field, checked) {
    if (!['oneshot', 'pyqs', 'rev'].includes(field)) return;

    tracker.update((draft) => {
      const flags = draft.chapters[chapterId];
      if (!flags) return;

      flags[field] = Boolean(checked);
      // Any checkpoint toggle keeps the study streak alive for today.
      recordActivity(draft);
    });
  },
  onPyqChange(chapterId, nextCount) {
    const previous = tracker.getState().chapters[chapterId]?.pyqCount ?? 0;
    const delta = nextCount - previous;
    if (delta === 0) return;

    tracker.update((draft) => {
      const flags = draft.chapters[chapterId];
      if (!flags) return;

      flags.pyqCount = nextCount;
      recordActivity(draft, { pyqsDelta: delta });
    });
  },
  onPick(chapter, subject, mode) {
    const prefix =
      mode === 'revise' ? 'Revision pick' : mode === 'complete' ? 'Everything done' : 'Next up';
    toast(`${prefix}: ${chapter.name} · ${subject.short}`, {
      tone: mode === 'revise' ? 'warning' : 'default',
      duration: 3200,
    });
  },
});

const mocks = createMocks({
  root: mocksRoot,
  onAdd(score) {
    tracker.update((draft) => {
      draft.mocks.push({
        id: createMockId(),
        score,
        total: MOCK_TOTAL,
        at: new Date().toISOString(),
      });
      recordActivity(draft);
    });

    const count = tracker.getState().mocks.length;
    toast(`Mock ${count} logged — ${score}/${MOCK_TOTAL}.`, { tone: 'success' });
  },
  onDelete(id) {
    const current = tracker.getState().mocks;
    const index = current.findIndex((mock) => mock.id === id);
    if (index === -1) return;

    const removed = current[index];
    const number = index + 1;

    tracker.update((draft) => {
      draft.mocks = draft.mocks.filter((mock) => mock.id !== id);
    });

    toast(`Mock ${number} deleted — ${removed.score}/${MOCK_TOTAL}.`, {
      tone: 'danger',
      actionLabel: 'Undo',
      duration: 7000,
      onAction() {
        tracker.update((draft) => {
          draft.mocks.splice(Math.min(index, draft.mocks.length), 0, removed);
        });
        toast(`Mock restored — ${removed.score}/${MOCK_TOTAL}.`, { tone: 'success' });
      },
    });
  },
});

function renderAll() {
  const state = tracker.getState();
  dashboard.update(state);
  headerStats.update(state);
  chapters.update(state);
  mocks.update(state);
}

/* ------------------------------------------------------------------ */
/* Sync feedback                                                       */
/* ------------------------------------------------------------------ */

let lastStatus = tracker.getStatus();
let initialSyncSeen = false;
let syncErrorShown = false;

headerStats.setSyncStatus(lastStatus);
tracker.onStatus((status) => {
  headerStats.setSyncStatus(status);

  const previous = lastStatus;
  lastStatus = status;

  if (!hasRemote) return;

  if (status === 'synced' && ['connecting', 'syncing', 'error'].includes(previous)) {
    if (initialSyncSeen) {
      toast('Synced', { tone: 'success', duration: 1700 });
    } else {
      initialSyncSeen = true;
    }
  }

  if (status === 'error' && !syncErrorShown) {
    syncErrorShown = true;
    toast('Sync paused — changes are cached and will retry automatically.', {
      tone: 'warning',
      duration: 6000,
    });
  }
});

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

tracker.subscribe(renderAll);
renderAll();
mountSetupNotice(setupNoticeRoot, { hasRemote });

exportButton?.addEventListener('click', handleExport);
importButton?.addEventListener('click', () => importFile?.click());
importFile?.addEventListener('change', () => {
  const [file] = importFile.files ?? [];
  handleImport(file);
});

document.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;

  const target = event.target;
  if (
    target instanceof HTMLElement &&
    target.closest('input, textarea, select, [contenteditable="true"]')
  ) {
    return;
  }

  event.preventDefault();
  chapters.focusSearch();
});

tracker.hydrate().catch((error) => {
  console.error('[jee-tracker] Hydration failed', error);
});
