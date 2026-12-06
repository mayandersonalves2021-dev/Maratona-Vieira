import { renderListaImpactoFinanceiro } from '../components/cardImpactoFinanceiro.js';
import { initToast, showToast } from '../components/toastFeedback.js';
import { getActiveSession, updateRemoteSessionContext } from '../config/env.js';
import { getApiMode } from '../services/apiClient.js';
import { atualizarStatusChamado } from '../services/chamadosService.js';
import { buscarDashboardExecutivo } from '../services/dashboardService.js';
import { buscarContextoUsuario } from '../services/ocorrenciasService.js';
import {
  MODULOS,
  STATUS_CHAMADO,
  escapeHtml,
  formatCurrencyBRL,
} from '../utils/formatters.js';
import { loadPartials } from '../utils/loader.js';

const EXECUTIVE_PERFIS = new Set(['GERENTE', 'DIRETOR']);

const VALID_MODULO_FILTERS = new Set([
  MODULOS.LOGISTICA_INSUMOS,
  MODULOS.SUPORTE_OPERACIONAL,
]);

const VALID_STATUS_FILTERS = new Set([
  STATUS_CHAMADO.REPORTADO,
  STATUS_CHAMADO.EM_ACAO,
  STATUS_CHAMADO.RESOLVIDO,
]);

const STATUS_SUCCESS_FEEDBACK = new Map([
  [
    STATUS_CHAMADO.EM_ACAO,
    {
      title: 'Chamado em ação',
      message: 'Status atualizado para Em ação e equipe acionada.',
    },
  ],
  [
    STATUS_CHAMADO.RESOLVIDO,
    {
      title: 'Chamado resolvido',
      message: 'Ocorrência concluída e receita protegida atualizada no painel.',
    },
  ],
]);

let currentSessionState = getActiveSession();
let dashboardRequestSeq = 0;
let activeDashboardAbortController = null;
let cachedDashboardChamados = [];
let hasLoadedDashboardOnce = false;

function updateApiModeBadges() {
  const mode = getApiMode();
  const label = mode === 'mock' ? 'Demo Offline' : 'API Conectada';
  document.querySelectorAll('.js-api-mode-badge').forEach((el) => {
    el.textContent = label;
  });
}

/**
 * Oculta o seletor de setor no cabeçalho compartilhado, pois a visão gerencial consolida toda a loja.
 */
export function hideHeaderSectorSelector() {
  const wrapper = document.getElementById('header-setor-wrapper');
  if (!wrapper) return;

  wrapper.classList.add('hidden');
  wrapper.hidden = true;
  wrapper.setAttribute('aria-hidden', 'true');
}

function applySessionToHeader(session) {
  currentSessionState = { ...currentSessionState, ...session };
  const userEl = document.getElementById('header-usuario-nome');
  const perfilEl = document.getElementById('header-perfil-badge');

  if (userEl) userEl.textContent = currentSessionState.usuarioNome || 'Usuário';
  if (perfilEl) perfilEl.textContent = currentSessionState.perfil || '---';
}

function hasExecutiveAccess(session) {
  return EXECUTIVE_PERFIS.has(String(session?.perfil || '').trim().toUpperCase());
}

/**
 * Sincroniza o contexto do usuário autenticado (`/api/me`) com a sessão local e o cabeçalho.
 * @returns {Promise<object>}
 */
export async function syncUserContext() {
  const localSession = getActiveSession();
  applySessionToHeader(localSession);

  try {
    const remoteContext = await buscarContextoUsuario();
    if (remoteContext && getApiMode() === 'live') {
      const syncedSession = updateRemoteSessionContext(remoteContext);
      applySessionToHeader(syncedSession);
    }
  } catch {
    // Mantém dados da sessão local caso a consulta de contexto falhe
  } finally {
    updateApiModeBadges();
  }

  return currentSessionState;
}

/**
 * Exibe aviso claro de acesso restrito para perfis sem permissão executiva (ex.: COLABORADOR, SUPERVISOR)
 * sem acionar o endpoint executivo.
 * @param {object} [session]
 */
export function renderRestrictedAccess(session = currentSessionState) {
  const dashboardContent = document.getElementById('gerencia-dashboard-content');
  const restrictedSection = document.getElementById('gerencia-acesso-restrito');
  const target =
    restrictedSection ||
    document.getElementById('gerencia-lista-chamados') ||
    document.getElementById('gerencia-main');

  if (dashboardContent && restrictedSection) {
    dashboardContent.classList.add('hidden');
    dashboardContent.hidden = true;
    restrictedSection.classList.remove('hidden');
    restrictedSection.hidden = false;
  }

  if (!target) return;

  const usuarioLabel = session?.usuarioNome ? `${session.usuarioNome} • ` : '';
  const perfilLabel = session?.perfil || 'COLABORADOR';

  target.innerHTML = `
    <div class="card-agrupado border border-amber-200 bg-amber-50/80 py-8 px-6 text-center space-y-4" role="alert">
      <div class="space-y-1.5">
        <span class="inline-block font-mono text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-amber-100 text-amber-900">
          Acesso Restrito • ${escapeHtml(usuarioLabel)}${escapeHtml(perfilLabel)}
        </span>
        <h2 class="m-0 font-display font-bold text-xl text-giro-petrol">
          Painel exclusivo para gerência e diretoria
        </h2>
        <p class="m-0 max-w-xl mx-auto text-sm text-slate-700 leading-relaxed">
          O perfil <strong>${escapeHtml(perfilLabel)}</strong> não possui permissão para o Painel Executivo (exclusivo para <strong>GERENTE</strong> e <strong>DIRETOR</strong>). Utilize a Central do Colaborador ou troque de perfil.
        </p>
      </div>
      <div class="flex flex-wrap items-center justify-center gap-3 pt-1">
        <a href="colaborador.html" class="btn-giro btn-giro--primary no-underline">
          Ir para Central do Colaborador
        </a>
        <a href="index.html" class="btn-giro btn-giro--outline no-underline">
          Trocar Perfil
        </a>
      </div>
    </div>
  `;
}

/**
 * Atualiza os 4 indicadores financeiros e operacionais no topo do painel executivo.
 * @param {object} data
 */
export function renderKpis(data) {
  const perdaEl = document.getElementById('kpi-perda-diaria');
  const custoEl = document.getElementById('kpi-custo-resolucao');
  const receitaEl = document.getElementById('kpi-receita-protegida');
  const escaladosEl = document.getElementById('kpi-chamados-escalados');

  if (perdaEl) perdaEl.textContent = formatCurrencyBRL(data?.perdaDiariaTotalReais);
  if (custoEl) custoEl.textContent = formatCurrencyBRL(data?.custoResolucaoTotalReais);
  if (receitaEl) receitaEl.textContent = formatCurrencyBRL(data?.receitaProtegidaMesReais);
  if (escaladosEl) escaladosEl.textContent = String(Number(data?.chamadosEscaladosCount) || 0);
}

function readActiveFilters() {
  const statusValue = document.getElementById('filtro-status-gerencia')?.value || '';
  const moduloValue = document.getElementById('filtro-modulo-gerencia')?.value || '';

  return {
    status: VALID_STATUS_FILTERS.has(statusValue) ? statusValue : '',
    modulo: VALID_MODULO_FILTERS.has(moduloValue) ? moduloValue : '',
  };
}

/**
 * Filtra os chamados do painel gerencial por status e módulo operacional.
 * @param {Array<object>} chamados
 * @param {{ status?: string, modulo?: string }} [filters]
 * @returns {Array<object>}
 */
export function filterDashboardChamados(chamados, { status = '', modulo = '' } = {}) {
  const list = Array.isArray(chamados) ? chamados : [];
  return list.filter((item) => {
    if (status && item?.status !== status) return false;
    if (modulo && item?.modulo !== modulo) return false;
    return true;
  });
}

function updateChamadosCountBadge(total) {
  const countEl = document.getElementById('gerencia-chamados-count');
  if (!countEl) return;

  const unit = total === 1 ? 'chamado' : 'chamados';
  countEl.textContent = `${total} ${unit}`;
}

/**
 * Aplica os filtros ativos na interface e renderiza a lista de impacto financeiro.
 * @param {Array<object>} [chamados]
 */
export function applyFiltersAndRender(chamados) {
  const isUsingCached = chamados === undefined;
  if (isUsingCached && !hasLoadedDashboardOnce) {
    return;
  }

  const sourceChamados = isUsingCached ? cachedDashboardChamados : chamados;
  const listEl = document.getElementById('gerencia-lista-chamados');
  const filters = readActiveFilters();
  const filtered = filterDashboardChamados(sourceChamados, filters);

  updateChamadosCountBadge(filtered.length);

  if (!listEl) return;

  const hasFilter = Boolean(filters.status || filters.modulo);
  const emptyMessage = hasFilter
    ? 'Nenhum chamado encontrado para os filtros selecionados.'
    : 'Nenhum chamado operacional registrado no momento.';

  renderListaImpactoFinanceiro(listEl, filtered, { emptyMessage });
}

function setRefreshButtonBusy(isBusy) {
  const refreshBtn = document.getElementById('btn-atualizar-gerencia');
  if (!refreshBtn) return;

  refreshBtn.disabled = isBusy;
  refreshBtn.setAttribute('aria-busy', isBusy ? 'true' : 'false');
}

/**
 * Carrega os dados do dashboard executivo com proteção contra race conditions via AbortController e sequenciador.
 * @returns {Promise<object|null>}
 */
export async function loadDashboardData() {
  if (activeDashboardAbortController) {
    activeDashboardAbortController.abort();
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  activeDashboardAbortController = controller;
  const seq = ++dashboardRequestSeq;

  setRefreshButtonBusy(true);

  try {
    const data = await buscarDashboardExecutivo({ signal: controller?.signal });
    if (seq !== dashboardRequestSeq || controller?.signal?.aborted) {
      return null;
    }

    cachedDashboardChamados = Array.isArray(data?.chamados) ? data.chamados : [];
    hasLoadedDashboardOnce = true;
    renderKpis(data);
    applyFiltersAndRender(cachedDashboardChamados);
    updateApiModeBadges();
    return data;
  } catch (error) {
    if (error?.name === 'AbortError' || controller?.signal?.aborted) {
      return null;
    }
    throw error;
  } finally {
    if (activeDashboardAbortController === controller) {
      activeDashboardAbortController = null;
    }
    if (seq === dashboardRequestSeq) {
      setRefreshButtonBusy(false);
    }
  }
}

function setCardButtonsDisabled(cardEl, disabled, fallbackButton) {
  if (cardEl) {
    if (disabled) {
      cardEl.dataset.updating = 'true';
    } else {
      delete cardEl.dataset.updating;
    }
    cardEl.querySelectorAll('.js-btn-gerencia-status').forEach((btn) => {
      btn.disabled = disabled;
      btn.setAttribute('aria-disabled', disabled ? 'true' : 'false');
    });
    return;
  }

  if (fallbackButton) {
    fallbackButton.disabled = disabled;
    fallbackButton.setAttribute('aria-disabled', disabled ? 'true' : 'false');
  }
}

function getStatusSuccessToastContent(novoStatus) {
  return (
    STATUS_SUCCESS_FEEDBACK.get(novoStatus) || {
      title: 'Status atualizado',
      message: 'Status do chamado atualizado com sucesso.',
    }
  );
}

async function safeReloadDashboardAfterMutation(cardEl, fallbackButton) {
  try {
    await loadDashboardData();
  } catch (reloadError) {
    setCardButtonsDisabled(cardEl, false, fallbackButton);
    showToast({
      title: 'Painel desatualizado',
      message:
        reloadError?.message ||
        'Status atualizado, mas não foi possível recarregar os indicadores agora.',
      type: 'info',
    });
  }
}

export async function handleStatusActionClick(button) {
  const chamadoId = button.dataset?.chamadoId;
  const novoStatus = button.dataset?.novoStatus;
  if (!chamadoId || !novoStatus || button.disabled) {
    return;
  }

  const cardEl =
    button.closest('article.card-agrupado, article[data-chamado-id]') || button.parentElement;
  if (cardEl?.dataset?.updating === 'true') {
    return;
  }

  const observacaoInput = document.getElementById('gerencia-observacao-resolucao');
  const observacaoResolucao = String(observacaoInput?.value || '').trim();
  const submittedObs = observacaoResolucao;

  setCardButtonsDisabled(cardEl, true, button);

  try {
    await atualizarStatusChamado(chamadoId, { novoStatus, observacaoResolucao });
  } catch (error) {
    setCardButtonsDisabled(cardEl, false, button);
    showToast({
      title: 'Não foi possível atualizar status',
      message: error?.message || 'Tente novamente em instantes.',
      type: 'error',
    });
    return;
  }

  if (observacaoInput && String(observacaoInput.value || '').trim() === submittedObs) {
    observacaoInput.value = '';
  }

  const toastFeedback = getStatusSuccessToastContent(novoStatus);
  showToast({
    title: toastFeedback.title,
    message: toastFeedback.message,
    type: 'success',
  });

  await safeReloadDashboardAfterMutation(cardEl, button);
}

function bindFilterControls() {
  const filterIds = ['filtro-status-gerencia', 'filtro-modulo-gerencia'];
  filterIds.forEach((id) => {
    const selectEl = document.getElementById(id);
    if (!selectEl || selectEl.dataset?.bound === 'true') return;
    if (selectEl.dataset) selectEl.dataset.bound = 'true';

    selectEl.addEventListener('change', () => {
      applyFiltersAndRender();
    });
  });
}

function bindRefreshButton() {
  const refreshBtn = document.getElementById('btn-atualizar-gerencia');
  if (!refreshBtn || refreshBtn.dataset?.bound === 'true') return;
  if (refreshBtn.dataset) refreshBtn.dataset.bound = 'true';

  refreshBtn.addEventListener('click', () => {
    loadDashboardData().catch((error) => {
      showToast({
        title: 'Erro ao atualizar painel',
        message: error?.message || 'Não foi possível carregar os dados executivos.',
        type: 'error',
      });
    });
  });
}

function bindStatusActions() {
  const listEl = document.getElementById('gerencia-lista-chamados');
  if (!listEl || listEl.dataset?.bound === 'true') return;
  if (listEl.dataset) listEl.dataset.bound = 'true';

  listEl.addEventListener('click', (event) => {
    const actionBtn = event.target?.closest('.js-btn-gerencia-status');
    if (actionBtn) {
      handleStatusActionClick(actionBtn);
    }
  });
}

function bindEvents() {
  bindFilterControls();
  bindRefreshButton();
  bindStatusActions();
}

/**
 * Renderiza fallback visual de erro quando a inicialização do Painel Gerencial falha.
 * @param {Error|unknown} error
 */
export function renderBootErrorFallback(error) {
  const errorMessage = error?.message || 'Verifique se está servindo via HTTP.';

  if (document.getElementById('giro-toast')) {
    showToast({
      title: 'Erro ao inicializar painel',
      message: errorMessage,
      type: 'error',
    });
  }

  const container =
    document.getElementById('gerencia-lista-chamados') ||
    document.getElementById('gerencia-main') ||
    document.querySelector('main');
  if (!container) return;

  container.innerHTML = `
    <div class="col-span-full card-agrupado border border-red-200 bg-red-50/70 text-center py-8 px-4 space-y-3" role="alert">
      <p class="m-0 font-display font-bold text-base text-red-800">
        Erro ao inicializar o Painel Gerencial
      </p>
      <p class="m-0 text-sm text-red-700">
        ${escapeHtml(errorMessage)}
      </p>
      <div>
        <a href="index.html" class="btn-giro btn-giro--outline text-xs no-underline">
          Voltar para Seleção de Perfil
        </a>
      </div>
    </div>
  `;
}

/**
 * Inicializa a página da Gerência, carregando parciais, contexto de usuário, eventos e KPIs executivos.
 */
export async function initGerenciaPage() {
  try {
    await loadPartials([
      { target: '#header-container', path: 'partials/header.html' },
      { target: '#toast-container', path: 'partials/toast.html' },
    ]);

    hideHeaderSectorSelector();
    initToast();

    const session = await syncUserContext();
    if (!hasExecutiveAccess(session)) {
      renderRestrictedAccess(session);
      return;
    }

    bindEvents();
    await loadDashboardData();
  } catch (error) {
    renderBootErrorFallback(error);
    throw error;
  }
}

if (typeof document !== 'undefined' && document.getElementById('gerencia-lista-chamados')) {
  const boot = () => {
    initGerenciaPage().catch(() => {
      // Fallback visual e notificação já tratados em initGerenciaPage
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}
