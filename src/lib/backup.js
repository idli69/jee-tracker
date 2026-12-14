import { CHAPTER_IDS, normalizeState } from '../data/syllabus.js';

const APP_ID = 'jee-main-2027-tracker';
const SCHEMA_VERSION = 2;

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function extractCandidate(parsed) {
  if (isPlainObject(parsed?.state)) return parsed.state;
  if (isPlainObject(parsed?.data)) return parsed.data;
  return parsed;
}

/**
 * Validates a backup before it is allowed to replace live state:
 * - must contain a chapters object with at least one known chapter id
 * - must contain a mocks array
 * - optional activity must be an object (daily keys are normalized later)
 */
export function parseBackup(text) {
  let parsed;

  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  const candidate = extractCandidate(parsed);

  if (!isPlainObject(candidate)) {
    throw new Error('The backup must contain a state object.');
  }
  if (!isPlainObject(candidate.chapters)) {
    throw new Error('The backup is missing its chapters object.');
  }
  if (!Array.isArray(candidate.mocks)) {
    throw new Error('The backup is missing its mocks array.');
  }
  if (candidate.activity != null && !isPlainObject(candidate.activity)) {
    throw new Error('The backup has an invalid activity object.');
  }

  const hasKnownChapter = Object.keys(candidate.chapters).some((id) => CHAPTER_IDS.has(id));
  if (!hasKnownChapter) {
    throw new Error('The backup does not contain any recognized chapters.');
  }

  return normalizeState(candidate);
}

export function createBackupPayload(state, now = new Date()) {
  return {
    app: APP_ID,
    version: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    state: normalizeState(state),
  };
}

export function downloadBackup(state, now = new Date()) {
  const payload = createBackupPayload(state, now);
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = `jee-tracker-backup-${now.toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return payload;
}
