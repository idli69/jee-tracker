const MAX_VISIBLE = 3;

/**
 * Bottom-right, auto-fading notifications. The stack lives in index.html so
 * this module stays free of app state and can be imported anywhere.
 */
export function toast(message, options = {}) {
  const { tone = 'default', duration = 3800, actionLabel, onAction } = options;
  const root = document.getElementById('toast-root');
  if (!root) return;

  const el = document.createElement('div');
  el.className = `toast toast--${tone}`;
  el.setAttribute('role', 'status');

  const dot = document.createElement('span');
  dot.className = 'toast-dot';
  dot.setAttribute('aria-hidden', 'true');

  const text = document.createElement('p');
  text.className = 'toast-message';
  text.textContent = message;

  el.append(dot, text);

  let timer = null;
  let dismissed = false;

  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    clearTimeout(timer);
    el.classList.remove('is-visible');
    el.classList.add('is-leaving');
    window.setTimeout(() => el.remove(), 220);
  };

  if (actionLabel && typeof onAction === 'function') {
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'toast-action';
    action.textContent = actionLabel;
    action.addEventListener('click', () => {
      dismiss();
      onAction();
    });
    el.append(action);
  }

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'toast-close';
  close.setAttribute('aria-label', 'Dismiss notification');
  close.innerHTML = `
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path d="m6 6 12 12M18 6 6 18" stroke-linecap="round" />
    </svg>`;
  close.addEventListener('click', dismiss);
  el.append(close);

  root.append(el);
  while (root.children.length > MAX_VISIBLE) {
    root.firstElementChild?.remove();
  }

  requestAnimationFrame(() => el.classList.add('is-visible'));

  if (duration > 0) {
    timer = window.setTimeout(dismiss, duration);
    el.addEventListener('mouseenter', () => clearTimeout(timer));
    el.addEventListener('mouseleave', () => {
      if (!dismissed) timer = window.setTimeout(dismiss, 1800);
    });
  }
}
