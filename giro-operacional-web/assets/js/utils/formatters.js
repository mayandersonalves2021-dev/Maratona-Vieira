export const MODULOS = Object.freeze({
  LOGISTICA_INSUMOS: 'LOGISTICA_INSUMOS',
  SUPORTE_OPERACIONAL: 'SUPORTE_OPERACIONAL',
  FEEDBACK_DEMANDA: 'FEEDBACK_DEMANDA',
  MELHORIAS_CONTINUAS: 'MELHORIAS_CONTINUAS',
});

export const STATUS_CHAMADO = Object.freeze({
  REPORTADO: 'REPORTADO',
  EM_ACAO: 'EM_ACAO',
  RESOLVIDO: 'RESOLVIDO',
});

export const ESCALONAMENTO_MIN_SETORES = 2;
export const MAX_ITEM_KEY_LENGTH = 100;
export const MAX_TITULO_LENGTH = 160;
export const SLA_URGENT_THRESHOLD_MINUTES = 15;

const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const STATUS_META_MAP = new Map([
  [STATUS_CHAMADO.REPORTADO, { label: 'Reportado', className: 'status-pill--reportado' }],
  [STATUS_CHAMADO.EM_ACAO, { label: 'Em ação', className: 'status-pill--em-acao' }],
  [STATUS_CHAMADO.RESOLVIDO, { label: 'Resolvido', className: 'status-pill--resolvido' }],
]);

const MODULO_LABEL_MAP = new Map([
  [MODULOS.LOGISTICA_INSUMOS, 'Logística & Insumos'],
  [MODULOS.SUPORTE_OPERACIONAL, 'Suporte Operacional'],
  [MODULOS.FEEDBACK_DEMANDA, 'Feedbacks & Demanda'],
  [MODULOS.MELHORIAS_CONTINUAS, 'Melhorias Contínuas'],
]);

const NIVEL_ENUM_MAP = new Map([
  ['N1_SUPERVISOR', 1],
  ['N2_GERENCIA', 2],
  ['N3_DIRETORIA', 3],
]);

const NIVEL_LABEL_MAP = new Map([
  [1, 'N1 • Supervisor'],
  [2, 'N2 • Gerência'],
  [3, 'N3 • Diretoria'],
  ['N1_SUPERVISOR', 'N1 • Supervisor'],
  ['N2_GERENCIA', 'N2 • Gerência'],
  ['N3_DIRETORIA', 'N3 • Diretoria'],
]);

const HTML_ESCAPE_MAP = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&#39;'],
]);

const STOPWORDS_CHAVE = new Set([
  'de', 'da', 'do', 'das', 'dos',
  'em', 'no', 'na', 'nos', 'nas',
  'e', 'para', 'com',
]);

/**
 * Formata um valor numérico para moeda brasileira (BRL).
 * @param {number|string|null|undefined} value
 * @returns {string}
 */
export function formatCurrencyBRL(value) {
  if (typeof value === 'boolean') {
    return BRL_FORMATTER.format(0);
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return BRL_FORMATTER.format(0);
  }
  return BRL_FORMATTER.format(numeric);
}

/**
 * Retorna rótulo e classe CSS para um status de chamado.
 * @param {string} status
 * @returns {{ label: string, className: string }}
 */
export function getStatusMeta(status) {
  if (STATUS_META_MAP.has(status)) {
    return STATUS_META_MAP.get(status);
  }
  return {
    label: status || 'Desconhecido',
    className: 'status-pill--reportado',
  };
}

/**
 * Retorna o nome legível do módulo operacional.
 * @param {string} modulo
 * @returns {string}
 */
export function getModuloLabel(modulo) {
  if (MODULO_LABEL_MAP.has(modulo)) {
    return MODULO_LABEL_MAP.get(modulo);
  }
  return modulo || 'Geral';
}

/**
 * Converte nível SLA numérico ou enum textual para inteiro >= 1.
 * @param {number|string|null|undefined} nivelAtual
 * @returns {number}
 */
export function resolveNivelNumero(nivelAtual) {
  if (typeof nivelAtual === 'string' && NIVEL_ENUM_MAP.has(nivelAtual)) {
    return NIVEL_ENUM_MAP.get(nivelAtual);
  }
  if (typeof nivelAtual === 'boolean') {
    return 1;
  }
  const parsed = Number(nivelAtual);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1;
}

/**
 * Determina se um chamado deve ser tratado como escalonado na UI.
 * @param {object} chamado
 * @param {{ ignoreResolved?: boolean }} [options]
 * @returns {boolean}
 */
export function isChamadoEscalonado(chamado, { ignoreResolved = true } = {}) {
  if (!chamado || chamado.modulo === MODULOS.MELHORIAS_CONTINUAS) {
    return false;
  }
  if (ignoreResolved && chamado.status === STATUS_CHAMADO.RESOLVIDO) {
    return false;
  }

  const setores = Array.isArray(chamado.contagemPorSetor)
    ? chamado.contagemPorSetor
    : Array.isArray(chamado.setores)
      ? chamado.setores
      : [];

  return Boolean(
    chamado.escalonado ||
      resolveNivelNumero(chamado.nivelAtual) >= 2 ||
      setores.length >= ESCALONAMENTO_MIN_SETORES,
  );
}

/**
 * Retorna o rótulo do nível de escalonamento SLA.
 * @param {number|string|null|undefined} nivel
 * @returns {string}
 */
export function getNivelEscalonamentoLabel(nivel) {
  if (NIVEL_LABEL_MAP.has(nivel)) {
    return NIVEL_LABEL_MAP.get(nivel);
  }
  const num = resolveNivelNumero(nivel);
  return NIVEL_LABEL_MAP.get(num) || `N${num}`;
}

/**
 * Formata os minutos restantes de SLA e indica estado crítico.
 * @param {number|string|null|undefined} minutes
 * @returns {{ text: string, urgent: boolean }}
 */
export function formatSlaRemaining(minutes) {
  if (
    minutes === null ||
    minutes === undefined ||
    typeof minutes === 'boolean' ||
    (typeof minutes === 'string' && minutes.trim() === '')
  ) {
    return { text: 'SLA ativo', urgent: false };
  }

  const numeric = Number(minutes);
  if (!Number.isFinite(numeric)) {
    return { text: 'SLA ativo', urgent: false };
  }

  if (numeric <= 0) {
    return { text: 'SLA vencido', urgent: true };
  }

  const mins = Math.ceil(numeric);
  if (mins < 60) {
    return { text: `SLA: ${mins} min`, urgent: mins <= SLA_URGENT_THRESHOLD_MINUTES };
  }

  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return {
    text: rest > 0 ? `SLA: ${hours}h ${rest}m` : `SLA: ${hours}h`,
    urgent: false,
  };
}

/**
 * Normaliza o texto de um item para formar uma itemChave consistente (máx. 100 chars).
 * @param {string} value
 * @returns {string}
 */
export function normalizeItemKey(value) {
  const tokens = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  const significant = tokens.filter((token) => !STOPWORDS_CHAVE.has(token));
  const joined = (significant.length > 0 ? significant : tokens).join('_');
  return joined.slice(0, MAX_ITEM_KEY_LENGTH).replace(/_+$/, '');
}

/**
 * Escapa caracteres HTML para renderização segura em templates.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP.get(char) || char);
}
