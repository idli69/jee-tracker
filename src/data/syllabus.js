/**
 * Single source of truth for the JEE Main 2027 syllabus.
 * Every chapter starts completely unchecked. Keep IDs stable — they are the
 * keys stored in the JSONB state inside Supabase and in localStorage.
 */

import { createDefaultActivity, normalizeActivity } from '../lib/activity.js';

export const EXAM_ATTEMPTS = [
  {
    id: 'attempt-1',
    name: 'Attempt 1',
    session: 'Session 1',
    label: '20 Jan 2027',
    date: '2027-01-20T09:00:00+05:30',
    calendar: [2027, 0, 20],
  },
  {
    id: 'attempt-2',
    name: 'Attempt 2',
    session: 'Session 2',
    label: '02 Apr 2027',
    date: '2027-04-02T09:00:00+05:30',
    calendar: [2027, 3, 2],
  },
];

export const MOCK_TOTAL = 300;
export const MAX_CHAPTER_PYQS = 999;

export const SUBJECTS = [
  {
    id: 'physics',
    name: 'Physics',
    short: 'PHY',
    accent: '#38bdf8',
    accentSoft: 'rgba(56, 189, 248, 0.12)',
    gradient: 'from-sky-500 to-cyan-400',
    icon: 'atom',
    chapters: [
      { id: 'phy-units-dimensions', name: 'Units & Dimensions' },
      { id: 'phy-kinematics', name: 'Kinematics' },
      { id: 'phy-electrostatics', name: 'Electrostatics' },
      { id: 'phy-capacitance', name: 'Capacitance' },
      { id: 'phy-current-electricity', name: 'Current Electricity' },
      { id: 'phy-gravitation', name: 'Gravitation' },
      { id: 'phy-wpe-nlm', name: 'Work Power & Energy + NLM' },
      { id: 'phy-thermal', name: 'Thermal Physics (KTG & Thermo)' },
      { id: 'phy-magnetic-effects', name: 'Magnetic Effects of Current' },
      { id: 'phy-ray-optics', name: 'Ray Optics & Optical Instruments' },
      { id: 'phy-modern-physics', name: 'Modern Physics (Dual Nature, Atoms, Nuclei)' },
      { id: 'phy-semiconductors', name: 'Semiconductors & Logic Gates' },
    ],
  },
  {
    id: 'chemistry',
    name: 'Chemistry',
    short: 'CHEM',
    accent: '#a78bfa',
    accentSoft: 'rgba(167, 139, 250, 0.12)',
    gradient: 'from-violet-500 to-amber-400',
    icon: 'flask',
    chapters: [
      { id: 'chem-chemical-bonding', name: 'Chemical Bonding' },
      { id: 'chem-goc', name: 'General Organic Chemistry (GOC)' },
      { id: 'chem-periodic-table', name: 'Periodic Table & Periodicity' },
      { id: 'chem-atomic-structure', name: 'Atomic Structure' },
      { id: 'chem-coordination', name: 'Coordination Compounds' },
      { id: 'chem-d-f-block', name: 'd- and f-Block Elements' },
      { id: 'chem-solutions', name: 'Solutions' },
      { id: 'chem-kinetics', name: 'Chemical Kinetics' },
      { id: 'chem-electrochemistry', name: 'Electrochemistry' },
      { id: 'chem-biomolecules', name: 'Biomolecules' },
    ],
  },
  {
    id: 'mathematics',
    name: 'Mathematics',
    short: 'MATH',
    accent: '#34d399',
    accentSoft: 'rgba(52, 211, 153, 0.12)',
    gradient: 'from-emerald-500 to-teal-400',
    icon: 'sigma',
    chapters: [
      { id: 'math-sets-relations', name: 'Sets & Relations' },
      { id: 'math-matrices', name: 'Matrices' },
      { id: 'math-determinants', name: 'Determinants' },
      { id: 'math-vectors', name: 'Vectors' },
      { id: 'math-2d-geometry', name: '2D Coordinate Geometry' },
      { id: 'math-3d-geometry', name: '3D Geometry' },
      { id: 'math-sequences-series', name: 'Sequences & Series' },
      { id: 'math-binomial', name: 'Binomial Theorem' },
      { id: 'math-statistics', name: 'Statistics' },
      { id: 'math-differential-equations', name: 'Differential Equations' },
    ],
  },
];

export const CHAPTERS = SUBJECTS.flatMap((subject) =>
  subject.chapters.map((chapter) => ({
    ...chapter,
    subjectId: subject.id,
    subjectName: subject.name,
    subjectShort: subject.short,
    accent: subject.accent,
  })),
);

export const TOTAL_CHAPTERS = CHAPTERS.length;
export const TOTAL_CHECKPOINTS = TOTAL_CHAPTERS * 3;
export const CHAPTER_IDS = new Set(CHAPTERS.map((chapter) => chapter.id));
export const CHECKPOINTS = [
  { key: 'oneshot', label: 'One-Shot' },
  { key: 'pyqs', label: 'PYQs' },
  { key: 'rev', label: 'Revised' },
];

export function normalizePyqCount(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.min(MAX_CHAPTER_PYQS, Math.max(0, Math.round(numeric)));
}

export function createDefaultState() {
  return {
    chapters: Object.fromEntries(
      CHAPTERS.map((chapter) => [
        chapter.id,
        { oneshot: false, pyqs: false, rev: false, pyqCount: 0 },
      ]),
    ),
    mocks: [],
    activity: createDefaultActivity(),
    updatedAt: null,
  };
}

function makeMockId(at, index) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mock-${Date.parse(at) || Date.now()}-${index}`;
}

/**
 * Makes any payload safe to render: fills in missing chapters as unchecked,
 * coerces booleans, and clamps mock scores. Unknown data is discarded.
 */
export function normalizeState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') return base;

  const sourceChapters = raw.chapters && typeof raw.chapters === 'object' ? raw.chapters : {};

  for (const chapter of CHAPTERS) {
    const flags = sourceChapters[chapter.id];
    base.chapters[chapter.id] = {
      oneshot: flags?.oneshot === true,
      pyqs: flags?.pyqs === true,
      rev: flags?.rev === true,
      pyqCount: normalizePyqCount(flags?.pyqCount),
    };
  }

  const sourceMocks = Array.isArray(raw.mocks) ? raw.mocks : [];
  base.mocks = sourceMocks
    .slice(0, 500)
    .map((mock, index) => {
      if (!mock || typeof mock !== 'object') return null;

      const scoreNumber = Number(mock.score);
      const score = Number.isFinite(scoreNumber)
        ? Math.min(MOCK_TOTAL, Math.max(0, Math.round(scoreNumber)))
        : null;
      if (score === null) return null;

      const parsedDate = new Date(mock.at);
      const at = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();

      const safeId =
        typeof mock.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(mock.id)
          ? mock.id
          : makeMockId(at, index);

      return {
        id: safeId,
        score,
        total: MOCK_TOTAL,
        at,
      };
    })
    .filter(Boolean)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  base.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : null;
  base.activity = normalizeActivity(raw.activity);
  return base;
}
