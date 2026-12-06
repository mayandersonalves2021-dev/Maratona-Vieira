import {
  MODULOS,
  STATUS_CHAMADO,
  escapeHtml,
  formatCurrencyBRL,
  formatSlaRemaining,
  getModuloLabel,
  getNivelEscalonamentoLabel,
  getStatusMeta,
  isChamadoEscalonado,
  resolveNivelNumero,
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
 * @param {Array<{ setor: string, quantidade: number }>} setores
 * @returns {string}
 */
function buildSetoresBadgesHtml(setores = []) {
  if (!Array.isArray(setores) || setores.length === 0) {
    return '<span class="badge-setor"><span>Setor não informado</span></span>';
  }

  return setores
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

const MODULOS_COM_PERDA_PDV = new Set([
  MODULOS.LOGISTICA_INSUMOS,
  MODULOS.SUPORTE_OPERACIONAL,
]);

/**
 * Calcula larguras proporcionais (0-100%) e monta o bloco comparativo Perda vs Ganho.
 * Para módulos qualitativos (Melhorias e Feedbacks), exibe um resumo sem inflar perda PDV.
 * @param {object} chamado
 * @returns {string}
 */
function buildComparativoFinanceiroHtml(chamado) {
  const modulo = chamado?.modulo || MODULOS.LOGISTICA_INSUMOS;
  if (!MODULOS_COM_PERDA_PDV.has(modulo)) {
    const isMelhoria = modulo === MODULOS.MELHORIAS_CONTINUAS;
    const tituloBloco = isMelhoria ? 'Impacto Qualitativo • Melhoria' : 'Demanda & Clima de Loja';
    const descricaoBloco = isMelhoria
      ? 'Sugestão da equipe com foco em produtividade e experiência — não entra na conta de perda de ruptura no PDV.'
      : 'Feedback ouvido no salão ou pulso de sobrecarga — usado para abastecimento e escala, sem perda direta de ruptura.';

    return `
      <div class="rounded-xl bg-slate-50 border border-slate-200/90 p-3 space-y-1">
        <span class="block text-[11px] font-semibold uppercase tracking-wider text-giro-petrol">
          ${escapeHtml(tituloBloco)}
        </span>
        <p class="m-0 text-xs text-slate-600 leading-relaxed">
          ${escapeHtml(descricaoBloco)}
        </p>
      </div>
    `;
  }

  const custoReposicao = toNonNegativeNumber(chamado?.custoReposicaoRef);
  const perdaEstimada = toNonNegativeNumber(chamado?.perdaEstimadaReais);
  const roiMultiplicador = toNonNegativeNumber(chamado?.roiMultiplicador ?? chamado?.roi ?? 0);

  const maiorValor = Math.max(custoReposicao, perdaEstimada);
  const custoPct = maiorValor > 0 ? Math.min(100, (custoReposicao / maiorValor) * 100) : 0;
  const perdaPct = maiorValor > 0 ? Math.min(100, (perdaEstimada / maiorValor) * 100) : 0;

  return `
    <div class="rounded-xl bg-slate-50 border border-slate-200/90 p-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Perda vs Ganho
        </span>
        <span
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-giro-orange-soft border border-giro-orange/25 text-xs font-mono font-bold text-giro-orange-text"
          title="Multiplicador de retorno sobre o custo do insumo"
        >
          ROI ${roiMultiplicador.toFixed(1)}x
        </span>
      </div>

      <div class="space-y-2">
        <div>
          <div class="flex items-center justify-between gap-2 text-xs mb-1">
            <span class="font-medium text-slate-600">Custo do Insumo</span>
            <span class="font-mono font-semibold text-giro-petrol">${escapeHtml(formatCurrencyBRL(custoReposicao))}</span>
          </div>
          <div class="w-full h-2 rounded-full bg-slate-200 overflow-hidden" role="progressbar" aria-label="Custo do Insumo" aria-valuenow="${Math.round(custoPct)}" aria-valuemin="0" aria-valuemax="100">
            <div
              class="h-full rounded-full bg-giro-petrol transition-all"
              style="width: ${custoPct.toFixed(1)}%"
            ></div>
          </div>
        </div>

        <div>
          <div class="flex items-center justify-between gap-2 text-xs mb-1">
            <span class="font-medium text-slate-600">Perda Estimada</span>
            <span class="font-mono font-bold text-giro-orange-text">${escapeHtml(formatCurrencyBRL(perdaEstimada))}</span>
          </div>
          <div class="w-full h-2 rounded-full bg-slate-200 overflow-hidden" role="progressbar" aria-label="Perda Estimada" aria-valuenow="${Math.round(perdaPct)}" aria-valuemin="0" aria-valuemax="100">
            <div
              class="h-full rounded-full bg-giro-orange transition-all"
              style="width: ${perdaPct.toFixed(1)}%"
            ></div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Monta os botões de ação gerencial conforme o status atual do chamado.
 * @param {object} chamado
 * @returns {string}
 */
function buildAcoesGerenciaisHtml(chamado) {
  const chamadoId = escapeHtml(chamado?.id ?? '');
  const status = chamado?.status;
  const modulo = chamado?.modulo || MODULOS.LOGISTICA_INSUMOS;
  const isOperacionalPdv = MODULOS_COM_PERDA_PDV.has(modulo);
  const labelConcluir = isOperacionalPdv ? 'Liberar Compra Agora' : 'Aprovar e Concluir';
  const labelResolvido = isOperacionalPdv
    ? 'Resolvido • Receita protegida'
    : 'Resolvido • Atendido pela gestão';

  if (status === STATUS_CHAMADO.RESOLVIDO) {
    return `
      <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
        <span class="status-pill status-pill--resolvido">${labelResolvido}</span>
      </div>
    `;
  }

  if (status === STATUS_CHAMADO.EM_ACAO) {
    return `
      <div class="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
        <button
          type="button"
          class="btn-giro btn-giro--sm btn-giro--primary js-btn-gerencia-status"
          data-chamado-id="${chamadoId}"
          data-novo-status="${STATUS_CHAMADO.RESOLVIDO}"
        >
          ${labelConcluir}
        </button>
      </div>
    `;
  }

  if (status === STATUS_CHAMADO.REPORTADO) {
    return `
      <div class="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
        <button
          type="button"
          class="btn-giro btn-giro--sm btn-giro--petrol js-btn-gerencia-status"
          data-chamado-id="${chamadoId}"
          data-novo-status="${STATUS_CHAMADO.EM_ACAO}"
        >
          Assumir (Em ação)
        </button>
        <button
          type="button"
          class="btn-giro btn-giro--sm btn-giro--primary js-btn-gerencia-status"
          data-chamado-id="${chamadoId}"
          data-novo-status="${STATUS_CHAMADO.RESOLVIDO}"
        >
          ${labelConcluir}
        </button>
      </div>
    `;
  }

  return '';
}

/**
 * Monta o destaque compacto de urgência sinalizada pelo Supervisor quando há motivo ou autor.
 * @param {object} chamado
 * @param {boolean} isUrgenciaAtiva
 * @returns {string}
 */
function buildUrgenciaSupervisorHtml(chamado, isUrgenciaAtiva) {
  if (!isUrgenciaAtiva) {
    return '';
  }

  const urgenciaInfo =
    chamado?.urgenciaInfo && typeof chamado.urgenciaInfo === 'object'
      ? chamado.urgenciaInfo
      : null;
  const supervisorNome = String(urgenciaInfo?.supervisorNome || '').trim();
  const motivo = String(urgenciaInfo?.motivo || '').trim();

  if (!supervisorNome && !motivo) {
    return '';
  }

  const autorLabel = supervisorNome || 'Supervisor';
  const texto = motivo
    ? `Urgência sinalizada por ${autorLabel}: ${motivo}`
    : `Urgência sinalizada por ${autorLabel}`;

  return `
    <p class="m-0 text-xs font-medium text-red-900 bg-red-50/90 border border-red-200 rounded-lg px-3 py-2 leading-relaxed break-words">
      ${escapeHtml(texto)}
    </p>
  `;
}

/**
 * Gera o HTML de um card executivo de impacto financeiro (Perda vs Ganho).
 * @param {object} chamado
 * @returns {string}
 */
export function buildCardImpactoFinanceiroHtml(chamado = {}) {
  const item = chamado && typeof chamado === 'object' ? chamado : {};
  const setores = resolveSetores(item);
  const somaSetores = setores.reduce((acc, entry) => acc + toNonNegativeNumber(entry?.quantidade), 0);
  const hasExplicitTotal =
    item.totalOcorrencias !== undefined &&
    item.totalOcorrencias !== null &&
    item.totalOcorrencias !== '' &&
    typeof item.totalOcorrencias !== 'boolean' &&
    Number.isFinite(Number(item.totalOcorrencias));
  const totalOcorrencias = hasExplicitTotal ? toNonNegativeNumber(item.totalOcorrencias) : somaSetores;

  const modulo = item.modulo || MODULOS.LOGISTICA_INSUMOS;
  const isMelhoria = modulo === MODULOS.MELHORIAS_CONTINUAS;
  const isUrgenciaAtiva =
    item.urgenciaSupervisor === true && item.status !== STATUS_CHAMADO.RESOLVIDO;
  const isEscalonado = isChamadoEscalonado(item) || isUrgenciaAtiva;
  const nivelNumero = resolveNivelNumero(item.nivelAtual);
  const nivelLabel = getNivelEscalonamentoLabel(item.nivelAtual ?? nivelNumero);
  const statusMeta = getStatusMeta(item.status);
  const slaInfo = formatSlaRemaining(item.slaRestanteMinutos);

  const observacoes = Array.isArray(item.observacoes) ? item.observacoes : [];
  const ultimaObs = observacoes.length > 0 ? observacoes[observacoes.length - 1] : '';
  const cardClasses = isEscalonado ? 'card-agrupado card-agrupado--escalonado' : 'card-agrupado';

  return `
    <article
      class="${cardClasses} flex flex-col justify-between gap-3"
      data-chamado-id="${escapeHtml(item.id ?? '')}"
      data-nivel="${nivelNumero}"
    >
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5 mb-2">
            <span class="status-pill ${escapeHtml(statusMeta.className)}">${escapeHtml(statusMeta.label)}</span>
            ${
              isUrgenciaAtiva
                ? '<span class="badge-urgencia-supervisor">Urgência • Supervisor</span>'
                : ''
            }
            ${
              isEscalonado
                ? `<span class="status-pill status-pill--escalonado">Escalonado • ${escapeHtml(nivelLabel)}</span>`
                : isMelhoria
                  ? ''
                  : `<span class="text-[11px] font-mono text-slate-500 px-2 py-0.5 rounded bg-slate-100">${escapeHtml(nivelLabel)}</span>`
            }
            <span class="text-[11px] font-semibold text-giro-petrol bg-giro-petrol-soft px-2 py-0.5 rounded-full">
              ${escapeHtml(getModuloLabel(modulo))}
            </span>
          </div>

          <h3 class="m-0 font-display font-bold text-base text-giro-petrol leading-snug break-words">
            ${escapeHtml(item.titulo || 'Chamado sem título')}
          </h3>
        </div>

        <div class="flex flex-col items-center shrink-0" title="Total de ocorrências agrupadas">
          <span class="contador-circular">${totalOcorrencias}</span>
          <span class="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            ${isMelhoria ? 'Apoios' : 'Reportes'}
          </span>
        </div>
      </div>

      ${buildComparativoFinanceiroHtml(item)}

      ${buildUrgenciaSupervisorHtml(item, isUrgenciaAtiva)}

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

      ${buildAcoesGerenciaisHtml(item)}
    </article>
  `;
}

/**
 * Renderiza uma lista de cards de impacto financeiro dentro de um container DOM.
 * @param {HTMLElement|null} container
 * @param {Array<object>} chamados
 * @param {{ emptyMessage?: string }} [options]
 */
export function renderListaImpactoFinanceiro(container, chamados, options = {}) {
  if (!container) return;

  if (!Array.isArray(chamados) || chamados.length === 0) {
    const emptyText = options.emptyMessage || 'Nenhum chamado de impacto financeiro registrado no momento.';
    container.innerHTML = `
      <div class="col-span-full card-agrupado text-center py-8 text-sm text-slate-500">
        ${escapeHtml(emptyText)}
      </div>
    `;
    return;
  }

  container.innerHTML = chamados
    .map((chamado) => buildCardImpactoFinanceiroHtml(chamado))
    .join('');
}
