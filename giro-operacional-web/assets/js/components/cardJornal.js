import { escapeHtml, getModuloLabel } from '../utils/formatters.js';

export const DEFAULT_JORNAL_TITULO = 'Sugestão atendida pela gestão';

const SAFE_DATA_IMAGE_PATTERN = /^data:image\/(png|jpe?g|webp|gif|avif|bmp);base64,[A-Za-z0-9+/=\s]+$/i;
const SAFE_DATA_SVG_PATTERN = /^data:image\/svg\+xml;charset=utf-8,[A-Za-z0-9%_.!~*'()-]+$/i;
const UNSAFE_SVG_CONTENT_PATTERN = /<script|<foreignobject|javascript:|vbscript:|\bon[a-z]+\s*=/i;
const SAFE_BLOB_URL_PATTERN = /^blob:(https?:\/\/[^\s"'<>]+|null\/[^\s"'<>]+)$/i;

/**
 * Garante dois dígitos com zero à esquerda.
 * @param {number} value
 * @returns {string}
 */
function pad2(value) {
  return String(value).padStart(2, '0');
}

/**
 * Valida e sanitiza URLs/Data URLs de foto antes de inserir no atributo `src`.
 * Bloqueia protocolos inseguros (`javascript:`, `vbscript:`, `data:text/html`) e SVGs com script/event handlers.
 * @param {unknown} rawUrl
 * @returns {string}
 */
export function sanitizeJornalFotoUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return '';
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001F\u007F"'<>]/.test(trimmed)) {
    return '';
  }

  if (SAFE_DATA_IMAGE_PATTERN.test(trimmed)) {
    return trimmed.replace(/\s+/g, '');
  }

  if (SAFE_DATA_SVG_PATTERN.test(trimmed)) {
    try {
      const decoded = decodeURIComponent(trimmed.slice(trimmed.indexOf(',') + 1));
      if (!UNSAFE_SVG_CONTENT_PATTERN.test(decoded) && decoded.trim().startsWith('<svg')) {
        return trimmed;
      }
    } catch {
      return '';
    }
    return '';
  }

  if (SAFE_BLOB_URL_PATTERN.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return '';
  }

  return '';
}

/**
 * Formata uma data ISO/timestamp em padrão legível pt-BR (`dd/mm/yyyy HH:mm`).
 * Retorna string vazia de forma segura para valores nulos ou inválidos.
 * @param {string|number|Date|null|undefined} isoString
 * @returns {string}
 */
export function formatJornalDate(isoString) {
  if (
    isoString === null ||
    isoString === undefined ||
    isoString === '' ||
    typeof isoString === 'boolean'
  ) {
    return '';
  }

  const date = isoString instanceof Date ? isoString : new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const dia = pad2(date.getDate());
  const mes = pad2(date.getMonth() + 1);
  const ano = date.getFullYear();
  const hora = pad2(date.getHours());
  const minuto = pad2(date.getMinutes());

  return `${dia}/${mes}/${ano} ${hora}:${minuto}`;
}

/**
 * Extrai lista normalizada de nomes de setores a partir de `origem.setores` ou `origem.contagemPorSetor`.
 * @param {object} origem
 * @returns {string[]}
 */
function extractOrigemSetores(origem) {
  const raw = Array.isArray(origem?.setores)
    ? origem.setores
    : Array.isArray(origem?.contagemPorSetor)
      ? origem.contagemPorSetor
      : [];

  const seen = new Set();
  const result = [];

  for (const entry of raw) {
    const nome =
      typeof entry === 'string'
        ? entry.trim()
        : typeof entry?.setor === 'string'
          ? entry.setor.trim()
          : '';
    if (nome && !seen.has(nome)) {
      seen.add(nome);
      result.push(nome);
    }
  }

  return result;
}

/**
 * Renderiza o bloco de rastreabilidade de origem (posicionado entre Título e Descrição).
 * @param {object|null|undefined} origem
 * @param {{ detailed?: boolean }} [options]
 * @returns {string}
 */
export function buildOrigemJornalHtml(origem, { detailed = false } = {}) {
  const hasOrigem =
    Boolean(origem) &&
    typeof origem === 'object' &&
    (origem.chamadoId !== null && origem.chamadoId !== undefined && String(origem.chamadoId).trim() !== '' ||
      Boolean(String(origem.titulo || '').trim()) ||
      Boolean(String(origem.modulo || '').trim()));

  if (!hasOrigem) {
    return `
      <div class="jornal-origem-box jornal-origem-box--comunicado">
        <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-giro-petrol">
          <span class="w-1.5 h-1.5 rounded-full bg-giro-petrol/60 inline-block" aria-hidden="true"></span>
          Comunicado da Gestão
        </span>
      </div>
    `;
  }

  const hasChamadoId =
    origem.chamadoId !== null &&
    origem.chamadoId !== undefined &&
    String(origem.chamadoId).trim() !== '';
  const chamadoIdPart = hasChamadoId ? `#${escapeHtml(origem.chamadoId)} • ` : '';
  const moduloLabel = getModuloLabel(origem.modulo);
  const tituloOrigem = String(origem.titulo || '').trim() || 'Tarefa vinculada';
  const setores = extractOrigemSetores(origem);
  const isUrgenciaSupervisor = origem.urgenciaSupervisor === true;
  const motivoUrgencia = String(origem.motivoUrgencia || '').trim();

  const setoresHtml =
    setores.length > 0
      ? setores
          .map((setor) => `<span class="badge-setor"><span>${escapeHtml(setor)}</span></span>`)
          .join('')
      : '';

  const urgenciaHtml = isUrgenciaSupervisor
    ? '<span class="badge-urgencia-supervisor">Urgência • Supervisor</span>'
    : '';

  const chipsRow =
    setoresHtml || urgenciaHtml
      ? `<div class="flex flex-wrap items-center gap-1.5">${setoresHtml}${urgenciaHtml}</div>`
      : '';

  const motivoHtml =
    detailed && isUrgenciaSupervisor && motivoUrgencia
      ? `<p class="m-0 text-xs text-red-900 bg-red-50/80 border border-red-200/80 rounded-lg px-2.5 py-1.5 leading-relaxed break-words"><strong>Motivo da urgência:</strong> ${escapeHtml(motivoUrgencia)}</p>`
      : '';

  return `
    <div class="jornal-origem-box min-w-0">
      <p class="m-0 text-xs text-giro-petrol leading-snug break-words [overflow-wrap:anywhere]">
        <span class="font-semibold">Derivado de:</span>
        <span class="font-mono font-semibold">${chamadoIdPart}</span><span>${escapeHtml(moduloLabel)}</span>
        <span aria-hidden="true">—</span>
        <span class="font-medium">${escapeHtml(tituloOrigem)}</span>
      </p>
      ${chipsRow}
      ${motivoHtml}
    </div>
  `;
}

/**
 * Gera o HTML do card do Jornal da Loja seguindo rigorosamente a ordem vertical:
 * 1. Título (+ badge "Novo" quando não lido)
 * 2. Rastreabilidade de Origem (entre Título e Descrição)
 * 3. Descrição (opcional, truncada em 3 linhas)
 * 4. Foto (opcional, padronizada na base)
 * 5. Rodapé discreto (autor, perfil, data, selo "Editado", "Ler completo", "Editar" se canEdit)
 *
 * @param {object} jornal
 * @param {{ canEdit?: boolean }} [options]
 * @returns {string}
 */
export function buildCardJornalHtml(jornal = {}, { canEdit = false } = {}) {
  const item = jornal && typeof jornal === 'object' ? jornal : {};
  const idEscaped = escapeHtml(item.id ?? '');
  const titulo = String(item.titulo || '').trim() || DEFAULT_JORNAL_TITULO;
  const descricao = String(item.descricao || '').trim();
  const safeFotoUrl = sanitizeJornalFotoUrl(item.fotoDataUrl);
  const isLido = Boolean(item.lido);
  const isNaoLido = !isLido;

  const autorNome = String(item.autorNome || '').trim() || 'Gestão';
  const autorPerfil = String(item.autorPerfil || '').trim();
  const dataCriacao = formatJornalDate(item.criadoEm);
  const isEditado = Boolean(item.atualizadoEm);

  const cardClasses = isNaoLido
    ? 'card-jornal card-jornal--nao-lido'
    : 'card-jornal';

  const autorMetaParts = [escapeHtml(autorNome)];
  if (autorPerfil) {
    autorMetaParts.push(`<span class="font-mono uppercase">${escapeHtml(autorPerfil)}</span>`);
  }
  if (dataCriacao) {
    autorMetaParts.push(`<time datetime="${escapeHtml(item.criadoEm)}">${escapeHtml(dataCriacao)}</time>`);
  }

  return `
    <article
      class="${cardClasses} min-w-0 max-w-full overflow-hidden flex flex-col justify-between gap-3"
      data-jornal-id="${idEscaped}"
      data-lido="${isLido ? 'true' : 'false'}"
    >
      <div class="min-w-0 space-y-3">
        <!-- 1. Título (topo) + Badge Novo -->
        <div class="flex items-start justify-between gap-2 min-w-0">
          <h3 class="m-0 font-display font-bold text-base text-giro-petrol leading-snug break-words jornal-titulo-clamp flex-1 min-w-0">
            ${escapeHtml(titulo)}
          </h3>
          ${
            isNaoLido
              ? `<span class="badge-novo-jornal shrink-0"><span class="badge-novo-jornal__dot" aria-hidden="true"></span>Novo</span>`
              : ''
          }
        </div>

        <!-- 2. Rastreabilidade de Origem (exatamente entre Título e Descrição) -->
        ${buildOrigemJornalHtml(item.origem, { detailed: false })}

        <!-- 3. Descrição (opcional, truncada) -->
        ${
          descricao
            ? `<p class="m-0 text-sm text-slate-700 leading-relaxed break-words jornal-descricao-preview jornal-descricao-clamp">${escapeHtml(descricao)}</p>`
            : ''
        }

        <!-- 4. Foto (na base, opcional) -->
        ${
          safeFotoUrl
            ? `
              <div class="jornal-foto-frame aspect-[16/9] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                <img
                  class="w-full h-full object-cover"
                  loading="lazy"
                  src="${escapeHtml(safeFotoUrl)}"
                  alt="Foto da melhoria: ${escapeHtml(titulo)}"
                />
              </div>
            `
            : ''
        }
      </div>

      <!-- 5. Rodapé discreto -->
      <footer class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pt-2.5 border-t border-slate-100 text-xs text-slate-500 min-w-0">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <span class="min-w-0 break-words">${autorMetaParts.join(' • ')}</span>
          ${
            isEditado
              ? '<span class="shrink-0 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold text-[11px]">Editado</span>'
              : ''
          }
        </div>

        <div class="flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            class="js-btn-ler-jornal text-xs font-semibold text-giro-petrol hover:underline bg-transparent border-0 py-1 px-0.5 whitespace-nowrap cursor-pointer"
            data-jornal-id="${idEscaped}"
          >
            Ler completo
          </button>
          ${
            canEdit
              ? `
                <button
                  type="button"
                  class="btn-giro btn-giro--outline btn-giro--sm whitespace-nowrap js-btn-editar-jornal"
                  data-jornal-id="${idEscaped}"
                >
                  Editar
                </button>
              `
              : ''
          }
        </div>
      </footer>
    </article>
  `;
}

/**
 * Renderiza o feed de publicações do Jornal dentro de um container DOM.
 * @param {HTMLElement|null} container
 * @param {Array<object>} jornais
 * @param {{ canEdit?: boolean, emptyMessage?: string }} [options]
 */
export function renderListaJornais(container, jornais, { canEdit = false, emptyMessage } = {}) {
  if (!container) return;

  if (!Array.isArray(jornais) || jornais.length === 0) {
    const emptyText = emptyMessage || 'Nenhuma publicação no Jornal da Loja no momento.';
    container.innerHTML = `
      <div class="col-span-full card-agrupado text-center py-8 text-sm text-slate-500">
        ${escapeHtml(emptyText)}
      </div>
    `;
    return;
  }

  container.innerHTML = jornais
    .map((jornal) => buildCardJornalHtml(jornal, { canEdit }))
    .join('');
}
