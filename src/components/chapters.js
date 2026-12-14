import {
  CHECKPOINTS,
  MAX_CHAPTER_PYQS,
  SUBJECTS,
  TOTAL_CHAPTERS,
  TOTAL_CHECKPOINTS,
} from '../data/syllabus.js';
import {
  computeProgress,
  countDone,
  getFlags,
  isComplete,
  isMastered,
} from '../lib/progress.js';

const ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ESCAPE_MAP[char]);

const clampPyqs = (value) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.min(MAX_CHAPTER_PYQS, Math.floor(numeric)));
};

function checksMarkup(chapter, flags) {
  const name = escapeHtml(chapter.name);

  return CHECKPOINTS.map(
    ({ key, label }) => `
      <label class="check-pill" title="${escapeHtml(label)} · ${name}">
        <input
          type="checkbox"
          data-chapter-id="${chapter.id}"
          data-field="${key}"
          aria-label="${name} — ${escapeHtml(label)} complete"
          ${flags[key] ? 'checked' : ''}
        />
        <span class="check-pill-box" aria-hidden="true"></span>
        <span class="check-pill-label">${escapeHtml(label)}</span>
      </label>`,
  ).join('');
}

function pyqCounterMarkup(chapter, flags) {
  const name = escapeHtml(chapter.name);

  return `
    <div class="pyq-counter" title="Questions solved from ${name}">
      <span class="pyq-counter-label">PYQs</span>
      <button
        type="button"
        class="pyq-counter-step"
        data-pyq-add="5"
        data-chapter-id="${chapter.id}"
        aria-label="Add 5 PYQs to ${name}"
      >+5</button>
      <button
        type="button"
        class="pyq-counter-step"
        data-pyq-add="10"
        data-chapter-id="${chapter.id}"
        aria-label="Add 10 PYQs to ${name}"
      >+10</button>
      <input
        class="pyq-counter-input"
        data-pyq-input
        data-chapter-id="${chapter.id}"
        type="number"
        min="0"
        max="${MAX_CHAPTER_PYQS}"
        step="1"
        inputmode="numeric"
        value="${flags.pyqCount}"
        aria-label="PYQs solved in ${name}"
      />
    </div>
  `;
}

export function createChapters({ root, onToggle, onPyqChange, onPick }) {
  if (!root) throw new Error('Chapters root is missing.');

  root.innerHTML = `
    <div class="section-head">
      <div>
        <h2 class="section-title">Chapters</h2>
        <p class="section-meta">
          <span data-global-done>0</span> / ${TOTAL_CHECKPOINTS} checkpoints
          · <span data-global-pyqs>0</span> PYQs
        </p>
      </div>
      <p class="section-meta">${TOTAL_CHAPTERS} chapters</p>
    </div>

    <div class="toolbar">
      <input
        data-search
        type="search"
        class="search-input"
        placeholder="Search chapters"
        aria-label="Search chapters"
        aria-keyshortcuts="/"
        autocomplete="off"
        spellcheck="false"
      />

      <div class="filter-group" role="group" aria-label="Filter chapters">
        <button type="button" class="filter-pill is-active" data-filter="all" aria-pressed="true">
          All <span class="filter-count" data-filter-count="all">32</span>
        </button>
        <button type="button" class="filter-pill" data-filter="pending" aria-pressed="false">
          Pending <span class="filter-count" data-filter-count="pending">32</span>
        </button>
        <button type="button" class="filter-pill" data-filter="mastered" aria-pressed="false">
          Mastered <span class="filter-count" data-filter-count="mastered">0</span>
        </button>
      </div>

      <button
        type="button"
        data-roulette
        class="roulette-btn"
        title="Pick a random unstarted chapter. Hold Shift or use the Mastered filter to prioritise revision."
      >
        Pick chapter
      </button>

      <label class="toggle">
        <input type="checkbox" data-collapse class="sr-only" />
        <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span>
        <span>Collapse completed (<span data-complete-count>0</span>)</span>
      </label>
    </div>

    <div data-groups class="chapter-groups"></div>
  `;

  const searchInput = root.querySelector('[data-search]');
  const collapseInput = root.querySelector('[data-collapse]');
  const groups = root.querySelector('[data-groups]');
  const globalDone = root.querySelector('[data-global-done]');
  const globalPyqs = root.querySelector('[data-global-pyqs]');
  const countEls = {
    all: root.querySelector('[data-filter-count="all"]'),
    pending: root.querySelector('[data-filter-count="pending"]'),
    mastered: root.querySelector('[data-filter-count="mastered"]'),
  };
  const completeCount = root.querySelector('[data-complete-count]');
  const filterButtons = Array.from(root.querySelectorAll('[data-filter]'));
  const rouletteButton = root.querySelector('[data-roulette]');

  let query = '';
  let activeFilter = 'all';
  let collapseCompleted = false;
  let state = null;
  let pickTimer = null;

  function setFilter(filter) {
    activeFilter = filter;
    for (const button of filterButtons) {
      const isActive = button.dataset.filter === filter;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    }
    renderGroups();
  }

  filterButtons.forEach((button) => {
    button.addEventListener('click', () => setFilter(button.dataset.filter));
  });

  function resetView() {
    query = '';
    activeFilter = 'all';
    collapseCompleted = false;
    searchInput.value = '';
    collapseInput.checked = false;

    for (const button of filterButtons) {
      const isActive = button.dataset.filter === 'all';
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    }
  }

  function pickNext(preferRevision = false) {
    if (!state) return;

    const unstarted = [];
    const unrevised = [];
    const incomplete = [];
    const everything = [];

    for (const subject of SUBJECTS) {
      for (const chapter of subject.chapters) {
        const flags = getFlags(state, chapter.id);
        const entry = { chapter, subject };
        everything.push(entry);

        if (countDone(flags) === 0) unstarted.push(entry);
        if (isMastered(flags) && !flags.rev) unrevised.push(entry);
        if (!isComplete(flags)) incomplete.push(entry);
      }
    }

    let pool = everything;
    let mode = 'complete';

    if (preferRevision && unrevised.length > 0) {
      pool = unrevised;
      mode = 'revise';
    } else if (unstarted.length > 0) {
      pool = unstarted;
      mode = 'new';
    } else if (unrevised.length > 0) {
      pool = unrevised;
      mode = 'revise';
    } else if (incomplete.length > 0) {
      pool = incomplete;
      mode = 'pending';
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (!chosen) return;

    resetView();
    renderGroups();

    const row = groups.querySelector(`[data-chapter-row="${chosen.chapter.id}"]`);
    if (row) {
      groups.querySelectorAll('.is-picked').forEach((el) => el.classList.remove('is-picked'));
      window.clearTimeout(pickTimer);
      row.classList.add('is-picked');
      row.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'center',
      });
      pickTimer = window.setTimeout(() => row.classList.remove('is-picked'), 3400);
    }

    onPick?.(chosen.chapter, chosen.subject, mode);
  }

  rouletteButton?.addEventListener('click', (event) => {
    // Mastered filter or Shift prioritises revision; otherwise new chapters win.
    pickNext(event.shiftKey || activeFilter === 'mastered');
  });

  collapseInput.addEventListener('change', () => {
    collapseCompleted = collapseInput.checked;
    renderGroups();
  });

  searchInput.addEventListener('input', () => {
    query = searchInput.value.trim().toLowerCase();
    renderGroups();
  });

  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && searchInput.value) {
      searchInput.value = '';
      query = '';
      renderGroups();
    }
  });

  groups.addEventListener('change', (event) => {
    const checkbox = event.target.closest('input[data-chapter-id][data-field]');
    if (checkbox) {
      onToggle(checkbox.dataset.chapterId, checkbox.dataset.field, checkbox.checked);
      return;
    }

    const input = event.target.closest('[data-pyq-input]');
    if (!input) return;

    const chapterId = input.dataset.chapterId;
    const next = clampPyqs(input.value);
    input.value = String(next);
    onPyqChange?.(chapterId, next);
  });

  groups.addEventListener('click', (event) => {
    const clear = event.target.closest('[data-clear-filters]');
    if (clear) {
      resetView();
      renderGroups();
      return;
    }

    const stepButton = event.target.closest('[data-pyq-add]');
    if (!stepButton) return;

    const chapterId = stepButton.dataset.chapterId;
    const step = Number(stepButton.dataset.pyqAdd) || 0;
    const current = getFlags(state, chapterId).pyqCount;
    onPyqChange?.(chapterId, clampPyqs(current + step));
  });

  function matches(chapter, subject, flags) {
    if (query) {
      const haystack = `${chapter.name} ${subject.name} ${subject.short}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    if (activeFilter === 'pending' && isComplete(flags)) return false;
    if (activeFilter === 'mastered' && !isMastered(flags)) return false;
    if (collapseCompleted && isComplete(flags)) return false;
    return true;
  }

  function chapterRow(chapter, index, flags) {
    const mastered = isMastered(flags);
    const complete = isComplete(flags);
    const done = countDone(flags);
    const meta = complete
      ? '3/3 checkpoints · complete'
      : mastered
        ? `${done}/3 checkpoints · revision left`
        : `${done}/3 checkpoints`;

    return `
      <div
        class="chapter-row ${mastered ? 'is-mastered' : ''}"
        data-chapter-row="${chapter.id}"
      >
        <div class="chapter-main">
          <span class="chapter-num">${String(index + 1).padStart(2, '0')}</span>
          <div class="chapter-info">
            <div class="chapter-title-row">
              <h4 class="chapter-title">${escapeHtml(chapter.name)}</h4>
              ${mastered ? '<span class="badge-mastered">mastered</span>' : ''}
            </div>
            <p class="chapter-sub">${meta}</p>
          </div>
        </div>

        <div class="chapter-controls">
          ${pyqCounterMarkup(chapter, flags)}
          <div class="check-group">
            ${checksMarkup(chapter, flags)}
          </div>
        </div>
      </div>
    `;
  }

  function emptyState() {
    let title = 'No chapters match those filters.';
    let detail = 'Try a different search or clear the filters.';

    if (!query && activeFilter === 'mastered' && !collapseCompleted) {
      title = 'No mastered chapters yet.';
      detail = 'Check both One-Shot and PYQs to mark a chapter as mastered.';
    } else if (!query && activeFilter === 'pending' && collapseCompleted) {
      title = 'Nothing pending. That is the goal.';
      detail = 'Every chapter has all three checkpoints complete.';
    } else if (!query && collapseCompleted) {
      title = 'Completed chapters are collapsed.';
      detail = 'Turn off “Collapse completed” to show everything again.';
    }

    return `
      <div class="empty-state">
        <p class="empty-title">${title}</p>
        <p class="empty-detail">${detail}</p>
        <button type="button" data-clear-filters class="button button-ghost">Clear filters</button>
      </div>
    `;
  }

  function captureFocus() {
    const active = document.activeElement;
    if (!active || !(active instanceof HTMLElement)) return null;

    if (active.matches('input[data-chapter-id][data-field]')) {
      return { type: 'check', chapterId: active.dataset.chapterId, field: active.dataset.field };
    }
    if (active.matches('[data-pyq-input]')) {
      return { type: 'pyq-input', chapterId: active.dataset.chapterId };
    }
    if (active.matches('[data-pyq-add]')) {
      return {
        type: 'pyq-step',
        chapterId: active.dataset.chapterId,
        step: active.dataset.pyqAdd,
      };
    }
    return null;
  }

  function restoreFocus(target) {
    if (!target) return;

    if (target.type === 'check') {
      groups
        .querySelector(
          `input[data-chapter-id="${target.chapterId}"][data-field="${target.field}"]`,
        )
        ?.focus({ preventScroll: true });
    } else if (target.type === 'pyq-input') {
      groups
        .querySelector(`[data-pyq-input][data-chapter-id="${target.chapterId}"]`)
        ?.focus({ preventScroll: true });
    } else if (target.type === 'pyq-step') {
      groups
        .querySelector(
          `[data-pyq-add="${target.step}"][data-chapter-id="${target.chapterId}"]`,
        )
        ?.focus({ preventScroll: true });
    }
  }

  function renderGroups() {
    if (!state) return;

    const focusTarget = captureFocus();
    const stats = computeProgress(state);
    let html = '';

    for (const subject of SUBJECTS) {
      const subjectStat = stats.subjects.find((item) => item.id === subject.id);
      const rows = [];

      subject.chapters.forEach((chapter, index) => {
        const flags = getFlags(state, chapter.id);
        if (!matches(chapter, subject, flags)) return;
        rows.push(chapterRow(chapter, index, flags));
      });

      if (rows.length === 0) continue;

      html += `
        <article class="subject">
          <header class="subject-head">
            <div class="subject-info">
              <h3 class="subject-title">${subject.name}</h3>
              <p class="subject-meta">
                ${subject.chapters.length} chapters · ${subjectStat?.mastered ?? 0} mastered
              </p>
            </div>
            <div class="subject-head-right">
              <div class="progress-track subject-progress">
                <div class="progress-fill" style="width: ${subjectStat?.pct ?? 0}%"></div>
              </div>
              <span class="subject-pct">${subjectStat?.pct ?? 0}%</span>
            </div>
          </header>

          <div>${rows.join('')}</div>
        </article>
      `;
    }

    groups.innerHTML = html || emptyState();
    restoreFocus(focusTarget);
  }

  function update(nextState) {
    state = nextState;

    const stats = computeProgress(state);
    globalDone.textContent = String(stats.totalDone);
    globalPyqs.textContent = String(stats.totalPyqs);
    countEls.all.textContent = String(TOTAL_CHAPTERS);
    countEls.pending.textContent = String(TOTAL_CHAPTERS - stats.completedCount);
    countEls.mastered.textContent = String(stats.masteredCount);
    completeCount.textContent = String(stats.completedCount);

    renderGroups();
  }

  return {
    update,
    focusSearch() {
      searchInput.focus();
      searchInput.select();
    },
  };
}
