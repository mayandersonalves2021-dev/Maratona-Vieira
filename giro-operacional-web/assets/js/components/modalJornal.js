import { escapeHtml, getModuloLabel } from '../utils/formatters.js';
import {
  DEFAULT_JORNAL_TITULO,
  buildOrigemJornalHtml,
  formatJornalDate,
  sanitizeJornalFotoUrl,
} from './cardJornal.js';

const DESCRICAO_MAX_LENGTH = 500;

const VIEW_IDS = Object.freeze({
  leitura: 'modal-jornal-view-leitura',
  form: 'modal-jornal-view-form',
  prompt: 'modal-jornal-view-prompt',
  urgencia: 'modal-jornal-view-urgencia',
});

let modalCallbacks = {
  onSave: null,
  onRequestEdit: null,
  onConfirmPromptCreate: null,
  onConfirmUrgencia: null,
  compressImage: null,
};

let activeModalView = null;
let currentLeituraJornal = null;
let currentFormMode = 'create';
let currentFormChamadosMap = new Map();
let currentFotoDataUrl = '';
let currentPromptChamado = null;
let currentUrgenciaChamado = null;
let previouslyFocusedElement = null;

const boundEscapeDocuments = new WeakSet();

/**
 * Alterna visibilidade combinando atributo nativo `hidden` e classe utilitária `.hidden`.
 * @param {HTMLElement|null} el
 * @param {boolean} visible
 */
function setVisible(el, visible) {
  if (!el) return;
  el.hidden = !visible;
  if (el.classList) {
    el.classList.toggle('hidden', !visible);
  }
}

/**
 * Verifica se o modal está atualmente visível.
 * @param {HTMLElement|null} modalEl
 * @returns {boolean}
 */
function isModalOpen(modalEl) {
  if (!modalEl) return false;
  if (modalEl.hidden) return false;
  if (modalEl.classList && modalEl.classList.contains('hidden')) return false;
  return true;
}

/**
 * Normaliza um chamado ou objeto de origem para o formato esperado por `buildOrigemJornalHtml`.
 * @param {object|null|undefined} source
 * @returns {object|null}
 */
function normalizeOrigem(source) {
  if (!source || typeof source !== 'object') {
    return null;
  }

  const rawId = source.chamadoId ?? source.id;
  const hasId = rawId !== null && rawId !== undefined && String(rawId).trim() !== '';
  const titulo = String(source.titulo || '').trim();
  const modulo = String(source.modulo || '').trim();

  if (!hasId && !titulo && !modulo) {
    return null;
  }

  const rawSetores = Array.isArray(source.setores)
    ? source.setores
    : Array.isArray(source.contagemPorSetor)
      ? source.contagemPorSetor
      : [];

  const setores = [];
  const seen = new Set();
  for (const entry of rawSetores) {
    const nome =
      typeof entry === 'string'
        ? entry.trim()
        : typeof entry?.setor === 'string'
          ? entry.setor.trim()
          : '';
    if (nome && !seen.has(nome)) {
      seen.add(nome);
      setores.push(nome);
    }
  }

  return {
    chamadoId: hasId ? rawId : null,
    modulo,
    titulo: titulo || 'Tarefa vinculada',
    setores,
    urgenciaSupervisor: Boolean(source.urgenciaSupervisor),
    motivoUrgencia: String(source.motivoUrgencia || '').trim(),
  };
}

/**
 * Monta o rótulo textual de uma opção no `<select id="jornal-select-origem">`.
 * @param {object} origem
 * @returns {string}
 */
function formatOrigemOptionLabel(origem) {
  const idPart =
    origem.chamadoId !== null && origem.chamadoId !== undefined && String(origem.chamadoId).trim() !== ''
      ? `#${origem.chamadoId} • `
      : '';
  const moduloLabel = getModuloLabel(origem.modulo);
  const titulo = String(origem.titulo || 'Tarefa vinculada').trim();
  const shortTitulo = titulo.length > 72 ? `${titulo.slice(0, 69)}...` : titulo;
  return `${idPart}${moduloLabel} — ${shortTitulo}`;
}

/**
 * Converte descrição em parágrafos seguros preservando quebras de linha.
 * @param {string} descricao
 * @returns {string}
 */
function buildDescricaoParagrafosHtml(descricao) {
  const trimmed = String(descricao || '').trim();
  if (!trimmed) return '';

  const paragraphs = trimmed
    .split(/\r?\n\s*\r?\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  return paragraphs
    .map(
      (paragraph) =>
        `<p class="m-0 text-sm text-slate-700 leading-relaxed whitespace-pre-line break-words">${escapeHtml(paragraph)}</p>`,
    )
    .join('');
}

/**
 * Atualiza o contador de caracteres da descrição (`0 / 500`).
 */
function updateDescricaoCounter() {
  const textarea = document.getElementById('jornal-input-descricao');
  const counterEl = document.getElementById('jornal-descricao-counter');
  if (!counterEl) return;
  const length = textarea ? String(textarea.value || '').length : 0;
  counterEl.textContent = `${length} / ${DESCRICAO_MAX_LENGTH}`;
}

/**
 * Atualiza o selo de pré-visualização da origem selecionada no formulário.
 */
function updateOrigemPreview() {
  const selectEl = document.getElementById('jornal-select-origem');
  const previewEl = document.getElementById('jornal-origem-preview');
  if (!previewEl) return;

  const selectedKey = selectEl ? String(selectEl.value || '').trim() : '';
  const selectedOrigem = selectedKey ? currentFormChamadosMap.get(selectedKey) || null : null;
  previewEl.innerHTML = buildOrigemJornalHtml(selectedOrigem, { detailed: false });
}

/**
 * Aplica ou remove a pré-visualização da foto no formulário.
 * @param {string} dataUrl
 */
function applyFotoPreview(dataUrl) {
  const wrapper = document.getElementById('jornal-foto-preview-wrapper');
  const previewImg = document.getElementById('jornal-foto-preview');
  const safeUrl = sanitizeJornalFotoUrl(dataUrl);

  currentFotoDataUrl = safeUrl;

  if (safeUrl) {
    if (previewImg) {
      previewImg.src = safeUrl;
    }
    setVisible(wrapper, true);
  } else {
    if (previewImg) {
      previewImg.src = '';
    }
    setVisible(wrapper, false);
  }
}

/**
 * Lê um arquivo de imagem via FileReader como fallback quando `compressImage` não é fornecido.
 * @param {File} file
 * @returns {Promise<string>}
 */
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (typeof FileReader !== 'function') {
      reject(new Error('FileReader indisponível neste ambiente.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error || new Error('Erro ao ler imagem.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Abre o container do modal exibindo apenas o painel solicitado.
 * @param {'leitura'|'form'|'prompt'|'urgencia'} viewName
 * @param {string} headingText
 * @param {string} [focusTargetId]
 * @returns {boolean}
 */
function openModalView(viewName, headingText, focusTargetId = 'btn-modal-jornal-close') {
  const modalEl = document.getElementById('giro-modal-jornal');
  if (!modalEl) return false;

  if (!isModalOpen(modalEl) && typeof document !== 'undefined') {
    previouslyFocusedElement = document.activeElement || null;
  }

  const headingEl = document.getElementById('modal-jornal-heading');
  if (headingEl && headingText) {
    headingEl.textContent = headingText;
  }

  Object.entries(VIEW_IDS).forEach(([key, id]) => {
    setVisible(document.getElementById(id), key === viewName);
  });

  activeModalView = viewName;
  setVisible(modalEl, true);
  modalEl.setAttribute('aria-hidden', 'false');

  const focusTarget =
    document.getElementById(focusTargetId) ||
    document.getElementById('btn-modal-jornal-close');
  if (focusTarget && typeof focusTarget.focus === 'function') {
    focusTarget.focus();
  }

  return true;
}

/**
 * Inicializa os listeners do modal do Jornal de forma idempotente (via `dataset.bound`)
 * e atualiza os callbacks sempre que chamada novamente.
 *
 * @param {{
 *   onSave?: (payload: object) => (void|Promise<void>),
 *   onRequestEdit?: (jornal: object) => void,
 *   onConfirmPromptCreate?: (chamado: object|null) => void,
 *   onConfirmUrgencia?: (payload: { chamado: object|null, chamadoId: string|number|null, motivo: string }) => (void|Promise<void>),
 *   compressImage?: (file: File) => Promise<string>
 * }} [callbacks]
 */
export function initModalJornal({
  onSave,
  onRequestEdit,
  onConfirmPromptCreate,
  onConfirmUrgencia,
  compressImage,
} = {}) {
  modalCallbacks = {
    onSave: typeof onSave === 'function' ? onSave : null,
    onRequestEdit: typeof onRequestEdit === 'function' ? onRequestEdit : null,
    onConfirmPromptCreate:
      typeof onConfirmPromptCreate === 'function' ? onConfirmPromptCreate : null,
    onConfirmUrgencia: typeof onConfirmUrgencia === 'function' ? onConfirmUrgencia : null,
    compressImage: typeof compressImage === 'function' ? compressImage : null,
  };

  const modalEl = document.getElementById('giro-modal-jornal');
  if (!modalEl) return;

  const closeBtn = document.getElementById('btn-modal-jornal-close');
  if (closeBtn && closeBtn.dataset?.bound !== 'true') {
    if (closeBtn.dataset) closeBtn.dataset.bound = 'true';
    closeBtn.addEventListener('click', () => closeModalJornal());
  }

  if (typeof modalEl.querySelectorAll === 'function') {
    modalEl.querySelectorAll('.js-modal-jornal-close').forEach((btn) => {
      if (btn.dataset?.bound === 'true') return;
      if (btn.dataset) btn.dataset.bound = 'true';
      btn.addEventListener('click', () => closeModalJornal());
    });
  }

  if (modalEl.dataset?.bound !== 'true') {
    if (modalEl.dataset) modalEl.dataset.bound = 'true';
    modalEl.addEventListener('click', (event) => {
      if (event.target === modalEl) {
        closeModalJornal();
      }
    });
  }

  if (
    typeof document !== 'undefined' &&
    document &&
    typeof document.addEventListener === 'function' &&
    !boundEscapeDocuments.has(document)
  ) {
    boundEscapeDocuments.add(document);
    document.addEventListener('keydown', (event) => {
      if (event?.key !== 'Escape') return;
      const currentModal = document.getElementById('giro-modal-jornal');
      if (isModalOpen(currentModal)) {
        closeModalJornal();
      }
    });
  }

  const editFromLeituraBtn = document.getElementById('btn-modal-leitura-editar');
  if (editFromLeituraBtn && editFromLeituraBtn.dataset?.bound !== 'true') {
    if (editFromLeituraBtn.dataset) editFromLeituraBtn.dataset.bound = 'true';
    editFromLeituraBtn.addEventListener('click', () => {
      if (currentLeituraJornal && typeof modalCallbacks.onRequestEdit === 'function') {
        modalCallbacks.onRequestEdit(currentLeituraJornal);
      }
    });
  }

  const descricaoInput = document.getElementById('jornal-input-descricao');
  if (descricaoInput && descricaoInput.dataset?.bound !== 'true') {
    if (descricaoInput.dataset) descricaoInput.dataset.bound = 'true';
    descricaoInput.addEventListener('input', () => updateDescricaoCounter());
  }

  const origemSelect = document.getElementById('jornal-select-origem');
  if (origemSelect && origemSelect.dataset?.bound !== 'true') {
    if (origemSelect.dataset) origemSelect.dataset.bound = 'true';
    origemSelect.addEventListener('change', () => updateOrigemPreview());
  }

  const fotoInput = document.getElementById('jornal-input-foto');
  if (fotoInput && fotoInput.dataset?.bound !== 'true') {
    if (fotoInput.dataset) fotoInput.dataset.bound = 'true';
    fotoInput.addEventListener('change', async () => {
      const file = fotoInput.files?.[0];
      if (!file) return;

      try {
        const dataUrl =
          typeof modalCallbacks.compressImage === 'function'
            ? await modalCallbacks.compressImage(file)
            : await readFileAsDataUrl(file);
        const safeUrl = sanitizeJornalFotoUrl(dataUrl);
        if (safeUrl) {
          applyFotoPreview(safeUrl);
        } else {
          fotoInput.value = '';
          applyFotoPreview('');
        }
      } catch {
        fotoInput.value = '';
        applyFotoPreview('');
      }
    });
  }

  const removerFotoBtn = document.getElementById('btn-jornal-remover-foto');
  if (removerFotoBtn && removerFotoBtn.dataset?.bound !== 'true') {
    if (removerFotoBtn.dataset) removerFotoBtn.dataset.bound = 'true';
    removerFotoBtn.addEventListener('click', () => {
      const input = document.getElementById('jornal-input-foto');
      if (input) input.value = '';
      applyFotoPreview('');
    });
  }

  const formEl = document.getElementById('form-jornal');
  if (formEl && formEl.dataset?.bound !== 'true') {
    if (formEl.dataset) formEl.dataset.bound = 'true';
    formEl.addEventListener('submit', async (event) => {
      event.preventDefault();

      const idInput = document.getElementById('jornal-form-id');
      const tituloInput = document.getElementById('jornal-input-titulo');
      const descInput = document.getElementById('jornal-input-descricao');
      const selectOrigem = document.getElementById('jornal-select-origem');
      const submitBtn = document.getElementById('btn-jornal-submit');

      const id = String(idInput?.value || '').trim() || null;
      const tituloRaw = String(tituloInput?.value || '').trim();
      const titulo = tituloRaw || DEFAULT_JORNAL_TITULO;
      const descricao = String(descInput?.value || '').trim();
      const selectedOrigemKey = String(selectOrigem?.value || '').trim();
      const origem = selectedOrigemKey ? currentFormChamadosMap.get(selectedOrigemKey) || null : null;

      const payload = {
        mode: currentFormMode,
        id,
        titulo,
        descricao,
        origemChamadoId: origem ? origem.chamadoId : null,
        origem,
        fotoDataUrl: currentFotoDataUrl || null,
      };

      if (typeof modalCallbacks.onSave !== 'function') return;

      if (submitBtn) submitBtn.disabled = true;
      try {
        await modalCallbacks.onSave(payload);
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  const promptCancelBtn = document.getElementById('btn-modal-prompt-cancelar');
  if (promptCancelBtn && promptCancelBtn.dataset?.bound !== 'true') {
    if (promptCancelBtn.dataset) promptCancelBtn.dataset.bound = 'true';
    promptCancelBtn.addEventListener('click', () => closeModalJornal());
  }

  const promptCreateBtn = document.getElementById('btn-modal-prompt-criar');
  if (promptCreateBtn && promptCreateBtn.dataset?.bound !== 'true') {
    if (promptCreateBtn.dataset) promptCreateBtn.dataset.bound = 'true';
    promptCreateBtn.addEventListener('click', () => {
      const chamado = currentPromptChamado;
      if (typeof modalCallbacks.onConfirmPromptCreate === 'function') {
        modalCallbacks.onConfirmPromptCreate(chamado);
      }
    });
  }

  const urgenciaCancelBtn = document.getElementById('btn-modal-urgencia-cancelar');
  if (urgenciaCancelBtn && urgenciaCancelBtn.dataset?.bound !== 'true') {
    if (urgenciaCancelBtn.dataset) urgenciaCancelBtn.dataset.bound = 'true';
    urgenciaCancelBtn.addEventListener('click', () => closeModalJornal());
  }

  const urgenciaConfirmBtn = document.getElementById('btn-modal-urgencia-confirmar');
  if (urgenciaConfirmBtn && urgenciaConfirmBtn.dataset?.bound !== 'true') {
    if (urgenciaConfirmBtn.dataset) urgenciaConfirmBtn.dataset.bound = 'true';
    urgenciaConfirmBtn.addEventListener('click', async () => {
      const motivoInput = document.getElementById('urgencia-input-motivo');
      const motivo = String(motivoInput?.value || '').trim();
      const chamado = currentUrgenciaChamado;
      const chamadoId = chamado?.id ?? chamado?.chamadoId ?? null;

      if (typeof modalCallbacks.onConfirmUrgencia !== 'function') return;

      urgenciaConfirmBtn.disabled = true;
      try {
        await modalCallbacks.onConfirmUrgencia({ chamado, chamadoId, motivo });
      } finally {
        urgenciaConfirmBtn.disabled = false;
      }
    });
  }
}

/**
 * Abre o modal no modo de Leitura Completa seguindo a ordem vertical rigorosa:
 * 1. Título → 2. Rastreabilidade detalhada → 3. Descrição completa → 4. Foto ampliada → 5. Rodapé
 *
 * @param {object} jornal
 * @param {{ canEdit?: boolean }} [options]
 */
export function openJornalLeituraModal(jornal = {}, { canEdit = false } = {}) {
  const item = jornal && typeof jornal === 'object' ? jornal : {};
  currentLeituraJornal = item;

  const bodyEl = document.getElementById('modal-jornal-leitura-body');
  const editBtn = document.getElementById('btn-modal-leitura-editar');

  const titulo = String(item.titulo || '').trim() || DEFAULT_JORNAL_TITULO;
  const descricao = String(item.descricao || '').trim();
  const safeFotoUrl = sanitizeJornalFotoUrl(item.fotoDataUrl);
  const autorNome = String(item.autorNome || '').trim() || 'Gestão';
  const autorPerfil = String(item.autorPerfil || '').trim();
  const dataCriacao = formatJornalDate(item.criadoEm);
  const dataEdicao = formatJornalDate(item.atualizadoEm);
  const isEditado = Boolean(item.atualizadoEm);

  const metaParts = [escapeHtml(autorNome)];
  if (autorPerfil) {
    metaParts.push(`<span class="font-mono uppercase">${escapeHtml(autorPerfil)}</span>`);
  }
  if (dataCriacao) {
    metaParts.push(`<time datetime="${escapeHtml(item.criadoEm)}">${escapeHtml(dataCriacao)}</time>`);
  }

  if (bodyEl) {
    bodyEl.innerHTML = `
      <!-- 1. Título -->
      <h3 class="m-0 font-display font-bold text-xl text-giro-petrol leading-snug break-words">
        ${escapeHtml(titulo)}
      </h3>

      <!-- 2. Rastreabilidade detalhada -->
      ${buildOrigemJornalHtml(item.origem, { detailed: true })}

      <!-- 3. Descrição completa em parágrafos -->
      ${
        descricao
          ? `<div class="space-y-2.5">${buildDescricaoParagrafosHtml(descricao)}</div>`
          : ''
      }

      <!-- 4. Foto ampliada (opcional) -->
      ${
        safeFotoUrl
          ? `
            <div class="jornal-foto-ampliada">
              <img
                src="${escapeHtml(safeFotoUrl)}"
                alt="Foto ampliada da melhoria: ${escapeHtml(titulo)}"
                class="max-h-[55vh] sm:max-h-[26rem] w-full object-contain bg-slate-50"
              />
            </div>
          `
          : ''
      }

      <!-- 5. Rodapé com autor e marcação de edição -->
      <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
        <span class="min-w-0 break-words">Publicado por ${metaParts.join(' • ')}</span>
        ${
          isEditado
            ? `<span class="shrink-0 px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold text-[11px]">${
                dataEdicao ? `Editado em ${escapeHtml(dataEdicao)}` : 'Editado'
              }</span>`
            : ''
        }
      </div>
    `;
  }

  setVisible(editBtn, Boolean(canEdit));
  return openModalView('leitura', 'Publicação do Jornal', 'btn-modal-jornal-close');
}

/**
 * Abre o modal no modo Criar ou Editar publicação do Jornal.
 * @param {{
 *   mode?: 'create'|'edit',
 *   jornal?: object|null,
 *   origemPreset?: object|null,
 *   chamadosDisponiveis?: Array<object>
 * }} [options]
 */
export function openJornalFormModal({
  mode = 'create',
  jornal = null,
  origemPreset = null,
  chamadosDisponiveis = [],
} = {}) {
  const isEdit = mode === 'edit' && Boolean(jornal);
  currentFormMode = isEdit ? 'edit' : 'create';
  currentFormChamadosMap = new Map();

  const idInput = document.getElementById('jornal-form-id');
  const tituloInput = document.getElementById('jornal-input-titulo');
  const descricaoInput = document.getElementById('jornal-input-descricao');
  const selectOrigem = document.getElementById('jornal-select-origem');
  const fotoInput = document.getElementById('jornal-input-foto');
  const submitBtn = document.getElementById('btn-jornal-submit');

  if (idInput) {
    idInput.value = isEdit && jornal.id !== null && jornal.id !== undefined ? String(jornal.id) : '';
  }

  if (tituloInput) {
    tituloInput.value = isEdit ? String(jornal.titulo || '') : '';
  }

  if (descricaoInput) {
    descricaoInput.value = isEdit ? String(jornal.descricao || '') : '';
  }

  if (fotoInput) {
    fotoInput.value = '';
  }

  const normalizedPreset = normalizeOrigem(origemPreset);
  const normalizedJornalOrigem = isEdit ? normalizeOrigem(jornal.origem) : null;
  const initialOrigem = normalizedPreset || normalizedJornalOrigem;

  if (initialOrigem && initialOrigem.chamadoId !== null && initialOrigem.chamadoId !== undefined) {
    const key = String(initialOrigem.chamadoId);
    currentFormChamadosMap.set(key, initialOrigem);
  }

  const list = Array.isArray(chamadosDisponiveis) ? chamadosDisponiveis : [];
  for (const item of list) {
    const norm = normalizeOrigem(item);
    if (norm && norm.chamadoId !== null && norm.chamadoId !== undefined) {
      const key = String(norm.chamadoId);
      if (!currentFormChamadosMap.has(key)) {
        currentFormChamadosMap.set(key, norm);
      }
    }
  }

  if (selectOrigem) {
    selectOrigem.innerHTML = '';

    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = 'Comunicado geral (sem tarefa vinculada)';
    selectOrigem.appendChild(defaultOpt);

    currentFormChamadosMap.forEach((origemObj, key) => {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = formatOrigemOptionLabel(origemObj);
      selectOrigem.appendChild(opt);
    });

    const selectedValue =
      initialOrigem && initialOrigem.chamadoId !== null && initialOrigem.chamadoId !== undefined
        ? String(initialOrigem.chamadoId)
        : '';
    selectOrigem.value = selectedValue;
  }

  if (submitBtn) {
    submitBtn.textContent = isEdit ? 'Salvar alterações' : 'Publicar no Jornal';
    submitBtn.disabled = false;
  }

  updateDescricaoCounter();
  updateOrigemPreview();
  applyFotoPreview(isEdit ? jornal.fotoDataUrl || '' : '');

  openModalView(
    'form',
    isEdit ? 'Editar publicação do Jornal' : 'Nova publicação no Jornal',
    'jornal-input-titulo',
  );
}

/**
 * Abre o modal de convite pós-resolução de chamado para publicar no Jornal.
 * @param {object|null|undefined} chamado
 */
export function openJornalPosResolucaoModal(chamado = null) {
  currentPromptChamado = chamado && typeof chamado === 'object' ? chamado : null;
  const resumoEl = document.getElementById('modal-jornal-prompt-resumo');
  if (resumoEl) {
    resumoEl.innerHTML = buildOrigemJornalHtml(normalizeOrigem(currentPromptChamado), {
      detailed: true,
    });
  }

  openModalView('prompt', 'Publicar no Jornal da Loja?', 'btn-modal-prompt-criar');
}

/**
 * Abre o modal para o Supervisor sinalizar urgência à Gerência.
 * @param {object|null|undefined} chamado
 */
export function openUrgenciaSupervisorModal(chamado = null) {
  currentUrgenciaChamado = chamado && typeof chamado === 'object' ? chamado : null;
  const resumoEl = document.getElementById('modal-urgencia-resumo');
  const motivoInput = document.getElementById('urgencia-input-motivo');
  const confirmBtn = document.getElementById('btn-modal-urgencia-confirmar');

  if (resumoEl) {
    resumoEl.innerHTML = buildOrigemJornalHtml(normalizeOrigem(currentUrgenciaChamado), {
      detailed: true,
    });
  }

  if (motivoInput) {
    motivoInput.value = String(currentUrgenciaChamado?.motivoUrgencia || '');
  }

  if (confirmBtn) {
    confirmBtn.disabled = false;
  }

  openModalView('urgencia', 'Sinalizar Urgência à Gerência', 'urgencia-input-motivo');
}

/**
 * Fecha o modal do Jornal, oculta os painéis internos e restaura o foco anterior com segurança.
 */
export function closeModalJornal() {
  const modalEl = document.getElementById('giro-modal-jornal');
  if (!modalEl) return;

  activeModalView = null;
  setVisible(modalEl, false);
  modalEl.setAttribute('aria-hidden', 'true');

  Object.values(VIEW_IDS).forEach((id) => {
    setVisible(document.getElementById(id), false);
  });

  const targetToRestore = previouslyFocusedElement;
  previouslyFocusedElement = null;

  if (targetToRestore && typeof targetToRestore.focus === 'function') {
    const isConnected =
      targetToRestore.isConnected !== undefined
        ? Boolean(targetToRestore.isConnected)
        : typeof document === 'undefined' ||
          typeof document.contains !== 'function' ||
          document.contains(targetToRestore);
    if (isConnected) {
      try {
        targetToRestore.focus();
      } catch {
        // Ignora erro caso o elemento não aceite foco no momento
      }
    }
  }
}
