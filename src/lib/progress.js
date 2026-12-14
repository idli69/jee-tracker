import { SUBJECTS, TOTAL_CHAPTERS } from '../data/syllabus.js';

const pct = (done, total) => (total === 0 ? 0 : Math.round((done / total) * 100));

export function getFlags(state, chapterId) {
  return (
    state?.chapters?.[chapterId] ?? {
      oneshot: false,
      pyqs: false,
      rev: false,
      pyqCount: 0,
    }
  );
}

export function isMastered(flags) {
  return Boolean(flags?.oneshot && flags?.pyqs);
}

export function isComplete(flags) {
  return Boolean(flags?.oneshot && flags?.pyqs && flags?.rev);
}

export function countDone(flags) {
  return Number(Boolean(flags?.oneshot)) + Number(Boolean(flags?.pyqs)) + Number(Boolean(flags?.rev));
}

/**
 * Derived, render-ready numbers. Called on every state change — intentionally
 * cheap because there are only 32 chapters.
 */
export function computeProgress(state) {
  const milestones = { oneshot: 0, pyqs: 0, rev: 0 };
  let totalDone = 0;
  let masteredCount = 0;
  let completedCount = 0;
  let totalPyqs = 0;
  let pyqChapters = 0;

  const subjects = SUBJECTS.map((subject) => {
    let done = 0;
    let mastered = 0;
    let complete = 0;
    let subjectPyqs = 0;

    for (const chapter of subject.chapters) {
      const flags = getFlags(state, chapter.id);
      const chapterDone = countDone(flags);
      const chapterPyqs = Number(flags.pyqCount) || 0;

      done += chapterDone;
      totalDone += chapterDone;
      subjectPyqs += chapterPyqs;
      totalPyqs += chapterPyqs;

      if (chapterPyqs > 0) pyqChapters += 1;

      if (flags.oneshot) milestones.oneshot += 1;
      if (flags.pyqs) milestones.pyqs += 1;
      if (flags.rev) milestones.rev += 1;

      if (isMastered(flags)) {
        mastered += 1;
        masteredCount += 1;
      }
      if (isComplete(flags)) {
        complete += 1;
        completedCount += 1;
      }
    }

    const total = subject.chapters.length * 3;
    return {
      id: subject.id,
      name: subject.name,
      short: subject.short,
      accent: subject.accent,
      gradient: subject.gradient,
      chapterCount: subject.chapters.length,
      done,
      total,
      mastered,
      complete,
      pyqs: subjectPyqs,
      pct: pct(done, total),
    };
  });

  const totalTasks = TOTAL_CHAPTERS * 3;
  const mockScores = Array.isArray(state?.mocks) ? state.mocks.map((mock) => mock.score) : [];
  const mockAverage = mockScores.length
    ? Math.round(mockScores.reduce((sum, score) => sum + score, 0) / mockScores.length)
    : null;

  return {
    subjects,
    totalDone,
    totalTasks,
    overallPct: pct(totalDone, totalTasks),
    checkpoints: {
      oneshot: { done: milestones.oneshot, total: TOTAL_CHAPTERS, pct: pct(milestones.oneshot, TOTAL_CHAPTERS) },
      pyqs: { done: milestones.pyqs, total: TOTAL_CHAPTERS, pct: pct(milestones.pyqs, TOTAL_CHAPTERS) },
      rev: { done: milestones.rev, total: TOTAL_CHAPTERS, pct: pct(milestones.rev, TOTAL_CHAPTERS) },
    },
    masteredCount,
    completedCount,
    chapterCount: TOTAL_CHAPTERS,
    pendingChapters: TOTAL_CHAPTERS - completedCount,
    totalPyqs,
    pyqChapters,
    masteryPct: pct(masteredCount, TOTAL_CHAPTERS),
    mocks: {
      count: mockScores.length,
      average: mockAverage,
      best: mockScores.length ? Math.max(...mockScores) : null,
      latest: mockScores.length ? mockScores[mockScores.length - 1] : null,
    },
  };
}
