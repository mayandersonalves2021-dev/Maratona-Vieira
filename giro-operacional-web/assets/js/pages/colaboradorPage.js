import { renderListaChamadosAgrupados } from '../components/cardChamadoAgrupado.js';
import { renderListaJornais } from '../components/cardJornal.js';
import {
  closeModalJornal,
  initModalJornal,
  openJornalFormModal,
  openJornalLeituraModal,
  openUrgenciaSupervisorModal,
} from '../components/modalJornal.js';
import { initToast, showToast } from '../components/toastFeedback.js';
import {
  DEMO_SECTORS,
  getActiveSession,
  setActiveSector,
  updateRemoteSessionContext,
} from '../config/env.js';
import { getApiMode } from '../services/apiClient.js';
import {
  comprimirImagemArquivo,
  contarJornaisNaoLidos,
  criarJornal,
  editarJornal,
  listarJornais,
  marcarJornalComoLido,
  obterJornalPorId,
  podeGerenciarJornal,
} from '../services/jornalService.js';
import { apoiarMelhoria, usuarioJaApoiouLocal } from '../services/melhoriasService.js';
import {
  buscarContextoUsuario,
  listarChamados,
  registrarOcorrencia,
} from '../services/ocorrenciasService.js';
import {
  isChamadoUrgenciaSupervisor,
  marcarUrgenciaSupervisor,
  obterUrgenciaChamado,
  podeEnviarUrgencia,
} from '../services/urgenciaService.js';
import {
  MODULOS,
  STATUS_CHAMADO,
  escapeHtml,
  getNivelEscalonamentoLabel,
  isChamadoEscalonado,
} from '../utils/formatters.js';
import { loadPartial, loadPartials } from '../utils/loader.js';

const TOAST_ESCALATION_DURATION_MS = 5500;
export const JORNAL_MODULO_KEY = 'JORNAL_LOJA';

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
  [JORNAL_MODULO_KEY]: {
    partialPath: 'partials/modulos/jornal.html',
    listId: 'lista-jornais',
    countId: 'jornal-count',
    countSingular: 'publicação',
    countPlural: 'publicações',
    emptyMessage: 'Nenhuma publicação no Jornal da Loja no momento.',
    emptyUnreadMessage: 'Você já leu todas as publicações do Jornal da Loja.',
  },
};

let activeModulo = JORNAL_MODULO_KEY;
let moduleRequestSeq = 0;
let activeModuleAbortController = null;
let currentSessionState = getActiveSession();
let jornalFilter = 'todos';
let lastLoadedChamados = [];
let hasLoadedChamadosOnce = false;
let backgroundChamadosPromise = null;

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

/**
 * Monta o rodapé completo de um card de chamado, combinando ações de Melhorias Contínuas
 * e o controle de urgência exclusivo do perfil `SUPERVISOR`.
 * @param {object} chamado
 * @param {string} modulo
 * @returns {string}
 */
export function buildCardFooter(chamado, modulo) {
  const parts = [];

  if (modulo === MODULOS.MELHORIAS_CONTINUAS) {
    parts.push(renderMelhoriaFooter(chamado));
  }

  if (
    podeEnviarUrgencia(currentSessionState.perfil) &&
    chamado?.status !== STATUS_CHAMADO.RESOLVIDO
  ) {
    if (isChamadoUrgenciaSupervisor(chamado.id)) {
      parts.push(
        `<div class="flex items-center justify-end">
          <span class="badge-urgencia-supervisor">Urgência enviada à Gerência ✓</span>
        </div>`,
      );
    } else {
      parts.push(
        `<div class="flex items-center justify-end">
          <button
            type="button"
            class="btn-giro btn-giro--sm btn-giro--outline js-btn-enviar-urgencia"
            data-chamado-id="${escapeHtml(chamado.id)}"
          >
            Enviar Urgência à Gerência
          </button>
        </div>`,
      );
    }
  }

  if (parts.length === 0) {
    return '';
  }

  if (parts.length === 1) {
    return parts[0];
  }

  return `<div class="space-y-2">${parts.join('')}</div>`;
}

/**
 * Atualiza o badge numérico estilo WhatsApp da aba 5. Jornal da Loja para o usuário atual.
 * @returns {number}
 */
export function updateJornalUnreadBadge() {
  const badgeEl = document.getElementById('badge-jornal-nao-lidos');
  if (!badgeEl) return 0;

  const count = contarJornaisNaoLidos(currentSessionState.usuarioId);
  if (count > 0) {
    badgeEl.textContent = count > 99 ? '99+' : String(count);
    badgeEl.setAttribute(
      'aria-label',
      `${count} ${count === 1 ? 'jornal não lido' : 'jornais não lidos'}`,
    );
    badgeEl.hidden = false;
    badgeEl.classList?.remove('hidden');
  } else {
    badgeEl.textContent = '0';
    badgeEl.setAttribute('aria-label', 'nenhum jornal não lido');
    badgeEl.hidden = true;
    badgeEl.classList?.add('hidden');
  }

  return count;
}

/**
 * Retorna a lista de chamados disponíveis para vínculo de origem no Jornal,
 * priorizando chamados resolvidos primeiro e preservando sinalizações de urgência.
 * @returns {Array<object>}
 */
function getChamadosDisponiveisParaJornal() {
  return [...lastLoadedChamados]
    .sort((a, b) => {
      const aResolved = a?.status === STATUS_CHAMADO.RESOLVIDO ? 0 : 1;
      const bResolved = b?.status === STATUS_CHAMADO.RESOLVIDO ? 0 : 1;
      return aResolved - bResolved;
    })
    .map((item) => {
      const urgencia = obterUrgenciaChamado(item?.id);
      if (!urgencia) return item;
      return {
        ...item,
        urgenciaSupervisor: true,
        motivoUrgencia: item.motivoUrgencia || urgencia.motivo || '',
      };
    });
}

/**
 * Renderiza o módulo 5 (Jornal da Loja) respeitando permissões, filtro ativo e leituras por usuário.
 */
export function renderJornalModule() {
  const config = MODULE_CONFIG[JORNAL_MODULO_KEY];
  if (!config) return;

  const canManage = podeGerenciarJornal(currentSessionState.perfil);
  const btnNovo = document.getElementById('btn-novo-jornal');
  if (btnNovo) {
    btnNovo.hidden = !canManage;
    btnNovo.classList?.toggle('hidden', !canManage);
  }

  const isTodos = jornalFilter !== 'nao-lidos';
  const filtroTodosBtn = document.getElementById('btn-jornal-filtro-todos');
  const filtroNaoLidosBtn = document.getElementById('btn-jornal-filtro-nao-lidos');

  if (filtroTodosBtn) {
    filtroTodosBtn.classList?.toggle('jornal-filter-btn--active', isTodos);
    filtroTodosBtn.setAttribute('aria-pressed', isTodos ? 'true' : 'false');
  }
  if (filtroNaoLidosBtn) {
    filtroNaoLidosBtn.classList?.toggle('jornal-filter-btn--active', !isTodos);
    filtroNaoLidosBtn.setAttribute('aria-pressed', !isTodos ? 'true' : 'false');
  }

  const jornais = listarJornais({ usuarioId: currentSessionState.usuarioId });
  const filtered = isTodos ? jornais : jornais.filter((item) => !item.lido);

  const countEl = document.getElementById(config.countId);
  if (countEl) {
    const unit = filtered.length === 1 ? config.countSingular : config.countPlural;
    countEl.textContent = `${filtered.length} ${unit}`;
  }

  const listEl = document.getElementById(config.listId);
  renderListaJornais(listEl, filtered, {
    canEdit: canManage,
    emptyMessage: isTodos ? config.emptyMessage : config.emptyUnreadMessage,
  });

  updateJornalUnreadBadge();
}

function prefetchChamadosResumoEmSegundoPlano() {
  if (hasLoadedChamadosOnce || backgroundChamadosPromise) {
    return backgroundChamadosPromise;
  }

  backgroundChamadosPromise = listarChamados({})
    .then((allChamados) => {
      hasLoadedChamadosOnce = true;
      lastLoadedChamados = Array.isArray(allChamados) ? allChamados : [];
      updateGlobalSummary(lastLoadedChamados);
      updateApiModeBadges();
    })
    .catch(() => {
      // Mantém a navegação no Jornal desbloqueada mesmo se o resumo remoto falhar
    })
    .finally(() => {
      backgroundChamadosPromise = null;
    });

  return backgroundChamadosPromise;
}

async function refreshCurrentModuleList(expectedSeq, sharedController) {
  const targetModulo = activeModulo;
  const config = MODULE_CONFIG[targetModulo];
  if (!config) return;

  if (targetModulo === JORNAL_MODULO_KEY) {
    renderJornalModule();
    prefetchChamadosResumoEmSegundoPlano();
    return;
  }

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

    hasLoadedChamadosOnce = true;
    lastLoadedChamados = Array.isArray(allChamados) ? allChamados : [];
    updateGlobalSummary(lastLoadedChamados);
    updateApiModeBadges();

    const filtered = lastLoadedChamados.filter((item) => item.modulo === targetModulo);
    const listEl = document.getElementById(config.listId);
    const countEl = document.getElementById(config.countId);

    if (countEl) {
      const unit = filtered.length === 1 ? config.countSingular : config.countPlural;
      countEl.textContent = `${filtered.length} ${unit}`;
    }

    renderListaChamadosAgrupados(listEl, filtered, {
      emptyMessage: config.emptyMessage,
      renderFooter: (chamado) => buildCardFooter(chamado, targetModulo),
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

function handleEnviarUrgenciaClick(button) {
  if (!podeEnviarUrgencia(currentSessionState.perfil)) {
    return;
  }

  const chamadoId = button.dataset.chamadoId;
  if (!chamadoId) return;

  const chamado = lastLoadedChamados.find((item) => String(item?.id) === String(chamadoId));
  if (!chamado) {
    showToast({
      title: 'Chamado não encontrado',
      message: 'Atualize a lista e tente novamente.',
      type: 'error',
    });
    return;
  }

  openUrgenciaSupervisorModal(chamado);
}

async function handleConfirmUrgencia({ chamado, chamadoId, motivo } = {}) {
  const targetChamado =
    chamado ||
    lastLoadedChamados.find((item) => String(item?.id) === String(chamadoId ?? '')) ||
    null;

  if (!targetChamado) {
    showToast({
      title: 'Chamado não encontrado',
      message: 'Não foi possível localizar o chamado para sinalizar urgência.',
      type: 'error',
    });
    return;
  }

  try {
    await marcarUrgenciaSupervisor(targetChamado, { motivo });
    closeModalJornal();
    showToast({
      title: 'Urgência enviada à Gerência',
      message: `"${targetChamado.titulo}" foi sinalizado como prioritário para a Gerência.`,
      type: 'success',
    });
    await safeRefreshAfterMutation();
  } catch (error) {
    showToast({
      title: 'Não foi possível enviar urgência',
      message: error?.message || 'Tente novamente em instantes.',
      type: 'error',
    });
  }
}

function handleNovoJornalClick() {
  if (!podeGerenciarJornal(currentSessionState.perfil)) {
    return;
  }

  openJornalFormModal({
    mode: 'create',
    chamadosDisponiveis: getChamadosDisponiveisParaJornal(),
  });
}

function handleEditarJornalClick(jornalId) {
  if (!podeGerenciarJornal(currentSessionState.perfil) || !jornalId) {
    return;
  }

  const jornal = obterJornalPorId(jornalId, { usuarioId: currentSessionState.usuarioId });
  if (!jornal) {
    showToast({
      title: 'Publicação não encontrada',
      message: 'Não foi possível localizar esta publicação do Jornal.',
      type: 'error',
    });
    return;
  }

  openJornalFormModal({
    mode: 'edit',
    jornal,
    chamadosDisponiveis: getChamadosDisponiveisParaJornal(),
  });
}

function handleAbrirLeituraJornal(jornalId) {
  if (!jornalId) return;

  const jornal = obterJornalPorId(jornalId, { usuarioId: currentSessionState.usuarioId });
  if (!jornal) return;

  const canEdit = podeGerenciarJornal(currentSessionState.perfil);
  const opened = openJornalLeituraModal(jornal, { canEdit });
  if (opened === false) {
    return;
  }

  marcarJornalComoLido(jornal.id, currentSessionState.usuarioId);

  if (activeModulo === JORNAL_MODULO_KEY) {
    renderJornalModule();
  } else {
    updateJornalUnreadBadge();
  }
}

function handleJornalRequestEdit(jornal) {
  if (!podeGerenciarJornal(currentSessionState.perfil) || !jornal) {
    return;
  }

  const freshJornal =
    obterJornalPorId(jornal.id, { usuarioId: currentSessionState.usuarioId }) || jornal;

  openJornalFormModal({
    mode: 'edit',
    jornal: freshJornal,
    chamadosDisponiveis: getChamadosDisponiveisParaJornal(),
  });
}

async function handleJornalSave(payload) {
  if (!podeGerenciarJornal(currentSessionState.perfil)) {
    showToast({
      title: 'Acesso restrito',
      message: 'Apenas supervisão e gerência podem publicar ou editar no Jornal.',
      type: 'error',
    });
    return;
  }

  try {
    if (payload?.mode === 'edit' && payload?.id) {
      const updated = editarJornal(payload.id, {
        titulo: payload.titulo,
        descricao: payload.descricao,
        fotoDataUrl: payload.fotoDataUrl || '',
        origem: payload.origem ?? null,
      });
      closeModalJornal();
      showToast({
        title: 'Publicação atualizada',
        message: `"${updated.titulo}" foi atualizada no Jornal da Loja.`,
        type: 'success',
      });
    } else {
      const created = criarJornal({
        titulo: payload?.titulo,
        descricao: payload?.descricao,
        fotoDataUrl: payload?.fotoDataUrl || '',
        origem: payload?.origem ?? null,
      });
      closeModalJornal();
      showToast({
        title: 'Jornal publicado!',
        message: `"${created.titulo}" já está visível para toda a loja.`,
        type: 'success',
      });
    }

    if (activeModulo === JORNAL_MODULO_KEY) {
      renderJornalModule();
    } else {
      updateJornalUnreadBadge();
    }
  } catch (error) {
    showToast({
      title: 'Não foi possível salvar no Jornal',
      message: error?.message || 'Verifique os dados informados e tente novamente.',
      type: 'error',
    });
  }
}

function bindSectorSelector() {
  const setorSelect = document.getElementById('select-setor-ativo');
  if (!setorSelect || setorSelect.dataset?.bound === 'true') return;
  if (setorSelect.dataset) setorSelect.dataset.bound = 'true';

  setorSelect.addEventListener('change', async () => {
    const updatedSession = setActiveSector(setorSelect.value);
    applySessionToDom(updatedSession);
    updateJornalUnreadBadge();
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
    const targetEl = event.target instanceof Element ? event.target : event.target?.parentElement;
    if (!targetEl) return;

    const presetBtn = targetEl.closest('.js-quick-preset');
    if (presetBtn) {
      handleQuickPresetClick(presetBtn);
      return;
    }

    const apoiarBtn = targetEl.closest('.js-btn-apoiar');
    if (apoiarBtn) {
      handleApoiarClick(apoiarBtn);
      return;
    }

    const urgenciaBtn = targetEl.closest('.js-btn-enviar-urgencia');
    if (urgenciaBtn) {
      handleEnviarUrgenciaClick(urgenciaBtn);
      return;
    }

    const novoJornalBtn = targetEl.closest('#btn-novo-jornal');
    if (novoJornalBtn) {
      handleNovoJornalClick();
      return;
    }

    const jornalFilterBtn = targetEl.closest('[data-jornal-filter]');
    if (jornalFilterBtn) {
      const nextFilter =
        jornalFilterBtn.dataset.jornalFilter === 'nao-lidos' ? 'nao-lidos' : 'todos';
      if (jornalFilter !== nextFilter) {
        jornalFilter = nextFilter;
        renderJornalModule();
      }
      return;
    }

    const editarJornalBtn = targetEl.closest('.js-btn-editar-jornal');
    if (editarJornalBtn) {
      event.stopPropagation();
      handleEditarJornalClick(editarJornalBtn.dataset.jornalId);
      return;
    }

    const lerJornalBtn = targetEl.closest('.js-btn-ler-jornal');
    if (lerJornalBtn) {
      handleAbrirLeituraJornal(lerJornalBtn.dataset.jornalId);
      return;
    }

    const cardJornal = targetEl.closest('.card-jornal[data-jornal-id]');
    if (cardJornal && !targetEl.closest('button, a')) {
      handleAbrirLeituraJornal(cardJornal.dataset.jornalId);
    }
  });

  moduloContainer.addEventListener('input', (event) => {
    const targetEl = event.target instanceof Element ? event.target : event.target?.parentElement;
    if (targetEl?.matches('input[name="titulo"]')) {
      const form = targetEl.closest('form');
      const hiddenKey = form?.querySelector('input[name="itemChave"]');
      if (hiddenKey) hiddenKey.value = '';
    }
  });

  moduloContainer.addEventListener('submit', (event) => {
    const targetEl = event.target instanceof Element ? event.target : event.target?.parentElement;
    const form = targetEl?.closest('form[data-modulo]');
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
      { target: '#modal-jornal-container', path: 'partials/modalJornal.html' },
      { target: '#toast-container', path: 'partials/toast.html' },
    ]);

    initToast();
    initModalJornal({
      onSave: handleJornalSave,
      onRequestEdit: handleJornalRequestEdit,
      onConfirmUrgencia: handleConfirmUrgencia,
      compressImage: comprimirImagemArquivo,
    });
    syncSectorSelectOptions();
    applySessionToDom(getActiveSession());
    updateJornalUnreadBadge();
    bindEvents();

    const syncContextPromise = syncUserContext().then(() => {
      updateJornalUnreadBadge();
      if (activeModulo === JORNAL_MODULO_KEY) {
        renderJornalModule();
      }
    });

    await switchModule(activeModulo);
    await syncContextPromise;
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
