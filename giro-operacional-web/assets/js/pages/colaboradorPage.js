import { renderListaChamadosAgrupados } from '../components/cardChamadoAgrupado.js';
import { initToast, showToast } from '../components/toastFeedback.js';
import { getActiveSession, setActiveSector } from '../config/env.js';
import { getApiMode } from '../services/apiClient.js';
import { apoiarMelhoria, usuarioJaApoiouLocal } from '../services/melhoriasService.js';
import {
  buscarContextoUsuario,
  listarChamados,
  registrarOcorrencia,
} from '../services/ocorrenciasService.js';
import { escapeHtml, getNivelEscalonamentoLabel } from '../utils/formatters.js';
import { loadPartial, loadPartials } from '../utils/loader.js';

const MODULE_CONFIG = {
  LOGISTICA_INSUMOS: {
    partialPath: 'partials/modulos/logistica.html',
    listId: 'lista-logistica',
    countId: 'logistica-count',
    countSingular: 'item',
    countPlural: 'itens',
    emptyMessage: 'Nenhuma falta de insumo ou ruptura aberta no momento.',
  },
  SUPORTE_OPERACIONAL: {
    partialPath: 'partials/modulos/suporte.html',
    listId: 'lista-suporte',
    countId: 'suporte-count',
    countSingular: 'alerta',
    countPlural: 'alertas',
    emptyMessage: 'Nenhum alerta operacional aberto no momento.',
  },
  FEEDBACK_DEMANDA: {
    partialPath: 'partials/modulos/feedbacks.html',
    listId: 'lista-feedbacks',
    countId: 'feedbacks-count',
    countSingular: 'registro',
    countPlural: 'registros',
    emptyMessage: 'Nenhum feedback de demanda ou sobrecarga registrado.',
  },
  MELHORIAS_CONTINUAS: {
    partialPath: 'partials/modulos/melhorias.html',
    listId: 'lista-melhorias',
    countId: 'melhorias-count',
    countSingular: 'ideia',
    countPlural: 'ideias',
    emptyMessage: 'Nenhuma sugestão enviada pela equipe ainda.',
  },
};

let activeModulo = 'LOGISTICA_INSUMOS';
let moduleRequestSeq = 0;
let currentSessionState = getActiveSession();

function updateApiModeBadges() {
  const mode = getApiMode();
  const label = mode === 'mock' ? 'Demo Offline' : 'API Conectada';
  document.querySelectorAll('.js-api-mode-badge').forEach((el) => {
    el.textContent = label;
  });
}

function ensureSelectOption(selectEl, value) {
  const exists = Array.from(selectEl.options).some((opt) => opt.value === value);
  if (!exists && value) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    selectEl.appendChild(option);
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
    ensureSelectOption(setorSelect, currentSessionState.setorNome);
    if (setorSelect.value !== currentSessionState.setorNome) {
      setorSelect.value = currentSessionState.setorNome;
    }
  }
  if (setorBadge) {
    setorBadge.innerHTML = `Setor: <strong>${escapeHtml(currentSessionState.setorNome)}</strong>`;
  }
}

async function syncUserContext() {
  const localSession = getActiveSession();
  applySessionToDom(localSession);

  try {
    const remoteContext = await buscarContextoUsuario();
    if (remoteContext) {
      applySessionToDom({
        usuarioNome: remoteContext.nome || localSession.usuarioNome,
        perfil: remoteContext.perfil || localSession.perfil,
        setorNome: remoteContext.setor || localSession.setorNome,
      });
    }
  } catch {
    // Mantém dados da sessão local caso o contexto remoto falhe sem fallback
  } finally {
    updateApiModeBadges();
  }
}

function updateGlobalSummary(allChamados) {
  const totalAbertosEl = document.getElementById('resumo-total-abertos');
  const totalEscalonadosEl = document.getElementById('resumo-escalonados');

  const abertos = allChamados.filter((item) => item.status !== 'RESOLVIDO');
  const escalonados = abertos.filter(
    (item) =>
      item.modulo !== 'MELHORIAS_CONTINUAS' &&
      (item.escalonado ||
        Number(item.nivelAtual) >= 2 ||
        item.nivelAtual === 'N2_GERENCIA' ||
        item.nivelAtual === 'N3_DIRETORIA' ||
        (item.contagemPorSetor || []).length >= 2),
  );

  if (totalAbertosEl) totalAbertosEl.textContent = String(abertos.length);
  if (totalEscalonadosEl) totalEscalonadosEl.textContent = String(escalonados.length);
}

function renderMelhoriaFooter(chamado) {
  const jaApoiou = Boolean(chamado.usuarioApoiou) || usuarioJaApoiouLocal(chamado.id);
  const isConcluida = chamado.status === 'RESOLVIDO';
  const disabled = jaApoiou || isConcluida;
  const trilha = chamado.statusMelhoria || (isConcluida ? 'Implementada' : 'Em análise');
  const buttonLabel = jaApoiou ? 'Apoiado ✓' : isConcluida ? 'Concluída' : 'Apoiar ideia';

  return `
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-medium text-slate-600">
        Liderança: <strong class="text-giro-petrol">${escapeHtml(trilha)}</strong>
      </span>
      <button
        type="button"
        class="btn-giro ${disabled ? 'btn-giro--outline' : 'btn-giro--petrol'} text-xs py-1.5 px-3 js-btn-apoiar"
        data-chamado-id="${escapeHtml(chamado.id)}"
        ${disabled ? 'disabled aria-disabled="true"' : ''}
      >
        ${buttonLabel}
      </button>
    </div>
  `;
}

async function refreshCurrentModuleList(expectedSeq = moduleRequestSeq) {
  const targetModulo = activeModulo;
  const config = MODULE_CONFIG[targetModulo];
  if (!config) return;

  const allChamados = await listarChamados();
  if (expectedSeq !== moduleRequestSeq || targetModulo !== activeModulo) {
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
    renderFooter: targetModulo === 'MELHORIAS_CONTINUAS' ? renderMelhoriaFooter : undefined,
  });
}

function updateActiveTabButtons(selectedModulo) {
  document.querySelectorAll('.tab-modulo[data-modulo]').forEach((btn) => {
    const isSelected = btn.dataset.modulo === selectedModulo;
    btn.classList.toggle('tab-modulo--active', isSelected);
    btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
  });
}

async function switchModule(modulo) {
  const config = MODULE_CONFIG[modulo];
  if (!config) return;

  const seq = ++moduleRequestSeq;
  activeModulo = modulo;
  updateActiveTabButtons(modulo);

  const container = document.getElementById('modulo-container');
  await loadPartial(container, config.partialPath);
  if (seq !== moduleRequestSeq) {
    return;
  }

  await refreshCurrentModuleList(seq);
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

async function handleOcorrenciaSubmit(form) {
  if (form.dataset.submitting === 'true') {
    return;
  }

  const modulo = form.dataset.modulo;
  const tituloInput = form.querySelector('input[name="titulo"]');
  const itemChaveInput = form.querySelector('input[name="itemChave"]');
  const obsInput = form.querySelector('textarea[name="observacao"]');
  const submitBtn = form.querySelector('button[type="submit"]');

  form.dataset.submitting = 'true';
  if (submitBtn) submitBtn.disabled = true;

  let created;
  try {
    created = await registrarOcorrencia({
      modulo,
      itemChave: itemChaveInput?.value || '',
      titulo: tituloInput?.value || '',
      observacao: obsInput?.value || '',
    });
  } catch (error) {
    delete form.dataset.submitting;
    if (submitBtn) submitBtn.disabled = false;
    showToast({
      title: 'Não foi possível registrar',
      message: error.message || 'Tente novamente em instantes.',
      type: 'error',
    });
    return;
  }

  form.reset();
  if (itemChaveInput) itemChaveInput.value = '';
  delete form.dataset.submitting;
  if (submitBtn) submitBtn.disabled = false;

  if (created.escalonado) {
    const setoresResumo = (created.contagemPorSetor || [])
      .map((s) => `${s.setor} (${s.quantidade})`)
      .join(' • ');
    showToast({
      title: 'Escalonamento automático!',
      message: `${created.titulo} chegou a ${created.totalOcorrencias} reportes (${setoresResumo}) e subiu para ${getNivelEscalonamentoLabel(created.nivelAtual)}.`,
      type: 'success',
      duration: 5500,
    });
  } else {
    showToast({
      title: 'Registro enviado',
      message: `"${created.titulo}" contabilizado no setor ${currentSessionState.setorNome}.`,
      type: 'success',
    });
  }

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

function bindEvents() {
  const setorSelect = document.getElementById('select-setor-ativo');
  setorSelect?.addEventListener('change', async () => {
    const updatedSession = setActiveSector(setorSelect.value);
    applySessionToDom(updatedSession);
    showToast({
      title: 'Setor alterado',
      message: `Agora você está reportando como ${updatedSession.usuarioNome} (${updatedSession.setorNome}).`,
      type: 'info',
    });
    await safeRefreshAfterMutation();
  });

  document.querySelectorAll('.tab-modulo[data-modulo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchModule(btn.dataset.modulo).catch((error) => {
        showToast({
          title: 'Erro ao carregar módulo',
          message: error.message,
          type: 'error',
        });
      });
    });
  });

  const moduloContainer = document.getElementById('modulo-container');
  moduloContainer?.addEventListener('click', (event) => {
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

  moduloContainer?.addEventListener('input', (event) => {
    if (event.target.matches('input[name="titulo"]')) {
      const form = event.target.closest('form');
      const hiddenKey = form?.querySelector('input[name="itemChave"]');
      if (hiddenKey) hiddenKey.value = '';
    }
  });

  moduloContainer?.addEventListener('submit', (event) => {
    const form = event.target.closest('form[data-modulo]');
    if (!form) return;
    event.preventDefault();
    handleOcorrenciaSubmit(form);
  });
}

export async function initColaboradorPage() {
  await loadPartials([
    { target: '#header-container', path: 'partials/header.html' },
    { target: '#toast-container', path: 'partials/toast.html' },
  ]);

  initToast();
  await syncUserContext();
  bindEvents();
  await switchModule(activeModulo);
}

if (typeof document !== 'undefined' && document.getElementById('modulo-container')) {
  const boot = () => {
    initColaboradorPage().catch((error) => {
      showToast({
        title: 'Erro ao inicializar tela',
        message: error.message || 'Verifique se está servindo via HTTP.',
        type: 'error',
      });
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}
