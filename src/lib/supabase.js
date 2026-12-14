import { createClient } from '@supabase/supabase-js';
import { createDefaultState, normalizeState } from '../data/syllabus.js';

const TABLE = 'jee_tracker';
const ROW_ID = 1;
const CACHE_KEY = 'jee-tracker:state:v1';
const PENDING_KEY = 'jee-tracker:pending-sync:v1';
const SYNC_DEBOUNCE_MS = 250;
const RETRY_MS = 6000;

const rawUrl = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

const PLACEHOLDER_PATTERN =
  /(your[-_\s]?project|your[-_\s]?supabase|your[-_\s]?anon|placeholder|example\.com|changeme|xxxxxxxx)/i;

function looksConfigured(url, key) {
  if (!url || !key) return false;
  if (PLACEHOLDER_PATTERN.test(url) || PLACEHOLDER_PATTERN.test(key)) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const hasRemote = looksConfigured(rawUrl, rawKey);

const client = hasRemote
  ? createClient(rawUrl, rawKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: { 'x-application-name': 'jee-main-2027-tracker' },
      },
      realtime: {
        params: { eventsPerSecond: 10 },
      },
    })
  : null;

/* ------------------------------------------------------------------ */
/* Persistence helpers                                                 */
/* ------------------------------------------------------------------ */

export function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return normalizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeCache(state) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(state));
  } catch {
    /* Storage may be unavailable (private mode/quota). App still works in memory. */
  }
}

function readPending() {
  if (!hasRemote) return false;
  try {
    return localStorage.getItem(PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

function markPending(pending) {
  if (!hasRemote) return;
  try {
    if (pending) localStorage.setItem(PENDING_KEY, '1');
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

export function createTracker() {
  const cached = readCache();
  let state = cached ?? createDefaultState();
  let status = hasRemote ? 'connecting' : 'local';
  let revision = 0;
  let syncedRevision = readPending() ? -1 : 0;
  let flushTimer = null;
  let retryTimer = null;
  let inFlight = false;
  let hydrated = false;
  let channel = null;

  const stateListeners = new Set();
  const statusListeners = new Set();

  function emit() {
    for (const listener of stateListeners) {
      try {
        listener(state);
      } catch (error) {
        console.error('[jee-tracker] State listener failed', error);
      }
    }
  }

  function setStatus(next) {
    if (status === next) return;
    status = next;
    for (const listener of statusListeners) {
      try {
        listener(status);
      } catch (error) {
        console.error('[jee-tracker] Status listener failed', error);
      }
    }
  }

  function applyState(next) {
    state = normalizeState(next);
    writeCache(state);
    emit();
  }

  function hasLocalEdits() {
    return revision > syncedRevision || readPending();
  }

  function scheduleFlush(delay = SYNC_DEBOUNCE_MS) {
    clearTimeout(flushTimer);
    clearTimeout(retryTimer);
    flushTimer = setTimeout(flush, delay);
  }

  function scheduleRetry() {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      flush();
    }, RETRY_MS);
  }

  function scheduleSeedRetry() {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      seed();
    }, RETRY_MS);
  }

  async function seed() {
    if (!client) return;

    try {
      const { error } = await client.from(TABLE).insert({
        id: ROW_ID,
        data: structuredClone(state),
        updated_at: new Date().toISOString(),
      });

      if (error) {
        if (error.code === '23505') {
          // Another tab seeded first. Pull that row instead of overwriting it.
          const { data, error: readError } = await client
            .from(TABLE)
            .select('data')
            .eq('id', ROW_ID)
            .maybeSingle();

          if (readError) throw readError;
          if (data?.data && !hasLocalEdits()) applyState(data.data);
        } else {
          throw error;
        }
      }

      if (hasLocalEdits()) {
        markPending(true);
        scheduleFlush();
      } else {
        markPending(false);
      }

      setStatus('synced');
      subscribeRealtime();
    } catch (error) {
      console.warn('[jee-tracker] Could not seed row. Check the SQL setup.', error?.message ?? error);
      setStatus('error');
      scheduleSeedRetry();
      subscribeRealtime();
    }
  }

  async function flush() {
    if (!client) {
      setStatus('local');
      return;
    }

    if (inFlight) {
      scheduleFlush(80);
      return;
    }

    if (!hasLocalEdits()) {
      setStatus('synced');
      return;
    }

    const targetRevision = revision;
    const snapshot = structuredClone(state);
    const updatedAt = new Date().toISOString();

    inFlight = true;
    clearTimeout(flushTimer);
    flushTimer = null;
    setStatus('syncing');

    try {
      const { error } = await client
        .from(TABLE)
        .upsert(
          { id: ROW_ID, data: snapshot, updated_at: updatedAt },
          { onConflict: 'id' },
        );

      if (error) throw error;

      syncedRevision = Math.max(syncedRevision, targetRevision);

      if (revision <= syncedRevision) {
        markPending(false);
        setStatus('synced');
        subscribeRealtime();
      } else {
        setStatus('syncing');
        scheduleFlush(50);
      }
    } catch (error) {
      console.warn(
        '[jee-tracker] Supabase sync failed; saved locally and will retry.',
        error?.message ?? error,
      );
      setStatus('error');
      scheduleRetry();
    } finally {
      inFlight = false;
    }
  }

  function subscribeRealtime() {
    if (!client || channel) return;

    channel = client
      .channel(`jee-tracker-row-${ROW_ID}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: TABLE,
          filter: `id=eq.${ROW_ID}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') return;
          if (hasLocalEdits()) return;
          if (!payload.new?.data) return;

          applyState(payload.new.data);
          setStatus('synced');
        },
      )
      .subscribe((channelStatus) => {
        if (channelStatus === 'SUBSCRIBED' && !hasLocalEdits()) {
          setStatus('synced');
        }
      });
  }

  async function hydrate() {
    if (!client) {
      setStatus('local');
      return;
    }
    if (hydrated) return;
    hydrated = true;

    // A previous tab closed before the 250ms debounce flushes. Push the cached
    // state instead of overwriting it with an older remote row.
    if (readPending()) {
      subscribeRealtime();
      await flush();
      return;
    }

    setStatus('connecting');

    try {
      const { data, error } = await client
        .from(TABLE)
        .select('data')
        .eq('id', ROW_ID)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        await seed();
        return;
      }

      if (!hasLocalEdits()) {
        applyState(data.data);
      }

      setStatus('synced');
      subscribeRealtime();
    } catch (error) {
      console.warn(
        '[jee-tracker] Could not load remote state; using local cache.',
        error?.message ?? error,
      );
      setStatus('error');
      subscribeRealtime();
      // Retry the initial read after a pause so a temporary network blip heals.
      setTimeout(() => {
        hydrated = false;
        hydrate();
      }, RETRY_MS);
    }
  }

  /**
   * Optimistic state update:
   * 1. localStorage + UI update synchronously
   * 2. Supabase upsert debounced 250ms
   */
  function update(mutator) {
    const draft = structuredClone(state);
    mutator(draft);
    draft.updatedAt = new Date().toISOString();

    state = normalizeState(draft);
    writeCache(state);
    emit();

    if (!client) {
      setStatus('local');
      return;
    }

    revision += 1;
    markPending(true);
    setStatus('syncing');
    scheduleFlush(SYNC_DEBOUNCE_MS);
  }

  if (hasRemote && typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      if (hasLocalEdits()) flush();
    });
    window.addEventListener('pagehide', () => {
      if (hasLocalEdits()) flush();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && hasLocalEdits()) flush();
    });

    // Keep multiple tabs in sync instantly, even when realtime isn't available.
    window.addEventListener('storage', (event) => {
      if (event.key !== CACHE_KEY || !event.newValue) return;
      if (hasLocalEdits()) return;
      try {
        const next = normalizeState(JSON.parse(event.newValue));
        state = next;
        emit();
      } catch {
        /* ignore malformed cross-tab data */
      }
    });
  }

  return {
    getState: () => state,
    getStatus: () => status,
    subscribe(listener) {
      stateListeners.add(listener);
      return () => stateListeners.delete(listener);
    },
    onStatus(listener) {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
    update,
    hydrate,
    flush,
  };
}

export const tracker = createTracker();
