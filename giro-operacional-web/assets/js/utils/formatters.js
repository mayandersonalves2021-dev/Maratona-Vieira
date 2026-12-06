const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const STATUS_META_MAP = {
  REPORTADO: { label: 'Reportado', className: 'status-pill--reportado' },
  EM_ACAO: { label: 'Em ação', className: 'status-pill--em-acao' },
  RESOLVIDO: { label: 'Resolvido', className: 'status-pill--resolvido' },
};

const MODULO_LABEL_MAP = {
  LOGISTICA_INSUMOS: 'Logística & Insumos',
  SUPORTE_OPERACIONAL: 'Suporte Operacional',
  FEEDBACK_DEMANDA: 'Feedbacks & Demanda',
  MELHORIAS_CONTINUAS: 'Melhorias Contínuas',
};

const NIVEL_LABEL_MAP = {
  1: 'N1 • Supervisor',
  2: 'N2 • Gerência',
  3: 'N3 • Diretoria',
  N1_SUPERVISOR: 'N1 • Supervisor',
  N2_GERENCIA: 'N2 • Gerência',
  N3_DIRETORIA: 'N3 • Diretoria',
};

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Formata um valor numérico para moeda brasileira (BRL).
 * @param {number|string|null|undefined} value
 * @returns {string}
 */
export function formatCurrencyBRL(value) {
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
  return STATUS_META_MAP[status] || {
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
  return MODULO_LABEL_MAP[modulo] || modulo || 'Geral';
}

/**
 * Retorna o rótulo do nível de escalonamento SLA.
 * @param {number|string} nivel
 * @returns {string}
 */
export function getNivelEscalonamentoLabel(nivel) {
  return NIVEL_LABEL_MAP[nivel] || `N${nivel || 1}`;
}

const STOPWORDS_CHAVE = new Set([
  'de', 'da', 'do', 'das', 'dos',
  'em', 'no', 'na', 'nos', 'nas',
  'e', 'para', 'com',
]);

/**
 * Formata os minutos restantes de SLA e indica estado crítico.
 * @param {number|string|null|undefined} minutes
 * @returns {{ text: string, urgent: boolean }}
 */
export function formatSlaRemaining(minutes) {
  if (
    minutes === null ||
    minutes === undefined ||
    (typeof minutes === 'string' && minutes.trim() === '')
  ) {
    return { text: 'SLA ativo', urgent: false };
  }

  const numeric = Number(minutes);
  if (!Number.isFinite(numeric)) {
    return { text: 'SLA ativo', urgent: false };
  }

  const mins = Math.round(numeric);
  if (mins <= 0) {
    return { text: 'SLA vencido', urgent: true };
  }

  if (mins < 60) {
    return { text: `SLA: ${mins} min`, urgent: mins <= 15 };
  }

  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return {
    text: rest > 0 ? `SLA: ${hours}h ${rest}m` : `SLA: ${hours}h`,
    urgent: false,
  };
}

/**
 * Normaliza o texto de um item para formar uma itemChave consistente no agrupamento.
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
  return (significant.length > 0 ? significant : tokens).join('_');
}

/**
 * Escapa caracteres HTML para renderização segura em templates.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char]);
}
