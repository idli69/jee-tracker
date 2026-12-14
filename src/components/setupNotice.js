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
      <p class="setup-notice-text">
        <strong>Local mode.</strong> Progress is saved in this browser. Add your Supabase keys and
        run the SQL in <code>README.md</code> to enable live sync.
      </p>
      <button type="button" data-dismiss-setup class="setup-notice-dismiss" aria-label="Dismiss setup notice">
        Dismiss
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
    }, 150);
  });
}
