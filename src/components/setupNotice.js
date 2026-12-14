const DISMISSED_KEY = 'jee-tracker:setup-dismissed:v1';

export function mountSetupNotice(root, { hasRemote }) {
  if (!root || hasRemote) return;

  try {
    if (localStorage.getItem(DISMISSED_KEY) === '1') return;
  } catch {
    /* Show the notice when storage is unavailable. */
  }

  root.innerHTML = `
    <div class="setup-notice" role="status">
      <span class="setup-notice-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" class="h-4 w-4">
          <ellipse cx="12" cy="6" rx="7.5" ry="3" />
          <path d="M4.5 6v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6M4.5 12v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" />
        </svg>
      </span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-medium text-zinc-200">Local mode — saved in this browser</p>
        <p class="mt-0.5 text-xs leading-relaxed text-zinc-500">
          Add your Supabase keys and run the SQL in <code>README.md</code> to enable live sync.
        </p>
      </div>
      <a
        href="https://supabase.com/dashboard"
        target="_blank"
        rel="noreferrer"
        class="btn-ghost hidden shrink-0 sm:inline-flex"
      >Open Supabase</a>
      <button type="button" data-dismiss-setup class="icon-btn shrink-0" aria-label="Dismiss setup notice">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18" stroke-linecap="round" />
        </svg>
      </button>
    </div>
  `;

  root.querySelector('[data-dismiss-setup]')?.addEventListener('click', () => {
    try {
      localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      /* ignore */
    }

    const notice = root.querySelector('.setup-notice');
    if (!notice) return;

    notice.classList.add('is-leaving');
    window.setTimeout(() => {
      root.innerHTML = '';
    }, 200);
  });
}
