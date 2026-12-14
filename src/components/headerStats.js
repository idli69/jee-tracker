import { DAILY_PYQ_GOAL, getStreak, getTodayKey, getTodayPyqs } from '../lib/activity.js';

const SYNC_STATES = {
  local: {
    label: 'Local mode',
    title: 'Supabase is not connected. Progress is saved in this browser only.',
  },
  connecting: {
    label: 'Connecting…',
    title: 'Fetching the latest state from Supabase.',
  },
  syncing: {
    label: 'Saving…',
    title: 'Saving your latest changes to Supabase.',
  },
  synced: {
    label: 'Synced',
    title: 'Your changes are saved and live updates are connected.',
  },
  error: {
    label: 'Sync error',
    title: 'Changes are cached locally and will retry automatically.',
  },
};

export function createHeaderStats({ root, onLogPyqs, onGoalHit }) {
  if (!root) throw new Error('Header stats root is missing.');

  root.innerHTML = `
    <div class="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:gap-3">
      <span class="streak-badge is-zero" data-streak title="Consecutive active study days">
        <span class="streak-flame" aria-hidden="true">🔥</span>
        <span><span data-streak-count>0</span>d</span>
        <span class="hidden sm:inline">streak</span>
      </span>

      <div class="daily-goal" data-daily-goal>
        <div class="flex items-center justify-between gap-2">
          <span class="daily-goal-label">
            Today: <span data-today-pyqs>0</span> <span class="text-zinc-600">/ ${DAILY_PYQ_GOAL} PYQs</span>
          </span>
          <button
            type="button"
            data-log-pyqs
            class="daily-goal-add"
            title="Add 5 PYQs to today's count"
            aria-label="Log 5 PYQs for today"
          >+5</button>
        </div>
        <div
          data-daily-goal-track
          class="daily-goal-track"
          role="progressbar"
          aria-label="Daily PYQ goal"
          aria-valuemin="0"
          aria-valuemax="${DAILY_PYQ_GOAL}"
          aria-valuenow="0"
        >
          <div data-daily-goal-fill class="daily-goal-fill" style="width: 0%"></div>
        </div>
      </div>

      <div class="sync-badge" data-state="local" role="status" aria-live="polite">
        <span class="sync-dot" aria-hidden="true"></span>
        <span data-sync-label>Local mode</span>
      </div>
    </div>
  `;

  const streakBadge = root.querySelector('[data-streak]');
  const streakCount = root.querySelector('[data-streak-count]');
  const dailyGoal = root.querySelector('[data-daily-goal]');
  const todayPyqs = root.querySelector('[data-today-pyqs]');
  const dailyFill = root.querySelector('[data-daily-goal-fill]');
  const dailyTrack = root.querySelector('[data-daily-goal-track]');
  const logPyqsButton = root.querySelector('[data-log-pyqs]');
  const syncBadge = root.querySelector('.sync-badge');
  const syncLabel = root.querySelector('[data-sync-label]');

  let latestState = null;
  let renderedDay = getTodayKey();
  let goalDay = getTodayKey();
  let goalNotified = false;
  let hasRendered = false;
  let midnightTimer = null;

  function update(state) {
    latestState = state;
    renderedDay = getTodayKey();

    const done = getTodayPyqs(state);
    const streak = getStreak(state);
    const pct = Math.min(100, Math.round((done / DAILY_PYQ_GOAL) * 100));
    const goalHit = done >= DAILY_PYQ_GOAL;

    if (streakCount) streakCount.textContent = String(streak);
    if (streakBadge) {
      streakBadge.classList.toggle('is-zero', streak === 0);
      streakBadge.classList.toggle('is-hot', streak > 0);
      streakBadge.title =
        streak === 0
          ? 'No active streak yet. Toggle a checkpoint or log PYQs to start one today.'
          : `${streak}-day study streak. Keep it alive by touching a checkpoint today.`;
      streakBadge.setAttribute(
        'aria-label',
        streak === 0 ? '0 day study streak' : `${streak} day study streak`,
      );
    }

    if (todayPyqs) todayPyqs.textContent = String(done);
    if (dailyFill) dailyFill.style.width = `${pct}%`;
    if (dailyTrack) dailyTrack.setAttribute('aria-valuenow', String(Math.min(done, DAILY_PYQ_GOAL)));
    if (dailyGoal) {
      dailyGoal.classList.toggle('is-complete', goalHit);
      dailyGoal.title = `${done} of ${DAILY_PYQ_GOAL} PYQs logged today. Resets at local midnight.`;
      dailyGoal.setAttribute(
        'aria-label',
        `Today: ${done} of ${DAILY_PYQ_GOAL} PYQs${goalHit ? ', daily goal complete' : ''}`,
      );
    }

    // Fire the celebration only on the transition into a completed goal.
    if (!goalHit) goalNotified = false;

    if (!hasRendered) {
      hasRendered = true;
      goalNotified = goalHit;
    } else if (renderedDay !== goalDay) {
      goalDay = renderedDay;
      goalNotified = goalHit;
    } else if (goalHit && !goalNotified) {
      goalNotified = true;
      onGoalHit?.();
    }
  }

  function setSyncStatus(status) {
    const next = SYNC_STATES[status] ?? SYNC_STATES.local;
    if (!syncBadge) return;
    syncBadge.dataset.state = status;
    syncBadge.title = next.title;
    syncBadge.setAttribute('aria-label', next.title);
    if (syncLabel) syncLabel.textContent = next.label;
  }

  logPyqsButton?.addEventListener('click', () => {
    onLogPyqs?.(5);
  });

  function scheduleMidnightRefresh() {
    window.clearTimeout(midnightTimer);

    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      0,
      40,
    );

    midnightTimer = window.setTimeout(() => {
      if (latestState) update(latestState);
      scheduleMidnightRefresh();
    }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
  }

  scheduleMidnightRefresh();

  return {
    update,
    setSyncStatus,
    destroy() {
      window.clearTimeout(midnightTimer);
    },
  };
}
