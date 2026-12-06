export const DEFAULT_TOAST_DURATION_MS = 4200;

let hideTimerId = null;
let toastRenderSeq = 0;
let remainingDurationMs = 0;
let timerStartedAt = 0;
let isHovered = false;
let isFocusWithin = false;
const boundEscapeDocuments = new WeakSet();

const TYPE_CONFIG = {
  success: {
    className: 'giro-toast--success',
    badge: '✓',
    defaultTitle: 'Sucesso',
    role: 'status',
    ariaLive: 'polite',
  },
  error: {
    className: 'giro-toast--error',
    badge: '!',
    defaultTitle: 'Atenção',
    role: 'alert',
    ariaLive: 'assertive',
  },
  info: {
    className: '',
    badge: 'i',
    defaultTitle: 'Aviso',
    role: 'status',
    ariaLive: 'polite',
  },
};

function clearHideTimer() {
  if (hideTimerId !== null) {
    clearTimeout(hideTimerId);
    hideTimerId = null;
  }
}

function scheduleHideTimer(durationMs) {
  clearHideTimer();
  if (!(durationMs > 0)) {
    remainingDurationMs = 0;
    return;
  }

  remainingDurationMs = durationMs;
  if (isHovered || isFocusWithin) {
    return;
  }

  timerStartedAt = Date.now();
  hideTimerId = setTimeout(() => {
    hideTimerId = null;
    remainingDurationMs = 0;
    hideToast();
  }, durationMs);
}

function pauseHideTimer() {
  if (hideTimerId !== null) {
    const elapsed = Date.now() - timerStartedAt;
    remainingDurationMs = Math.max(0, remainingDurationMs - elapsed);
    clearHideTimer();
  }
}

function resumeHideTimer() {
  const toastEl = document.getElementById('giro-toast');
  if (!toastEl || toastEl.classList.contains('giro-toast--hidden')) {
    return;
  }
  if (isHovered || isFocusWithin) {
    return;
  }
  if (remainingDurationMs > 0) {
    scheduleHideTimer(remainingDurationMs);
  }
}

/**
 * Inicializa os listeners do toast (fechamento manual, pausa em hover/foco e tecla Escape)
 * após injeção de `partials/toast.html`.
 */
export function initToast() {
  const toastEl = document.getElementById('giro-toast');
  const closeBtn = document.getElementById('giro-toast-close');

  if (closeBtn && closeBtn.dataset?.bound !== 'true') {
    if (closeBtn.dataset) {
      closeBtn.dataset.bound = 'true';
    }
    closeBtn.addEventListener('click', () => hideToast());
  }

  if (toastEl && toastEl.dataset?.bound !== 'true') {
    if (toastEl.dataset) {
      toastEl.dataset.bound = 'true';
    }

    toastEl.addEventListener('mouseenter', () => {
      isHovered = true;
      pauseHideTimer();
    });

    toastEl.addEventListener('mouseleave', () => {
      isHovered = false;
      resumeHideTimer();
    });

    toastEl.addEventListener('focusin', () => {
      isFocusWithin = true;
      pauseHideTimer();
    });

    toastEl.addEventListener('focusout', (event) => {
      const nextTarget = event?.relatedTarget;
      const stillInside =
        Boolean(nextTarget) &&
        typeof toastEl.contains === 'function' &&
        toastEl.contains(nextTarget);
      if (!stillInside) {
        isFocusWithin = false;
        resumeHideTimer();
      }
    });
  }

  if (
    typeof document !== 'undefined' &&
    document &&
    typeof document.addEventListener === 'function' &&
    !boundEscapeDocuments.has(document)
  ) {
    boundEscapeDocuments.add(document);
    document.addEventListener('keydown', (event) => {
      if (event?.key !== 'Escape') return;
      const currentToast = document.getElementById('giro-toast');
      if (currentToast && !currentToast.classList.contains('giro-toast--hidden')) {
        hideToast();
      }
    });
  }
}

/**
 * Oculta o toast flutuante e limpa o temporizador ativo.
 */
export function hideToast() {
  const toastEl = document.getElementById('giro-toast');
  if (!toastEl) return;

  toastRenderSeq += 1;
  clearHideTimer();
  remainingDurationMs = 0;
  isHovered = false;
  isFocusWithin = false;

  const activeEl = document.activeElement;
  if (
    activeEl &&
    typeof toastEl.contains === 'function' &&
    toastEl.contains(activeEl) &&
    typeof activeEl.blur === 'function'
  ) {
    activeEl.blur();
  }

  toastEl.classList.add('giro-toast--hidden');
  toastEl.setAttribute('aria-hidden', 'true');
  document.getElementById('giro-toast-close')?.setAttribute('tabindex', '-1');
}

/**
 * Exibe uma notificação flutuante com auto-fechamento e suporte acessível a leitores de tela.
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
  const duration = Number.isFinite(options.duration) ? options.duration : DEFAULT_TOAST_DURATION_MS;
  const renderSeq = ++toastRenderSeq;

  toastEl.classList.remove('giro-toast--hidden', 'giro-toast--success', 'giro-toast--error');
  toastEl.setAttribute('role', cfg.role);
  toastEl.setAttribute('aria-live', cfg.ariaLive);
  toastEl.setAttribute('aria-hidden', 'false');
  document.getElementById('giro-toast-close')?.setAttribute('tabindex', '0');
  if (cfg.className) {
    toastEl.classList.add(cfg.className);
  }

  badgeEl.textContent = cfg.badge;

  const nextTitle = options.title || cfg.defaultTitle;
  const nextMessage = options.message || '';
  const applyTextContent = () => {
    if (renderSeq !== toastRenderSeq) return;
    titleEl.textContent = nextTitle;
    messageEl.textContent = nextMessage;
  };

  titleEl.textContent = '';
  messageEl.textContent = '';
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(applyTextContent);
  } else {
    applyTextContent();
  }

  scheduleHideTimer(duration);
}
