/**
 * Local-day activity tracking for the study streak and daily PYQ goal.
 * Keys are `YYYY-MM-DD` in the browser's local timezone so the daily goal
 * resets exactly at local midnight.
 */

export const DAILY_PYQ_GOAL = 50;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TRACKED_DAYS = 400;

export function dateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayKey() {
  return dateKey();
}

export function shiftDateKey(key, delta) {
  const [year, month, day] = key.split('-').map(Number);
  return dateKey(new Date(year, month - 1, day + delta));
}

export function createDefaultActivity() {
  return { days: {} };
}

function isValidDayKey(key) {
  if (!DAY_PATTERN.test(key)) return false;

  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  );
}

/**
 * Accepts the canonical `{ days: { [date]: pyqCount } }` shape and, for
 * resilience, a bare `{ [date]: pyqCount }` map.
 */
export function normalizeActivity(raw) {
  const days = {};
  if (!raw || typeof raw !== 'object') return { days };

  const source =
    raw.days && typeof raw.days === 'object'
      ? raw.days
      : raw;

  const cutoff = shiftDateKey(getTodayKey(), -MAX_TRACKED_DAYS);

  for (const [key, value] of Object.entries(source)) {
    if (!isValidDayKey(key) || key < cutoff) continue;

    const numeric = Number(value);
    days[key] = Number.isFinite(numeric)
      ? Math.min(999, Math.max(0, Math.round(numeric)))
      : 0;
  }

  return { days };
}

/**
 * Call inside a tracker.update(draft => ...) mutator. Presence of today's key
 * is what makes a day count toward the streak; `pyqsDelta` increments/decrements
 * the daily goal counter.
 */
export function recordActivity(draft, { pyqsDelta = 0 } = {}) {
  if (!draft.activity || typeof draft.activity !== 'object') {
    draft.activity = createDefaultActivity();
  }
  if (!draft.activity.days || typeof draft.activity.days !== 'object') {
    draft.activity.days = {};
  }

  const today = getTodayKey();
  const current = Number(draft.activity.days[today]) || 0;
  const next = Math.max(0, Math.min(999, Math.round(current + pyqsDelta)));

  draft.activity.days[today] = next;
}

export function getTodayPyqs(state) {
  const raw = state?.activity?.days?.[getTodayKey()];
  const numeric = Number(raw);
  return Number.isFinite(numeric) ? Math.max(0, Math.round(numeric)) : 0;
}

/**
 * Consecutive active days ending today — or ending yesterday if today hasn't
 * been touched yet, so the streak doesn't vanish before the day is over.
 */
export function getStreak(state, now = new Date()) {
  const days = state?.activity?.days;
  if (!days || typeof days !== 'object') return 0;

  const isActive = (key) => Object.prototype.hasOwnProperty.call(days, key);
  const today = dateKey(now);

  let cursor = isActive(today) ? today : shiftDateKey(today, -1);
  if (!isActive(cursor)) return 0;

  let streak = 0;
  while (isActive(cursor)) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  return streak;
}
