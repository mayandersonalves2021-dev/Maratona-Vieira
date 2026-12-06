let hideTimerId = null;

const TYPE_CONFIG = {
  success: { className: 'giro-toast--success', badge: '✓', defaultTitle: 'Sucesso' },
  error: { className: 'giro-toast--error', badge: '!', defaultTitle: 'Atenção' },
  info: { className: '', badge: 'i', defaultTitle: 'Aviso' },
};

/**
 * Inicializa o listener de fechamento manual do toast após injeção de `partials/toast.html`.
 */
export function initToast() {
  const closeBtn = document.getElementById('giro-toast-close');
  if (!closeBtn || closeBtn.dataset.bound === 'true') {
    return;
  }

  closeBtn.dataset.bound = 'true';
  closeBtn.addEventListener('click', () => hideToast());
}

/**
 * Oculta o toast flutuante e limpa o temporizador ativo.
 */
export function hideToast() {
  const toastEl = document.getElementById('giro-toast');
  if (!toastEl) return;

  if (hideTimerId !== null) {
    clearTimeout(hideTimerId);
    hideTimerId = null;
  }

  toastEl.classList.add('giro-toast--hidden');
  toastEl.setAttribute('aria-hidden', 'true');
  document.getElementById('giro-toast-close')?.setAttribute('tabindex', '-1');
}

/**
 * Exibe uma notificação flutuante com auto-fechamento.
 * @param {string|{ title?: string, message: string, type?: 'info'|'success'|'error', duration?: number }} input
 * @param {'info'|'success'|'error'} [fallbackType]
 */
export function showToast(input, fallbackType = 'info') {
  const options =
    typeof input === 'string'
      ? { message: input, type: fallbackType }
      : (input || {});

  const toastEl = document.getElementById('giro-toast');
  const titleEl = document.getElementById('giro-toast-title');
  const messageEl = document.getElementById('giro-toast-message');
  const badgeEl = document.getElementById('giro-toast-badge');

  if (!toastEl || !titleEl || !messageEl || !badgeEl) {
    return;
  }

  initToast();

  const type = options.type && TYPE_CONFIG[options.type] ? options.type : 'info';
  const cfg = TYPE_CONFIG[type];
  const duration = Number.isFinite(options.duration) ? options.duration : 4200;

  toastEl.classList.remove('giro-toast--hidden', 'giro-toast--success', 'giro-toast--error');
  toastEl.setAttribute('aria-hidden', 'false');
  document.getElementById('giro-toast-close')?.setAttribute('tabindex', '0');
  if (cfg.className) {
    toastEl.classList.add(cfg.className);
  }

  badgeEl.textContent = cfg.badge;
  titleEl.textContent = options.title || cfg.defaultTitle;
  messageEl.textContent = options.message || '';

  if (hideTimerId !== null) {
    clearTimeout(hideTimerId);
    hideTimerId = null;
  }

  if (duration > 0) {
    hideTimerId = setTimeout(() => {
      hideToast();
    }, duration);
  }
}
