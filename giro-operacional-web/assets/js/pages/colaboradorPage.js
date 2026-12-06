import { renderListaChamadosAgrupados } from '../components/cardChamadoAgrupado.js';
import { initToast, showToast } from '../components/toastFeedback.js';
import {
  DEMO_SECTORS,
  getActiveSession,
  setActiveSector,
  updateRemoteSessionContext,
} from '../config/env.js';
import { getApiMode } from '../services/apiClient.js';
import { apoiarMelhoria, usuarioJaApoiouLocal } from '../services/melhoriasService.js';
import {
  buscarContextoUsuario,
  listarChamados,
  registrarOcorrencia,
} from '../services/ocorrenciasService.js';
import {
  MODULOS,
  STATUS_CHAMADO,
  escapeHtml,
  getNivelEscalonamentoLabel,
  isChamadoEscalonado,
} from '../utils/formatters.js';
import { loadPartial, loadPartials } from '../utils/loader.js';

const TOAST_ESCALATION_DURATION_MS = 5500;

const MODULE_CONFIG = {
  [MODULOS.LOGISTICA_INSUMOS]: {
    partialPath: 'partials/modulos/logistica.html',
    listId: 'lista-logistica',
    countId: 'logistica-count',
    countSingular: 'item',
    countPlural: 'itens',
    emptyMessage: 'Nenhuma falta de insumo ou ruptura aberta no momento.',
  },
  [MODULOS.SUPORTE_OPERACIONAL]: {
    partialPath: 'partials/modulos/suporte.html',
    listId: 'lista-suporte',
    countId: 'suporte-count',
    countSingular: 'alerta',
    countPlural: 'alertas',
    emptyMessage: 'Nenhum alerta operacional aberto no momento.',
  },
  [MODULOS.FEEDBACK_DEMANDA]: {
    partialPath: 'partials/modulos/feedbacks.html',
    listId: 'lista-feedbacks',
    countId: 'feedbacks-count',
    countSingular: 'registro',
    countPlural: 'registros',
    emptyMessage: 'Nenhum feedback de demanda ou sobrecarga registrado.',
  },
  [MODULOS.MELHORIAS_CONTINUAS]: {
    partialPath: 'partials/modulos/melhorias.html',
    listId: 'lista-melhorias',
    countId: 'melhorias-count',
    countSingular: 'ideia',
    countPlural: 'ideias',
    emptyMessage: 'Nenhuma sugestão enviada pela equipe ainda.',
  },
};

let activeModulo = MODULOS.LOGISTICA_INSUMOS;
let moduleRequestSeq = 0;
let activeModuleAbortController = null;
let currentSessionState = getActiveSession();

function updateApiModeBadges() {
  const mode = getApiMode();
  const label = mode === 'mock' ? 'Demo Offline' : 'API Conectada';
  document.querySelectorAll('.js-api-mode-badge').forEach((el) => {
    el.textContent = label;
  });
}

function ensureSelectOption(selectEl, value) {
  const exists = Array.from(selectEl.options || []).some((opt) => opt.value === value);
  if (!exists && value) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    selectEl.appendChild(option);
  }
}

/**
 * Popula dinamicamente as opções de `#select-setor-ativo` a partir de `DEMO_SECTORS`.
 * @param {HTMLSelectElement|null} [selectEl]
 */
export function syncSectorSelectOptions(selectEl = document.getElementById('select-setor-ativo')) {
  if (!selectEl || selectEl.dataset?.sectorsSynced === 'true') {
    return;
  }

  selectEl.innerHTML = '';
  DEMO_SECTORS.forEach((sector) => {
    const option = document.createElement('option');
    option.value = sector.nome;
    const demoSuffix = sector.hasBackendToken ? '' : ' (Demo)';
    option.textContent = `${sector.nome}${demoSuffix}`;
    selectEl.appendChild(option);
  });

  if (selectEl.dataset) {
    selectEl.dataset.sectorsSynced = 'true';
  }
}

function applySessionToDom(session) {
  currentSessionState = { ...currentSessionState, ...session };
  const userEl = document.getElementById('header-usuario-nome');
  const perfilEl = document.getElementById('header-perfil-badge');
  const setorSelect = document.getElementById('select-setor-ativo');
  const setorBadge = document.getElementById('colaborador-setor-atual');

  if (userEl) userEl.textContent = currentSessionState.usuarioNome;
  if (perfilEl) perfilEl.textContent = currentSessionState.perfil;
  if (setorSelect && currentSessionState.setorNome) {
    syncSectorSelectOptions(setorSelect);
    ensureSelectOption(setorSelect, currentSessionState.setorNome);
    if (setorSelect.value !== currentSessionState.setorNome) {
      setorSelect.value = currentSessionState.setorNome;
    }
  }
  if (setorBadge) {
    setorBadge.innerHTML = `Setor: <strong>${escapeHtml(currentSessionState.setorNome)}</strong>`;
  }
}

/**
 * Sincroniza o contexto do usuário autenticado (`/api/me`) com a sessão local e o DOM.
 */
export async function syncUserContext() {
  const localSession = getActiveSession();
  applySessionToDom(localSession);

  try {
    const remoteContext = await buscarContextoUsuario();
    if (remoteContext && getApiMode() === 'live') {
      const syncedSession = updateRemoteSessionContext(remoteContext);
      applySessionToDom(syncedSession);
    }
  } catch {
    // Mantém dados da sessão local caso o contexto remoto falhe sem fallback
  } finally {
    updateApiModeBadges();
  }
}

/**
 * Atualiza os contadores globais de chamados em aberto e escalonados no cabeçalho da página.
 * @param {Array<object>} allChamados
 */
export function updateGlobalSummary(allChamados) {
  const list = Array.isArray(allChamados) ? allChamados : [];
  const totalAbertosEl = document.getElementById('resumo-total-abertos');
  const totalEscalonadosEl = document.getElementById('resumo-escalonados');

  const abertos = list.filter((item) => item?.status !== STATUS_CHAMADO.RESOLVIDO);
  const escalonados = abertos.filter((item) => isChamadoEscalonado(item));

  if (totalAbertosEl) totalAbertosEl.textContent = String(abertos.length);
  if (totalEscalonadosEl) totalEscalonadosEl.textContent = String(escalonados.length);
}

/**
 * Renderiza o rodapé de apoio de um card do módulo Melhorias Contínuas.
 * @param {object} chamado
 * @returns {string}
 */
export function renderMelhoriaFooter(chamado) {
  const jaApoiou =
    typeof chamado.usuarioApoiou === 'boolean'
      ? chamado.usuarioApoiou
      : usuarioJaApoiouLocal(chamado.id);
  const isConcluida = chamado.status === STATUS_CHAMADO.RESOLVIDO;
  const isRecusada = chamado.statusMelhoria === 'Recusada';
  const disabled = jaApoiou || isConcluida || isRecusada;
  const trilha = chamado.statusMelhoria || (isConcluida ? 'Implementada' : 'Em análise');

  const buttonLabel = isRecusada
    ? 'Recusada'
    : isConcluida
      ? 'Concluída'
      : jaApoiou
        ? 'Apoiado ✓'
        : 'Apoiar ideia';

  return `
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-medium text-slate-600">
        Liderança: <strong class="text-giro-petrol">${escapeHtml(trilha)}</strong>
      </span>
      <button
        type="button"
        class="btn-giro btn-giro--sm ${disabled ? 'btn-giro--outline' : 'btn-giro--petrol'} js-btn-apoiar"
        data-chamado-id="${escapeHtml(chamado.id)}"
        ${disabled ? 'disabled aria-disabled="true"' : ''}
      >
        ${buttonLabel}
      </button>
    </div>
  `;
}

async function refreshCurrentModuleList(expectedSeq, sharedController) {
  const targetModulo = activeModulo;
  const config = MODULE_CONFIG[targetModulo];
  if (!config) return;

  const ownsController = expectedSeq === undefined && sharedController === undefined;
  let controller = sharedController ?? null;
  let seq = expectedSeq;

  if (ownsController) {
    if (activeModuleAbortController) {
      activeModuleAbortController.abort();
    }
    controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeModuleAbortController = controller;
    seq = ++moduleRequestSeq;
  }

  try {
    const allChamados = await listarChamados({}, { signal: controller?.signal });
    if (seq !== moduleRequestSeq || targetModulo !== activeModulo || controller?.signal?.aborted) {
      return;
    }

    updateGlobalSummary(allChamados);
    updateApiModeBadges();

    const filtered = allChamados.filter((item) => item.modulo === targetModulo);
    const listEl = document.getElementById(config.listId);
    const countEl = document.getElementById(config.countId);

    if (countEl) {
      const unit = filtered.length === 1 ? config.countSingular : config.countPlural;
      countEl.textContent = `${filtered.length} ${unit}`;
    }

    renderListaChamadosAgrupados(listEl, filtered, {
      emptyMessage: config.emptyMessage,
      renderFooter: targetModulo === MODULOS.MELHORIAS_CONTINUAS ? renderMelhoriaFooter : undefined,
    });
  } catch (error) {
    if (error?.name === 'AbortError' || controller?.signal?.aborted) {
      return;
    }
    throw error;
  } finally {
    if (ownsController && activeModuleAbortController === controller) {
      activeModuleAbortController = null;
    }
  }
}

/**
 * Atualiza estado visual, roving tabindex e atributos ARIA das abas e do painel de módulo.
 * @param {string} selectedModulo
 */
export function updateActiveTabButtons(selectedModulo) {
  document.querySelectorAll('.tab-modulo[data-modulo]').forEach((btn) => {
    const isSelected = btn.dataset.modulo === selectedModulo;
    const stateValue = isSelected ? 'true' : 'false';
    btn.classList.toggle('tab-modulo--active', isSelected);
    btn.setAttribute('aria-selected', stateValue);
    btn.setAttribute('tabindex', isSelected ? '0' : '-1');
    if (btn.hasAttribute('aria-pressed')) {
      btn.setAttribute('aria-pressed', stateValue);
    }
  });

  const container = document.getElementById('modulo-container');
  if (container) {
    container.setAttribute('aria-labelledby', `tab-${selectedModulo}`);
  }
}

/**
 * Alterna o módulo operacional ativo, cancelando carregamentos anteriores via `AbortController`.
 * @param {string} modulo
 */
export async function switchModule(modulo) {
  const config = MODULE_CONFIG[modulo];
  if (!config) return;

  if (activeModuleAbortController) {
    activeModuleAbortController.abort();
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  activeModuleAbortController = controller;

  const seq = ++moduleRequestSeq;
  activeModulo = modulo;
  updateActiveTabButtons(modulo);

  const container = document.getElementById('modulo-container');
  try {
    await loadPartial(container, config.partialPath, {
      signal: controller?.signal,
    });
    if (seq !== moduleRequestSeq || controller?.signal?.aborted) {
      return;
    }

    await refreshCurrentModuleList(seq, controller);
  } catch (error) {
    if (error?.name === 'AbortError' || controller?.signal?.aborted) {
      return;
    }
    throw error;
  } finally {
    if (activeModuleAbortController === controller) {
      activeModuleAbortController = null;
    }
  }
}

function handleQuickPresetClick(presetBtn) {
  const formId = presetBtn.dataset.targetForm;
  const form = formId ? document.getElementById(formId) : null;
  if (!form) return;

  const tituloInput = form.querySelector('input[name="titulo"]');
  const itemChaveInput = form.querySelector('input[name="itemChave"]');
  const obsInput = form.querySelector('textarea[name="observacao"]');

  if (tituloInput) tituloInput.value = presetBtn.dataset.titulo || '';
  if (itemChaveInput) itemChaveInput.value = presetBtn.dataset.itemChave || '';
  obsInput?.focus();
}

async function safeRefreshAfterMutation() {
  try {
    await refreshCurrentModuleList();
  } catch (refreshError) {
    showToast({
      title: 'Lista desatualizada',
      message: refreshError.message || 'Registro salvo, mas não foi possível atualizar a lista agora.',
      type: 'info',
    });
  }
}

function readOcorrenciaForm(form) {
  const tituloInput = form.querySelector('input[name="titulo"]');
  const itemChaveInput = form.querySelector('input[name="itemChave"]');
  const obsInput = form.querySelector('textarea[name="observacao"]');

  return {
    modulo: form.dataset.modulo,
    itemChave: itemChaveInput?.value || '',
    titulo: tituloInput?.value || '',
    observacao: obsInput?.value || '',
  };
}

function setFormSubmittingState(form, isSubmitting) {
  const submitBtn = form.querySelector('button[type="submit"]');
  if (isSubmitting) {
    form.dataset.submitting = 'true';
  } else {
    delete form.dataset.submitting;
  }
  if (submitBtn) {
    submitBtn.disabled = isSubmitting;
  }
}

function resetOcorrenciaForm(form) {
  form.reset();
  const itemChaveInput = form.querySelector('input[name="itemChave"]');
  if (itemChaveInput) {
    itemChaveInput.value = '';
  }
}

export function notifySubmissionOutcome(created, submittedSector = currentSessionState.setorNome) {
  if (isChamadoEscalonado(created, { ignoreResolved: false })) {
    const setoresArr = Array.isArray(created?.contagemPorSetor)
      ? created.contagemPorSetor
      : Array.isArray(created?.setores)
        ? created.setores
        : [];
    const setoresResumo = setoresArr
      .map((s) => `${s.setor} (${s.quantidade})`)
      .join(' • ');
    showToast({
      title: 'Escalonamento automático!',
      message: `${created.titulo} chegou a ${created.totalOcorrencias} reportes (${setoresResumo}) e subiu para ${getNivelEscalonamentoLabel(created.nivelAtual)}.`,
      type: 'success',
      duration: TOAST_ESCALATION_DURATION_MS,
    });
    return;
  }

  const setorLabel = submittedSector || currentSessionState.setorNome;
  showToast({
    title: 'Registro enviado',
    message: `"${created.titulo}" contabilizado no setor ${setorLabel}.`,
    type: 'success',
  });
}

async function handleOcorrenciaSubmit(form) {
  if (form.dataset.submitting === 'true') {
    return;
  }

  const payload = readOcorrenciaForm(form);
  const submittedSector = currentSessionState.setorNome;
  setFormSubmittingState(form, true);

  let created;
  try {
    created = await registrarOcorrencia(payload);
  } catch (error) {
    setFormSubmittingState(form, false);
    showToast({
      title: 'Não foi possível registrar',
      message: error.message || 'Tente novamente em instantes.',
      type: 'error',
    });
    return;
  }

  resetOcorrenciaForm(form);
  setFormSubmittingState(form, false);
  notifySubmissionOutcome(created, submittedSector);
  await safeRefreshAfterMutation();
}

async function handleApoiarClick(button) {
  const chamadoId = button.dataset.chamadoId;
  if (!chamadoId || button.disabled) return;

  button.disabled = true;
  let updated;
  try {
    updated = await apoiarMelhoria(chamadoId);
  } catch (error) {
    button.disabled = false;
    showToast({
      title: 'Apoio não registrado',
      message: error.message || 'Erro ao enviar voto.',
      type: 'error',
    });
    return;
  }

  button.textContent = 'Apoiado ✓';
  button.setAttribute('aria-disabled', 'true');
  showToast({
    title: 'Apoio registrado!',
    message: `"${updated.titulo}" agora soma ${updated.totalOcorrencias} apoios da equipe.`,
    type: 'success',
  });

  await safeRefreshAfterMutation();
}

function bindSectorSelector() {
  const setorSelect = document.getElementById('select-setor-ativo');
  if (!setorSelect || setorSelect.dataset?.bound === 'true') return;
  if (setorSelect.dataset) setorSelect.dataset.bound = 'true';

  setorSelect.addEventListener('change', async () => {
    const updatedSession = setActiveSector(setorSelect.value);
    applySessionToDom(updatedSession);
    showToast({
      title: 'Setor alterado',
      message: `Agora você está reportando como ${updatedSession.usuarioNome} (${updatedSession.setorNome}).`,
      type: 'info',
    });
    await safeRefreshAfterMutation();
  });
}

function bindModuleTabs() {
  const tabs = Array.from(document.querySelectorAll('.tab-modulo[data-modulo]'));
  const activateTab = (tabBtn, { focus = false } = {}) => {
    if (!tabBtn) return;
    if (focus && typeof tabBtn.focus === 'function') {
      tabBtn.focus();
    }
    switchModule(tabBtn.dataset.modulo).catch((error) => {
      if (error?.name === 'AbortError') return;
      showToast({
        title: 'Erro ao carregar módulo',
        message: error.message,
        type: 'error',
      });
    });
  };

  tabs.forEach((btn, index) => {
    if (btn.dataset?.bound === 'true') return;
    if (btn.dataset) btn.dataset.bound = 'true';

    btn.addEventListener('click', () => {
      activateTab(btn);
    });

    btn.addEventListener('keydown', (event) => {
      if (tabs.length === 0) return;

      let targetIndex = -1;
      if (event.key === 'ArrowRight') {
        targetIndex = (index + 1) % tabs.length;
      } else if (event.key === 'ArrowLeft') {
        targetIndex = (index - 1 + tabs.length) % tabs.length;
      } else if (event.key === 'Home') {
        targetIndex = 0;
      } else if (event.key === 'End') {
        targetIndex = tabs.length - 1;
      }

      if (targetIndex !== -1) {
        event.preventDefault();
        activateTab(tabs[targetIndex], { focus: true });
      }
    });
  });
}

function bindModuleContainerEvents() {
  const moduloContainer = document.getElementById('modulo-container');
  if (!moduloContainer || moduloContainer.dataset?.bound === 'true') return;
  if (moduloContainer.dataset) moduloContainer.dataset.bound = 'true';

  moduloContainer.addEventListener('click', (event) => {
    const presetBtn = event.target.closest('.js-quick-preset');
    if (presetBtn) {
      handleQuickPresetClick(presetBtn);
      return;
    }

    const apoiarBtn = event.target.closest('.js-btn-apoiar');
    if (apoiarBtn) {
      handleApoiarClick(apoiarBtn);
    }
  });

  moduloContainer.addEventListener('input', (event) => {
    if (event.target.matches('input[name="titulo"]')) {
      const form = event.target.closest('form');
      const hiddenKey = form?.querySelector('input[name="itemChave"]');
      if (hiddenKey) hiddenKey.value = '';
    }
  });

  moduloContainer.addEventListener('submit', (event) => {
    const form = event.target.closest('form[data-modulo]');
    if (!form) return;
    event.preventDefault();
    handleOcorrenciaSubmit(form);
  });
}

function bindEvents() {
  bindSectorSelector();
  bindModuleTabs();
  bindModuleContainerEvents();
}

function renderBootErrorFallback(error) {
  const errorMessage = error?.message || 'Verifique se está servindo via HTTP.';

  if (document.getElementById('giro-toast')) {
    showToast({
      title: 'Erro ao inicializar tela',
      message: errorMessage,
      type: 'error',
    });
  }

  const container = document.getElementById('modulo-container');
  if (!container) return;

  container.innerHTML = `
    <div class="card-agrupado border border-red-200 bg-red-50/70 text-center py-8 px-4 space-y-2" role="alert">
      <p class="m-0 font-display font-bold text-base text-red-800">
        Erro ao inicializar a Central do Colaborador
      </p>
      <p class="m-0 text-sm text-red-700">
        ${escapeHtml(errorMessage)}
      </p>
    </div>
  `;
}

/**
 * Inicializa a Central do Colaborador, carregando parciais, contexto do usuário, eventos e módulo inicial.
 */
export async function initColaboradorPage() {
  try {
    await loadPartials([
      { target: '#header-container', path: 'partials/header.html' },
      { target: '#toast-container', path: 'partials/toast.html' },
    ]);

    initToast();
    syncSectorSelectOptions();
    await syncUserContext();
    bindEvents();
    await switchModule(activeModulo);
  } catch (error) {
    renderBootErrorFallback(error);
    throw error;
  }
}

if (typeof document !== 'undefined' && document.getElementById('modulo-container')) {
  const boot = () => {
    initColaboradorPage().catch(() => {
      // Fallback visual e notificação já tratados em initColaboradorPage
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}
