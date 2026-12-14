import { MOCK_TOTAL } from '../data/syllabus.js';
import { computeProgress } from '../lib/progress.js';

const TIMESTAMP_FORMAT = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function scoreTone(score) {
  if (score >= 240) return { text: 'text-emerald-300', bar: 'bg-emerald-400' };
  if (score >= 180) return { text: 'text-sky-300', bar: 'bg-sky-400' };
  if (score >= 120) return { text: 'text-amber-300', bar: 'bg-amber-400' };
  return { text: 'text-rose-300', bar: 'bg-rose-400' };
}

function formatTimestamp(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown time' : TIMESTAMP_FORMAT.format(date);
}

function chronologicalMocks(mocks) {
  return mocks
    .slice()
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}

/** Rough projection from mastered chapters: 20 marks at 0/32, 153+ at 32/32. */
function estimateScore(masteredCount) {
  return Math.min(160, Math.round(20 + masteredCount * 4.15));
}

function sparklineMarkup(mocks) {
  const scores = chronologicalMocks(mocks)
    .slice(-12)
    .map((mock) => mock.score);

  if (scores.length === 0) {
    return '<p class="sparkline-empty">Log a mock to start your trend line.</p>';
  }

  const width = 280;
  const height = 56;
  const padX = 5;
  const padY = 7;
  const count = scores.length;
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  const spread = Math.max(28, max - min);
  const low = Math.max(0, min - spread * 0.22);
  const high = Math.min(300, Math.max(max + spread * 0.22, low + 32));

  const xFor = (index) =>
    count === 1
      ? width / 2
      : padX + (index * (width - padX * 2)) / (count - 1);
  const yFor = (score) =>
    height - padY - ((score - low) / (high - low)) * (height - padY * 2);

  const points = scores.map((score, index) => [xFor(index), yFor(score)]);
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `M ${points[0][0].toFixed(1)} ${height} L ${points
    .map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' L ')} L ${points[points.length - 1][0].toFixed(1)} ${height} Z`;

  const dots = points
    .map(([x, y], index) => {
      const isLatest = index === points.length - 1;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isLatest ? 3.1 : 2.1}" class="${isLatest ? 'sparkline-dot sparkline-dot--latest' : 'sparkline-dot'}" />`;
    })
    .join('');

  const label = scores.map((score) => `${score}/300`).join(', ');

  return `
    <svg
      viewBox="0 0 ${width} ${height}"
      class="sparkline-svg"
      role="img"
      aria-label="Mock score trend: ${label}"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="mock-spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="rgba(56, 189, 248, 0.26)" />
          <stop offset="100%" stop-color="rgba(56, 189, 248, 0)" />
        </linearGradient>
        <linearGradient id="mock-spark-stroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#38bdf8" />
          <stop offset="55%" stop-color="#a78bfa" />
          <stop offset="100%" stop-color="#34d399" />
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${height - padY}" x2="${width - padX}" y2="${height - padY}" class="sparkline-guide" />
      <path d="${area}" fill="url(#mock-spark-fill)" />
      <polyline points="${line}" fill="none" stroke="url(#mock-spark-stroke)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      ${dots}
    </svg>
  `;
}

export function createMocks({ root, onAdd, onDelete }) {
  if (!root) throw new Error('Mocks root is missing.');

  root.innerHTML = `
    <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="section-kicker"><span class="kicker-dot kicker-dot--violet"></span>Practice</p>
        <h2 class="section-title mt-1">Full-length mocks</h2>
      </div>
      <div class="flex items-center gap-3">
        <span class="glass-chip hidden sm:inline-flex">NTA pattern · 300 marks</span>
        <div class="flex items-baseline gap-2">
          <span data-header-mock-count class="font-mono text-3xl font-semibold tracking-tight text-zinc-100">0</span>
          <span class="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">logged</span>
        </div>
      </div>
    </div>

    <article class="glass-card p-5 sm:p-6">
      <div class="grid grid-cols-3 divide-x divide-white/[0.06]">
        <div class="pr-4">
          <p class="stat-label">Mocks</p>
          <p data-stat-count class="mt-1 font-mono text-2xl font-semibold text-zinc-100">0</p>
        </div>
        <div class="px-4">
          <p class="stat-label">Average</p>
          <p class="mt-1 font-mono text-2xl font-semibold text-zinc-100">
            <span data-stat-average>—</span><span class="text-xs font-normal text-zinc-600">/300</span>
          </p>
        </div>
        <div class="pl-4">
          <p class="stat-label">Best</p>
          <p class="mt-1 font-mono text-2xl font-semibold text-zinc-100">
            <span data-stat-best>—</span><span class="text-xs font-normal text-zinc-600">/300</span>
          </p>
        </div>
      </div>

      <div class="mt-5 flex flex-col gap-4 border-t border-white/[0.06] pt-5 sm:flex-row sm:items-end sm:justify-between">
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-3">
            <p class="stat-label">Score trend</p>
            <p data-trend-caption class="font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-600">No mocks yet</p>
          </div>
          <div data-sparkline class="sparkline mt-2"></div>
        </div>

        <div class="estimate-pill shrink-0" data-estimate title="Rough projection from your mastered chapters">
          <span class="estimate-label">Est. score</span>
          <span class="estimate-value">
            <span data-estimate-value>—</span><span class="estimate-total">/300</span>
          </span>
        </div>
      </div>

      <form data-mock-form class="mt-5 flex flex-col gap-3 border-t border-white/[0.06] pt-5 sm:flex-row sm:items-end">
        <div class="min-w-0 flex-1">
          <label for="mock-score" class="stat-label">Log a full-length mock</label>
          <div class="score-input mt-2">
            <input
              id="mock-score"
              name="score"
              data-mock-input
              type="number"
              min="0"
              max="${MOCK_TOTAL}"
              step="1"
              inputmode="numeric"
              autocomplete="off"
              placeholder="142"
              aria-describedby="mock-form-error"
            />
            <span class="score-input-suffix">/ ${MOCK_TOTAL}</span>
          </div>
        </div>
        <button data-mock-submit type="submit" class="btn-primary h-[46px] shrink-0">
          Log score
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-4 w-4" aria-hidden="true">
            <path d="M12 5v14M5 12h14" stroke-linecap="round" />
          </svg>
        </button>
      </form>

      <p id="mock-form-error" data-form-error class="mt-2 hidden text-xs text-rose-300" role="alert"></p>

      <div data-mock-list class="mt-5 border-t border-white/[0.06]"></div>
    </article>
  `;

  const form = root.querySelector('[data-mock-form]');
  const input = root.querySelector('[data-mock-input]');
  const submit = root.querySelector('[data-mock-submit]');
  const errorEl = root.querySelector('[data-form-error]');
  const list = root.querySelector('[data-mock-list]');
  const headerCount = root.querySelector('[data-header-mock-count]');
  const statCount = root.querySelector('[data-stat-count]');
  const statAverage = root.querySelector('[data-stat-average]');
  const statBest = root.querySelector('[data-stat-best]');
  const sparkline = root.querySelector('[data-sparkline]');
  const trendCaption = root.querySelector('[data-trend-caption]');
  const estimatePill = root.querySelector('[data-estimate]');
  const estimateValue = root.querySelector('[data-estimate-value]');

  function clearError() {
    errorEl.textContent = '';
    errorEl.classList.add('hidden');
    input.classList.remove('input-error');
    input.removeAttribute('aria-invalid');
  }

  function showError(message) {
    errorEl.textContent = message;
    errorEl.classList.remove('hidden');
    input.classList.add('input-error');
    input.setAttribute('aria-invalid', 'true');
  }

  function renderList(mocks) {
    if (mocks.length === 0) {
      list.innerHTML = `
        <div class="py-10 text-center">
          <div class="empty-orb mx-auto" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" class="h-5 w-5">
              <path d="M5 20V10M12 20V4M19 20v-7" stroke-linecap="round" />
            </svg>
          </div>
          <p class="mt-3 text-sm font-medium text-zinc-300">No mocks logged yet.</p>
          <p class="mt-1 text-xs text-zinc-600">Your first full-length score sets the baseline.</p>
        </div>
      `;
      return;
    }

    const chronological = chronologicalMocks(mocks).map((mock, index) => ({ ...mock, number: index + 1 }));

    list.innerHTML = chronological
      .reverse()
      .map((mock) => {
        const tone = scoreTone(mock.score);
        const pct = Math.round((mock.score / MOCK_TOTAL) * 100);
        const isLatest = mock.number === chronological.length;

        return `
          <div class="mock-row" data-mock-row="${mock.id}">
            <div class="mock-index">${String(mock.number).padStart(2, '0')}</div>

            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <p class="text-sm font-medium text-zinc-200">Mock ${mock.number}</p>
                <span class="text-zinc-600">—</span>
                <p class="font-mono text-lg font-semibold tracking-tight ${tone.text}">
                  ${mock.score}<span class="text-xs font-normal text-zinc-600">/${MOCK_TOTAL}</span>
                </p>
                ${isLatest ? '<span class="mock-latest">LATEST</span>' : ''}
              </div>
              <p class="mt-0.5 font-mono text-[10px] text-zinc-600">${formatTimestamp(mock.at)}</p>
            </div>

            <div class="hidden w-24 sm:block">
              <div class="score-track">
                <div class="score-fill ${tone.bar}" style="width: ${pct}%"></div>
              </div>
            </div>
            <div class="w-10 text-right font-mono text-[10px] text-zinc-500">${pct}%</div>

            <button
              type="button"
              data-delete-mock="${mock.id}"
              class="icon-btn icon-btn--danger"
              aria-label="Delete Mock ${mock.number} (${mock.score} out of ${MOCK_TOTAL})"
              title="Delete this mock"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" class="h-4 w-4" aria-hidden="true">
                <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v5M14 11v5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>
        `;
      })
      .join('');
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const value = Number(input.value);
    if (input.value.trim() === '' || !Number.isFinite(value)) {
      showError('Enter a score between 0 and 300.');
      input.focus();
      return;
    }
    if (!Number.isInteger(value) || value < 0 || value > MOCK_TOTAL) {
      showError(`Score must be a whole number from 0 to ${MOCK_TOTAL}.`);
      input.focus();
      return;
    }

    clearError();
    onAdd(value);
    input.value = '';
    input.focus();
  });

  input.addEventListener('input', clearError);

  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-delete-mock]');
    if (!button) return;
    onDelete(button.dataset.deleteMock);
  });

  function update(state) {
    const stats = computeProgress(state);
    const mocks = state?.mocks ?? [];

    headerCount.textContent = String(stats.mocks.count);
    statCount.textContent = String(stats.mocks.count);
    statAverage.textContent = stats.mocks.average === null ? '—' : String(stats.mocks.average);
    statBest.textContent = stats.mocks.best === null ? '—' : String(stats.mocks.best);

    const chronological = chronologicalMocks(mocks).slice(-12);
    sparkline.innerHTML = sparklineMarkup(mocks);
    if (trendCaption) {
      trendCaption.textContent =
        chronological.length === 0
          ? 'No mocks yet'
          : chronological.length === 1
            ? '1 mock logged'
            : `Last ${chronological.length} mocks`;
    }

    const estimate = estimateScore(stats.masteredCount);
    if (estimateValue) estimateValue.textContent = String(estimate);
    if (estimatePill) {
      estimatePill.title = `Rough projection: ${stats.masteredCount}/32 chapters mastered. Scales to 150+ as mastery nears 32/32.`;
      estimatePill.setAttribute(
        'aria-label',
        `Estimated score ${estimate} out of ${MOCK_TOTAL}, based on ${stats.masteredCount} of 32 mastered chapters`,
      );
    }

    renderList(mocks);
  }

  return { update };
}
