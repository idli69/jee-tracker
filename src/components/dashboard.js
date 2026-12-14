import { EXAM_ATTEMPTS, TOTAL_CHECKPOINTS } from '../data/syllabus.js';
import { computeProgress } from '../lib/progress.js';

const RING_RADIUS = 52;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const DAY_MS = 86_400_000;

const ATTEMPTS = EXAM_ATTEMPTS.map((attempt) => ({
  ...attempt,
  at: new Date(attempt.date),
}));

function pad(value) {
  return String(value).padStart(2, '0');
}

function countdownParts(at, now = Date.now()) {
  const diff = Math.max(0, at.getTime() - now);
  return {
    days: Math.floor(diff / DAY_MS),
    hours: Math.floor((diff / 3_600_000) % 24),
    minutes: Math.floor((diff / 60_000) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}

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
  return ATTEMPTS.map(
    (attempt, index) => `
      <div class="countdown-attempt ${index > 0 ? 'is-secondary' : ''}">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span class="attempt-tag">${attempt.name}</span>
            <span class="font-mono text-[10px] uppercase tracking-[0.13em] text-zinc-500">${attempt.label}</span>
          </div>
          <p class="mt-1 text-[11px] text-zinc-500">${attempt.session} · 9:00 AM IST</p>
          <p class="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-600">
            <span data-pace="${attempt.id}">—</span> ch/day needed
          </p>
        </div>

        <div class="shrink-0 text-right">
          <div class="flex items-baseline justify-end gap-1.5">
            <span
              data-days="${attempt.id}"
              class="countdown-days ${index > 0 ? 'countdown-days--sm' : ''}"
            >--</span>
            <span class="font-mono text-[9px] uppercase tracking-[0.15em] text-zinc-500">days</span>
          </div>
          <p class="countdown-clock">
            <span data-hours="${attempt.id}">--</span><span aria-hidden="true">:</span><span data-minutes="${attempt.id}">--</span><span aria-hidden="true">:</span><span data-seconds="${attempt.id}">--</span>
          </p>
        </div>
      </div>`,
  ).join('');
}

function milestoneMarkup() {
  return [
    { key: 'oneshot', label: 'One-Shot', gradient: 'from-sky-500 to-cyan-400' },
    { key: 'pyqs', label: 'PYQs', gradient: 'from-violet-500 to-fuchsia-400' },
    { key: 'rev', label: 'Revised', gradient: 'from-emerald-500 to-teal-400' },
  ]
    .map(
      ({ key, label, gradient }) => `
        <div>
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-medium text-zinc-400">${label}</span>
            <span class="font-mono text-[10px] text-zinc-500">
              <span data-milestone-count="${key}">0</span>/32
            </span>
          </div>
          <div class="progress-track mt-2 h-1">
            <div
              data-milestone-fill="${key}"
              class="progress-fill bg-gradient-to-r ${gradient}"
              style="width: 0%"
            ></div>
          </div>
        </div>`,
    )
    .join('');
}

export function createDashboard({ root }) {
  if (!root) throw new Error('Dashboard root is missing.');

  root.innerHTML = `
    <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="section-kicker"><span class="kicker-dot"></span>Overview</p>
        <h2 class="section-title mt-1">Your JEE runway</h2>
      </div>
      <p class="hidden font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600 sm:block">
        32 chapters · 96 checkpoints
      </p>
    </div>

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <article class="glass-card countdown-card p-5 sm:p-6 lg:col-span-5">
        <div class="relative z-10">
          <div class="flex items-center justify-between gap-3">
            <p class="section-kicker">Live countdown</p>
            <span class="live-chip"><span class="live-dot"></span>JEE MAIN</span>
          </div>

          <div class="countdown-list">
            ${attemptsMarkup()}
          </div>

          <p class="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-600">
            Pace is based on chapters that still need all three checkpoints.
          </p>
        </div>
      </article>

      <article class="glass-card flex flex-col p-5 sm:p-6 lg:col-span-3">
        <div class="flex items-center justify-between gap-2">
          <p class="section-kicker">Overall</p>
          <span class="font-mono text-[10px] text-zinc-600">ALL SUBJECTS</span>
        </div>

        <div class="flex flex-1 flex-col items-center justify-center py-3">
          <div class="relative h-40 w-40">
            <svg
              data-ring-svg
              viewBox="0 0 120 120"
              class="h-full w-full -rotate-90"
              role="img"
              aria-label="Overall completion"
            >
              <defs>
                <linearGradient id="overall-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#38bdf8" />
                  <stop offset="52%" stop-color="#a78bfa" />
                  <stop offset="100%" stop-color="#34d399" />
                </linearGradient>
              </defs>
              <circle cx="60" cy="60" r="${RING_RADIUS}" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="8" />
              <circle
                data-ring
                cx="60"
                cy="60"
                r="${RING_RADIUS}"
                fill="none"
                stroke="url(#overall-gradient)"
                stroke-width="8"
                stroke-linecap="round"
                stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}"
                stroke-dashoffset="${RING_CIRCUMFERENCE.toFixed(2)}"
                class="progress-ring"
              />
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center">
              <span class="font-mono text-3xl font-semibold tracking-tight text-white">
                <span data-overall-pct>0</span><span class="text-lg text-zinc-500">%</span>
              </span>
              <span class="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-zinc-500">complete</span>
            </div>
          </div>
          <p class="mt-1 font-mono text-[10px] text-zinc-500">
            <span data-checkpoints-done>0</span> / ${TOTAL_CHECKPOINTS} checkpoints
          </p>
        </div>
      </article>

      <div class="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-4">
        <article class="glass-card col-span-2 p-4 sm:p-5">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="stat-label">Chapters mastered</p>
              <div class="mt-2 flex items-baseline gap-1.5">
                <span data-mastered-count class="stat-value">0</span>
                <span class="text-xs text-zinc-600">/ 32</span>
              </div>
            </div>
            <span class="mastery-glyph" aria-hidden="true">M</span>
          </div>
          <p class="mt-1 text-[11px] text-zinc-500">One-Shot + PYQs both complete</p>
        </article>

        <article class="glass-card p-4 sm:p-5">
          <p class="stat-label">Mocks logged</p>
          <div class="mt-2">
            <span data-mock-count class="stat-value">0</span>
          </div>
          <p class="mt-1 font-mono text-[10px] text-zinc-500">
            Avg <span data-mock-avg class="text-zinc-400">—</span>
          </p>
        </article>

        <article class="glass-card p-4 sm:p-5">
          <p class="stat-label">PYQs solved</p>
          <div class="mt-2">
            <span data-pyq-total class="stat-value">0</span>
          </div>
          <p class="mt-1 font-mono text-[10px] text-zinc-500">
            <span data-pyq-chapters>0</span>/32 chapters
          </p>
        </article>
      </div>
    </div>

    <article class="glass-card mt-4 p-5 sm:p-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="section-kicker">Depth</p>
          <h3 class="mt-1 text-base font-semibold text-zinc-100">Subject progress</h3>
        </div>
        <div class="text-right">
          <p class="font-mono text-2xl font-semibold tracking-tight text-zinc-100">
            <span data-mastery-pct>0</span><span class="text-sm text-zinc-500">%</span>
          </p>
          <p class="font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500">chapter mastery</p>
        </div>
      </div>

      <div class="progress-track mt-4 h-2">
        <div
          data-mastery-bar
          class="progress-fill bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400"
          style="width: 0%"
        ></div>
      </div>

      <div data-subject-bars class="mt-6 grid gap-x-8 gap-y-5 md:grid-cols-3"></div>

      <div class="mt-6 grid grid-cols-1 gap-4 border-t border-white/[0.06] pt-5 sm:grid-cols-3">
        ${milestoneMarkup()}
      </div>
    </article>
  `;

  const $ = (selector) => root.querySelector(selector);
  const ring = $('[data-ring]');
  const ringSvg = $('[data-ring-svg]');
  const subjectBars = $('[data-subject-bars]');

  const attemptRefs = Object.fromEntries(
    ATTEMPTS.map((attempt) => [
      attempt.id,
      {
        days: root.querySelector(`[data-days="${attempt.id}"]`),
        hours: root.querySelector(`[data-hours="${attempt.id}"]`),
        minutes: root.querySelector(`[data-minutes="${attempt.id}"]`),
        seconds: root.querySelector(`[data-seconds="${attempt.id}"]`),
        pace: root.querySelector(`[data-pace="${attempt.id}"]`),
      },
    ]),
  );

  const refs = {
    overallPct: $('[data-overall-pct]'),
    checkpointsDone: $('[data-checkpoints-done]'),
    mastered: $('[data-mastered-count]'),
    mockCount: $('[data-mock-count]'),
    mockAvg: $('[data-mock-avg]'),
    pyqTotal: $('[data-pyq-total]'),
    pyqChapters: $('[data-pyq-chapters]'),
    masteryPct: $('[data-mastery-pct]'),
    masteryBar: $('[data-mastery-bar]'),
  };

  const initialStats = computeProgress(null);

  subjectBars.innerHTML = initialStats.subjects
    .map(
      (subject) => `
        <div style="--subject-accent: ${subject.accent}">
          <div class="flex items-center justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2">
              <span class="subject-dot" aria-hidden="true"></span>
              <span class="truncate text-sm font-medium text-zinc-300">${subject.name}</span>
            </div>
            <span class="font-mono text-xs text-zinc-400">
              <span data-subject-pct="${subject.id}">0</span>%
            </span>
          </div>
          <div class="progress-track mt-2.5">
            <div
              data-subject-bar="${subject.id}"
              class="progress-fill bg-gradient-to-r ${subject.gradient}"
              style="width: 0%"
            ></div>
          </div>
          <p class="mt-2 font-mono text-[10px] text-zinc-600">
            <span data-subject-done="${subject.id}">0</span>/<span>${subject.total}</span> checkpoints
            · <span data-subject-mastered="${subject.id}">0</span> mastered
            · <span data-subject-pyqs="${subject.id}">0</span> PYQs
          </p>
        </div>`,
    )
    .join('');

  const subjectRefs = new Map(
    initialStats.subjects.map((subject) => [
      subject.id,
      {
        pct: subjectBars.querySelector(`[data-subject-pct="${subject.id}"]`),
        bar: subjectBars.querySelector(`[data-subject-bar="${subject.id}"]`),
        done: subjectBars.querySelector(`[data-subject-done="${subject.id}"]`),
        mastered: subjectBars.querySelector(`[data-subject-mastered="${subject.id}"]`),
        pyqs: subjectBars.querySelector(`[data-subject-pyqs="${subject.id}"]`),
      },
    ]),
  );

  const milestoneRefs = Object.fromEntries(
    ['oneshot', 'pyqs', 'rev'].map((key) => [
      key,
      {
        count: root.querySelector(`[data-milestone-count="${key}"]`),
        fill: root.querySelector(`[data-milestone-fill="${key}"]`),
      },
    ]),
  );

  let latestStats = initialStats;

  function updateClock() {
    const now = new Date();

    for (const attempt of ATTEMPTS) {
      const ref = attemptRefs[attempt.id];
      if (!ref) continue;

      const parts = countdownParts(attempt.at);
      const days = localDaysRemaining(attempt.calendar, now);
      const pace = formatPace(latestStats.pendingChapters, days);

      if (ref.days) ref.days.textContent = String(days);
      if (ref.hours) ref.hours.textContent = pad(parts.hours);
      if (ref.minutes) ref.minutes.textContent = pad(parts.minutes);
      if (ref.seconds) ref.seconds.textContent = pad(parts.seconds);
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

  function update(state) {
    latestStats = computeProgress(state);

    if (refs.overallPct) refs.overallPct.textContent = String(latestStats.overallPct);
    if (refs.checkpointsDone) refs.checkpointsDone.textContent = String(latestStats.totalDone);
    if (refs.mastered) refs.mastered.textContent = String(latestStats.masteredCount);
    if (refs.mockCount) refs.mockCount.textContent = String(latestStats.mocks.count);
    if (refs.mockAvg) {
      refs.mockAvg.textContent =
        latestStats.mocks.average === null ? '—' : String(latestStats.mocks.average);
    }
    if (refs.pyqTotal) refs.pyqTotal.textContent = String(latestStats.totalPyqs);
    if (refs.pyqChapters) refs.pyqChapters.textContent = String(latestStats.pyqChapters);
    if (refs.masteryPct) refs.masteryPct.textContent = String(latestStats.masteryPct);
    if (refs.masteryBar) refs.masteryBar.style.width = `${latestStats.masteryPct}%`;

    if (ring) {
      const offset = RING_CIRCUMFERENCE * (1 - latestStats.overallPct / 100);
      ring.style.strokeDashoffset = offset.toFixed(2);
      ringSvg?.setAttribute(
        'aria-label',
        `Overall completion: ${latestStats.overallPct}% — ${latestStats.totalDone} of ${latestStats.totalTasks} checkpoints`,
      );
    }

    for (const subject of latestStats.subjects) {
      const subjectRef = subjectRefs.get(subject.id);
      if (!subjectRef) continue;
      if (subjectRef.pct) subjectRef.pct.textContent = String(subject.pct);
      if (subjectRef.bar) subjectRef.bar.style.width = `${subject.pct}%`;
      if (subjectRef.done) subjectRef.done.textContent = String(subject.done);
      if (subjectRef.mastered) subjectRef.mastered.textContent = String(subject.mastered);
      if (subjectRef.pyqs) subjectRef.pyqs.textContent = String(subject.pyqs);
    }

    for (const [key, milestone] of Object.entries(latestStats.checkpoints)) {
      const ref = milestoneRefs[key];
      if (!ref) continue;
      if (ref.count) ref.count.textContent = String(milestone.done);
      if (ref.fill) ref.fill.style.width = `${milestone.pct}%`;
    }

    updateClock();
  }

  updateClock();
  const clockTimer = window.setInterval(updateClock, 1000);

  return {
    update,
    destroy() {
      window.clearInterval(clockTimer);
    },
  };
}
