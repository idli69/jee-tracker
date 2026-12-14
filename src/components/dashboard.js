import { EXAM_ATTEMPTS, TOTAL_CHECKPOINTS } from '../data/syllabus.js';
import { computeProgress } from '../lib/progress.js';

const DAY_MS = 86_400_000;

/** Calendar days in the visitor's local timezone, rounded across DST changes. */
function localDaysRemaining(calendar, now = new Date()) {
  const target = Date.UTC(calendar[0], calendar[1], calendar[2]);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((target - today) / DAY_MS));
}

function formatPace(pendingChapters, days) {
  if (pendingChapters <= 0) return '0';
  if (days <= 0) return '—';

  const pace = pendingChapters / days;
  if (pace >= 10) return String(Math.round(pace));

  return pace
    .toFixed(2)
    .replace(/0+$/, '')
    .replace(/\.$/, '');
}

function attemptsMarkup() {
  return EXAM_ATTEMPTS.map(
    (attempt) => `
      <div class="attempt">
        <div class="attempt-info">
          <p class="attempt-name">${attempt.name} · ${attempt.label}</p>
          <p class="attempt-meta">${attempt.session} · 9:00 AM IST</p>
          <p class="attempt-pace"><span data-pace="${attempt.id}">—</span> chapters/day needed</p>
        </div>
        <div class="attempt-count">
          <span data-days="${attempt.id}" class="attempt-days">--</span>
          <span class="attempt-days-label">days</span>
        </div>
      </div>`,
  ).join('');
}

function milestoneMarkup() {
  return [
    { key: 'oneshot', label: 'One-Shot' },
    { key: 'pyqs', label: 'PYQs' },
    { key: 'rev', label: 'Revised' },
  ]
    .map(
      ({ key, label }) => `
        <div class="milestone">
          <span class="milestone-label">${label}</span>
          <div class="milestone-track">
            <div data-milestone-fill="${key}" class="progress-fill" style="width: 0%"></div>
          </div>
          <span class="milestone-count"><span data-milestone-count="${key}">0</span>/32</span>
        </div>`,
    )
    .join('');
}

export function createDashboard({ root }) {
  if (!root) throw new Error('Dashboard root is missing.');

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2 class="section-title">Plan &amp; progress</h2>
        <p class="section-meta">Countdown, pace, and checkpoint totals</p>
      </div>
      <p class="section-meta">32 chapters · 96 checkpoints</p>
    </div>

    <div class="plan-grid">
      <article class="panel">
        <div class="panel-head">
          <h3 class="panel-title">Countdown</h3>
          <span class="panel-meta">local days</span>
        </div>
        <div class="countdown-list">
          ${attemptsMarkup()}
        </div>
      </article>

      <article class="panel">
        <div class="panel-head">
          <h3 class="panel-title">Checkpoints</h3>
          <span class="panel-meta">
            <span data-checkpoints-done>0</span> / ${TOTAL_CHECKPOINTS} done
          </span>
        </div>

        <div class="progress-summary">
          <div class="progress-summary-row">
            <span class="progress-caption"><strong><span data-overall-pct>0</span>%</strong> overall</span>
            <span class="progress-caption"><span data-mastery-pct>0</span>% mastered</span>
          </div>
          <div class="progress-track">
            <div data-overall-bar class="progress-fill" style="width: 0%"></div>
          </div>
          <div class="progress-track mastery-track">
            <div data-mastery-bar class="progress-fill" style="width: 0%"></div>
          </div>
        </div>

        <div class="milestones">
          ${milestoneMarkup()}
        </div>

        <div class="stats-list">
          <div class="stat-box">
            <p class="stat-label">Mastered</p>
            <p class="stat-value" data-mastered-count>0</p>
            <p class="stat-sub">of 32</p>
          </div>
          <div class="stat-box">
            <p class="stat-label">Mocks</p>
            <p class="stat-value" data-mock-count>0</p>
            <p class="stat-sub">avg <span data-mock-avg>—</span></p>
          </div>
          <div class="stat-box">
            <p class="stat-label">PYQs</p>
            <p class="stat-value" data-pyq-total>0</p>
            <p class="stat-sub"><span data-pyq-chapters>0</span>/32 chapters</p>
          </div>
        </div>
      </article>
    </div>
  `;

  const $ = (selector) => root.querySelector(selector);

  const attemptRefs = Object.fromEntries(
    EXAM_ATTEMPTS.map((attempt) => [
      attempt.id,
      {
        days: root.querySelector(`[data-days="${attempt.id}"]`),
        pace: root.querySelector(`[data-pace="${attempt.id}"]`),
      },
    ]),
  );

  const refs = {
    overallPct: $('[data-overall-pct]'),
    overallBar: $('[data-overall-bar]'),
    checkpointsDone: $('[data-checkpoints-done]'),
    masteryPct: $('[data-mastery-pct]'),
    masteryBar: $('[data-mastery-bar]'),
    mastered: $('[data-mastered-count]'),
    mockCount: $('[data-mock-count]'),
    mockAvg: $('[data-mock-avg]'),
    pyqTotal: $('[data-pyq-total]'),
    pyqChapters: $('[data-pyq-chapters]'),
  };

  const milestoneRefs = Object.fromEntries(
    ['oneshot', 'pyqs', 'rev'].map((key) => [
      key,
      {
        count: root.querySelector(`[data-milestone-count="${key}"]`),
        fill: root.querySelector(`[data-milestone-fill="${key}"]`),
      },
    ]),
  );

  let latestStats = computeProgress(null);
  let midnightTimer = null;

  function refreshCountdown() {
    const now = new Date();

    for (const attempt of EXAM_ATTEMPTS) {
      const ref = attemptRefs[attempt.id];
      if (!ref) continue;

      const days = localDaysRemaining(attempt.calendar, now);
      const pace = formatPace(latestStats.pendingChapters, days);

      if (ref.days) ref.days.textContent = String(days);
      if (ref.pace) {
        ref.pace.textContent = pace;
        ref.pace.title =
          latestStats.pendingChapters <= 0
            ? 'All chapters complete — maintain with revision and mocks.'
            : `${latestStats.pendingChapters} chapters still need work over ${days} day${
                days === 1 ? '' : 's'
              }.`;
      }
    }
  }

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
      50,
    );

    midnightTimer = window.setTimeout(() => {
      refreshCountdown();
      scheduleMidnightRefresh();
    }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
  }

  function update(state) {
    latestStats = computeProgress(state);

    if (refs.overallPct) refs.overallPct.textContent = String(latestStats.overallPct);
    if (refs.overallBar) refs.overallBar.style.width = `${latestStats.overallPct}%`;
    if (refs.checkpointsDone) refs.checkpointsDone.textContent = String(latestStats.totalDone);
    if (refs.masteryPct) refs.masteryPct.textContent = String(latestStats.masteryPct);
    if (refs.masteryBar) refs.masteryBar.style.width = `${latestStats.masteryPct}%`;
    if (refs.mastered) refs.mastered.textContent = String(latestStats.masteredCount);
    if (refs.mockCount) refs.mockCount.textContent = String(latestStats.mocks.count);
    if (refs.mockAvg) {
      refs.mockAvg.textContent =
        latestStats.mocks.average === null ? '—' : String(latestStats.mocks.average);
    }
    if (refs.pyqTotal) refs.pyqTotal.textContent = String(latestStats.totalPyqs);
    if (refs.pyqChapters) refs.pyqChapters.textContent = String(latestStats.pyqChapters);

    for (const [key, milestone] of Object.entries(latestStats.checkpoints)) {
      const ref = milestoneRefs[key];
      if (!ref) continue;
      if (ref.count) ref.count.textContent = String(milestone.done);
      if (ref.fill) ref.fill.style.width = `${milestone.pct}%`;
    }

    refreshCountdown();
  }

  refreshCountdown();
  scheduleMidnightRefresh();

  return {
    update,
    destroy() {
      window.clearTimeout(midnightTimer);
    },
  };
}
