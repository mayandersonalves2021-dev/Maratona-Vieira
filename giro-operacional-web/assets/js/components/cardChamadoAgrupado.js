import {
  MODULOS,
  STATUS_CHAMADO,
  escapeHtml,
  formatSlaRemaining,
  getModuloLabel,
  getNivelEscalonamentoLabel,
  getStatusMeta,
  isChamadoEscalonado,
} from '../utils/formatters.js';

/**
 * Converte um valor numérico desconhecido em número finito não negativo.
 * @param {unknown} value
 * @returns {number}
 */
function toNonNegativeNumber(value) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') {
    return 0;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

/**
 * Resolve o array de setores aceitando `contagemPorSetor` ou `setores`.
 * @param {object} chamado
 * @returns {Array<{ setor: string, quantidade: number }>}
 */
function resolveSetores(chamado) {
  const rawSetores = chamado?.contagemPorSetor ?? chamado?.setores ?? [];
  return Array.isArray(rawSetores) ? rawSetores : [];
}

/**
 * Monta os badges de contagem por setor (ex.: Padaria (1), Frios (0)).
 * @param {Array<{ setor: string, quantidade: number }>} contagemPorSetor
 * @returns {string}
 */
function buildSetoresBadgesHtml(contagemPorSetor = []) {
  if (!Array.isArray(contagemPorSetor) || contagemPorSetor.length === 0) {
    return '<span class="badge-setor"><span>Setor não informado</span></span>';
  }

  return contagemPorSetor
    .map((entry) => {
      const qtd = toNonNegativeNumber(entry?.quantidade);
      return `
        <span class="badge-setor">
          <span>${escapeHtml(entry?.setor || 'Setor')}</span>
          <span class="badge-setor__qtd">(${qtd})</span>
        </span>
      `;
    })
    .join('');
}

/**
 * Gera o HTML de um card consolidado de chamado agrupado.
 * @param {object} chamado
 * @param {{ showModuleLabel?: boolean, renderFooter?: (chamado: object) => string }} [options]
 * @returns {string}
 */
export function buildCardChamadoAgrupadoHtml(chamado = {}, options = {}) {
  const item = chamado && typeof chamado === 'object' ? chamado : {};
  const setores = resolveSetores(item);
  const somaSetores = setores.reduce((acc, s) => acc + toNonNegativeNumber(s?.quantidade), 0);
  const hasExplicitTotal =
    item.totalOcorrencias !== undefined &&
    item.totalOcorrencias !== null &&
    item.totalOcorrencias !== '' &&
    typeof item.totalOcorrencias !== 'boolean' &&
    Number.isFinite(Number(item.totalOcorrencias));
  const totalOcorrencias = hasExplicitTotal ? toNonNegativeNumber(item.totalOcorrencias) : somaSetores;

  const isMelhoria = item.modulo === MODULOS.MELHORIAS_CONTINUAS;
  const isEscalonado = isChamadoEscalonado(item);

  const statusMeta = getStatusMeta(item.status);
  const slaInfo = formatSlaRemaining(item.slaRestanteMinutos);
  const observacoes = Array.isArray(item.observacoes) ? item.observacoes : [];
  const ultimaObs = observacoes.length > 0 ? observacoes[observacoes.length - 1] : '';

  const cardClasses = isEscalonado ? 'card-agrupado card-agrupado--escalonado' : 'card-agrupado';
  const footerHtml = typeof options.renderFooter === 'function' ? options.renderFooter(item) : '';

  return `
    <article class="${cardClasses} flex flex-col justify-between gap-3" data-chamado-id="${escapeHtml(item.id ?? '')}">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5 mb-2">
            <span class="status-pill ${escapeHtml(statusMeta.className)}">${escapeHtml(statusMeta.label)}</span>
            ${
              isEscalonado
                ? `<span class="status-pill status-pill--escalonado">Escalonado • ${escapeHtml(getNivelEscalonamentoLabel(item.nivelAtual))}</span>`
                : isMelhoria
                  ? ''
                  : `<span class="text-[11px] font-mono text-slate-500 px-2 py-0.5 rounded bg-slate-100">${escapeHtml(getNivelEscalonamentoLabel(item.nivelAtual))}</span>`
            }
            ${
              options.showModuleLabel
                ? `<span class="text-[11px] font-semibold text-giro-petrol bg-giro-petrol-soft px-2 py-0.5 rounded-full">${escapeHtml(getModuloLabel(item.modulo))}</span>`
                : ''
            }
          </div>

          <h4 class="m-0 font-display font-bold text-base text-giro-petrol leading-snug break-words">
            ${escapeHtml(item.titulo || 'Chamado sem título')}
          </h4>
        </div>

        <div class="flex flex-col items-center shrink-0" title="Total de ocorrências / apoios agrupados">
          <span class="contador-circular">${totalOcorrencias}</span>
          <span class="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            ${isMelhoria ? 'Apoios' : 'Reportes'}
          </span>
        </div>
      </div>

      ${
        ultimaObs
          ? `<p class="m-0 text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 leading-relaxed break-words">${escapeHtml(ultimaObs)}</p>`
          : ''
      }

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
        <div class="flex flex-wrap items-center gap-1.5">
          ${buildSetoresBadgesHtml(setores)}
        </div>

        ${
          !isMelhoria && item.status !== STATUS_CHAMADO.RESOLVIDO
            ? `<span class="sla-chip ${slaInfo.urgent ? 'sla-chip--urgente' : ''}">${escapeHtml(slaInfo.text)}</span>`
            : ''
        }
      </div>

      ${footerHtml ? `<div class="pt-2 border-t border-slate-100">${footerHtml}</div>` : ''}
    </article>
  `;
}

/**
 * Renderiza uma lista de chamados agrupados dentro de um container DOM.
 * @param {HTMLElement|null} container
 * @param {Array<object>} chamados
 * @param {{ emptyMessage?: string, showModuleLabel?: boolean, renderFooter?: (chamado: object) => string }} [options]
 */
export function renderListaChamadosAgrupados(container, chamados, options = {}) {
  if (!container) return;

  if (!Array.isArray(chamados) || chamados.length === 0) {
    const emptyText = options.emptyMessage || 'Nenhum registro aberto neste módulo no momento.';
    container.innerHTML = `
      <div class="col-span-full card-agrupado text-center py-8 text-sm text-slate-500">
        ${escapeHtml(emptyText)}
      </div>
    `;
    return;
  }

  container.innerHTML = chamados
    .map((chamado) => buildCardChamadoAgrupadoHtml(chamado, options))
    .join('');
}
