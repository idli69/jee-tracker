import { MOCK_TOTAL } from '../data/syllabus.js';
import { computeProgress } from '../lib/progress.js';

const TIMESTAMP_FORMAT = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function formatTimestamp(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown time' : TIMESTAMP_FORMAT.format(date);
}

function chronologicalMocks(mocks) {
  return mocks
    .slice()
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}

/** Rough projection from mastered chapters: 20 marks at 0/32, 150+ at 32/32. */
function estimateScore(masteredCount) {
  return Math.min(160, Math.round(20 + masteredCount * 4.15));
}

function sparklineMarkup(mocks) {
  const scores = chronologicalMocks(mocks)
    .slice(-12)
    .map((mock) => mock.score);

  if (scores.length === 0) {
    return '<p class="sparkline-empty">No mocks yet.</p>';
  }

  const width = 300;
  const height = 48;
  const padX = 4;
  const padY = 6;
  const count = scores.length;
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  const spread = Math.max(28, max - min);
  const low = Math.max(0, min - spread * 0.22);
  const high = Math.min(300, Math.max(max + spread * 0.22, low + 32));

  const xFor = (index) =>
    count === 1 ? width / 2 : padX + (index * (width - padX * 2)) / (count - 1);
  const yFor = (score) =>
    height - padY - ((score - low) / (high - low)) * (height - padY * 2);

  const points = scores.map((score, index) => [xFor(index), yFor(score)]);
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lastX, lastY] = points[points.length - 1];
  const label = scores.map((score) => `${score}/300`).join(', ');

  return `
    <svg
      viewBox="0 0 ${width} ${height}"
      class="sparkline-svg"
      role="img"
      aria-label="Mock score trend: ${label}"
      preserveAspectRatio="none"
    >
      <polyline
        points="${line}"
        fill="none"
        stroke="#38bdf8"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        vector-effect="non-scaling-stroke"
      />
      <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="2.5" class="sparkline-dot" />
    </svg>
  `;
}

export function createMocks({ root, onAdd, onDelete }) {
  if (!root) throw new Error('Mocks root is missing.');

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2 class="section-title">Mocks</h2>
        <p class="section-meta">Full-length scores out of ${MOCK_TOTAL}</p>
      </div>
      <p class="section-meta"><span data-header-mock-count>0</span> logged</p>
    </div>

    <article class="panel">
      <div class="mock-stats">
        <div class="mock-stat">
          <p class="mock-stat-label">Mocks</p>
          <p class="mock-stat-value" data-stat-count>0</p>
        </div>
        <div class="mock-stat">
          <p class="mock-stat-label">Average</p>
          <p class="mock-stat-value">
            <span data-stat-average>—</span><span class="mock-stat-suffix">/300</span>
          </p>
        </div>
        <div class="mock-stat">
          <p class="mock-stat-label">Best</p>
          <p class="mock-stat-value">
            <span data-stat-best>—</span><span class="mock-stat-suffix">/300</span>
          </p>
        </div>
        <div class="mock-stat" data-estimate>
          <p class="mock-stat-label">Estimated</p>
          <p class="mock-stat-value">
            <span data-estimate-value>—</span><span class="mock-stat-suffix">/300</span>
          </p>
        </div>
      </div>

      <div class="trend">
        <div class="trend-head">
          <span class="trend-title">Score trend</span>
          <span data-trend-caption class="trend-caption">No mocks yet</span>
        </div>
        <div data-sparkline class="sparkline"></div>
      </div>

      <form data-mock-form class="mock-form">
        <div>
          <label for="mock-score" class="mock-form-label">Log a full-length mock</label>
          <div class="score-input">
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
        <button data-mock-submit type="submit" class="button button-primary">Log score</button>
      </form>

      <p id="mock-form-error" data-form-error class="form-error" role="alert" hidden></p>

      <div data-mock-list class="mock-list"></div>
    </article>
  `;

  const form = root.querySelector('[data-mock-form]');
  const input = root.querySelector('[data-mock-input]');
  const errorEl = root.querySelector('[data-form-error]');
  const list = root.querySelector('[data-mock-list]');
  const headerCount = root.querySelector('[data-header-mock-count]');
  const statCount = root.querySelector('[data-stat-count]');
  const statAverage = root.querySelector('[data-stat-average]');
  const statBest = root.querySelector('[data-stat-best]');
  const sparkline = root.querySelector('[data-sparkline]');
  const trendCaption = root.querySelector('[data-trend-caption]');
  const estimateStat = root.querySelector('[data-estimate]');
  const estimateValue = root.querySelector('[data-estimate-value]');

  function clearError() {
    errorEl.textContent = '';
    errorEl.hidden = true;
    input.classList.remove('input-error');
    input.removeAttribute('aria-invalid');
  }

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
    input.classList.add('input-error');
    input.setAttribute('aria-invalid', 'true');
  }

  function renderList(mocks) {
    if (mocks.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <p class="empty-title">No mocks logged yet.</p>
          <p class="empty-detail">Your first full-length score sets the baseline.</p>
        </div>
      `;
      return;
    }

    const chronological = chronologicalMocks(mocks).map((mock, index) => ({
      ...mock,
      number: index + 1,
    }));

    list.innerHTML = chronological
      .slice()
      .reverse()
      .map((mock) => {
        const isLatest = mock.number === chronological.length;

        return `
          <div class="mock-row" data-mock-row="${mock.id}">
            <span class="mock-index">${String(mock.number).padStart(2, '0')}</span>

            <div class="mock-main">
              <div class="mock-line">
                <span class="mock-score">
                  ${mock.score}<span class="mock-total">/${MOCK_TOTAL}</span>
                </span>
                ${isLatest ? '<span class="mock-latest">latest</span>' : ''}
              </div>
              <p class="mock-date">${formatTimestamp(mock.at)}</p>
            </div>

            <button
              type="button"
              data-delete-mock="${mock.id}"
              class="delete-button"
              aria-label="Delete Mock ${mock.number} (${mock.score} out of ${MOCK_TOTAL})"
            >Delete</button>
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

    const recent = chronologicalMocks(mocks).slice(-12);
    sparkline.innerHTML = sparklineMarkup(mocks);
    if (trendCaption) {
      trendCaption.textContent =
        recent.length === 0
          ? 'No mocks yet'
          : recent.length === 1
            ? '1 mock logged'
            : `Last ${recent.length} mocks`;
    }

    const estimate = estimateScore(stats.masteredCount);
    if (estimateValue) estimateValue.textContent = String(estimate);
    if (estimateStat) {
      estimateStat.title = `Rough projection: ${stats.masteredCount}/32 chapters mastered. Scales to 150+ as mastery nears 32/32.`;
      estimateStat.setAttribute(
        'aria-label',
        `Estimated score ${estimate} out of ${MOCK_TOTAL}, based on ${stats.masteredCount} of 32 mastered chapters`,
      );
    }

    renderList(mocks);
  }

  return { update };
}
