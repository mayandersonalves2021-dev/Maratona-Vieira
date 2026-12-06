import {
  escapeHtml,
  formatSlaRemaining,
  getModuloLabel,
  getNivelEscalonamentoLabel,
  getStatusMeta,
} from '../utils/formatters.js';

/**
 * Monta os badges de contagem por setor (ex.: Padaria (1), Frios (1)).
 * @param {Array<{ setor: string, quantidade: number }>} contagemPorSetor
 * @returns {string}
 */
function buildSetoresBadgesHtml(contagemPorSetor = []) {
  if (!Array.isArray(contagemPorSetor) || contagemPorSetor.length === 0) {
    return '<span class="badge-setor"><span>Setor não informado</span></span>';
  }

  return contagemPorSetor
    .map(
      (entry) => `
        <span class="badge-setor">
          <span>${escapeHtml(entry.setor)}</span>
          <span class="badge-setor__qtd">(${Number(entry.quantidade) || 1})</span>
        </span>
      `,
    )
    .join('');
}

const NIVEL_ENUM_MAP = {
  N1_SUPERVISOR: 1,
  N2_GERENCIA: 2,
  N3_DIRETORIA: 3,
};

function resolveNivelNumero(nivelAtual) {
  if (typeof nivelAtual === 'string' && NIVEL_ENUM_MAP[nivelAtual]) {
    return NIVEL_ENUM_MAP[nivelAtual];
  }
  return Number(nivelAtual) || 1;
}

/**
 * Gera o HTML de um card consolidado de chamado agrupado.
 * @param {object} chamado
 * @param {{ showModuleLabel?: boolean, renderFooter?: (chamado: object) => string }} [options]
 * @returns {string}
 */
export function buildCardChamadoAgrupadoHtml(chamado, options = {}) {
  const setores = Array.isArray(chamado.contagemPorSetor) ? chamado.contagemPorSetor : [];
  const totalOcorrencias = Number(chamado.totalOcorrencias) || setores.reduce((acc, s) => acc + (Number(s.quantidade) || 0), 0) || 1;
  const nivelAtual = resolveNivelNumero(chamado.nivelAtual);
  const isMelhoria = chamado.modulo === 'MELHORIAS_CONTINUAS';
  const isEscalonado = !isMelhoria && Boolean(chamado.escalonado || nivelAtual >= 2 || setores.length >= 2);

  const statusMeta = getStatusMeta(chamado.status);
  const slaInfo = formatSlaRemaining(chamado.slaRestanteMinutos);
  const observacoes = Array.isArray(chamado.observacoes) ? chamado.observacoes : [];
  const ultimaObs = observacoes.length > 0 ? observacoes[observacoes.length - 1] : '';

  const cardClasses = isEscalonado ? 'card-agrupado card-agrupado--escalonado' : 'card-agrupado';
  const footerHtml = typeof options.renderFooter === 'function' ? options.renderFooter(chamado) : '';

  return `
    <article class="${cardClasses} flex flex-col justify-between gap-3" data-chamado-id="${escapeHtml(chamado.id)}">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5 mb-2">
            <span class="status-pill ${statusMeta.className}">${escapeHtml(statusMeta.label)}</span>
            ${
              isEscalonado
                ? `<span class="status-pill status-pill--escalonado">Escalonado • ${escapeHtml(getNivelEscalonamentoLabel(nivelAtual))}</span>`
                : `<span class="text-[11px] font-mono text-slate-500 px-2 py-0.5 rounded bg-slate-100">${escapeHtml(getNivelEscalonamentoLabel(nivelAtual))}</span>`
            }
            ${
              options.showModuleLabel
                ? `<span class="text-[11px] font-semibold text-giro-petrol bg-giro-petrol-soft px-2 py-0.5 rounded-full">${escapeHtml(getModuloLabel(chamado.modulo))}</span>`
                : ''
            }
          </div>

          <h3 class="m-0 font-display font-bold text-base text-giro-petrol leading-snug break-words">
            ${escapeHtml(chamado.titulo)}
          </h3>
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
          !isMelhoria && chamado.status !== 'RESOLVIDO'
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
