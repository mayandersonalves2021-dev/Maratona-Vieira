import {
  getActiveSession,
  storage,
  STORAGE_KEYS,
  updateRemoteSessionContext,
} from '../config/env.js';
import {
  MAX_ITEM_KEY_LENGTH,
  MAX_TITULO_LENGTH,
  MODULOS,
  STATUS_CHAMADO,
  isChamadoEscalonado,
  normalizeItemKey,
  resolveNivelNumero,
} from '../utils/formatters.js';
import { apiRequest, getApiMode } from './apiClient.js';
import { registerLocalVote, usuarioJaApoiouLocal } from './melhoriasService.js';

export const MOCK_CHAMADOS_KEY = STORAGE_KEYS.MOCK_CHAMADOS;

const VALID_MODULOS = new Set(Object.values(MODULOS));

const DEFAULT_MOCK_CHAMADOS = [
  {
    id: 1,
    modulo: MODULOS.LOGISTICA_INSUMOS,
    itemChave: 'falta_papel_filme_pvc',
    titulo: 'Falta de papel filme PVC',
    status: STATUS_CHAMADO.REPORTADO,
    nivelAtual: 1,
    escalonado: false,
    totalOcorrencias: 1,
    slaRestanteMinutos: 24,
    contagemPorSetor: [{ setor: 'Hortifruti', quantidade: 1 }],
    observacoes: ['Hortifruti: Rolo reserva no fim da banca de folhas.'],
    criadoEm: '2026-12-05T19:40:00Z',
  },
  {
    id: 2,
    modulo: MODULOS.SUPORTE_OPERACIONAL,
    itemChave: 'fila_longa_caixas_rapidos',
    titulo: 'Fila longa nos caixas rápidos',
    status: STATUS_CHAMADO.EM_ACAO,
    nivelAtual: 2,
    escalonado: true,
    totalOcorrencias: 2,
    slaRestanteMinutos: 8,
    contagemPorSetor: [
      { setor: 'Caixas', quantidade: 1 },
      { setor: 'Entrada', quantidade: 1 },
    ],
    observacoes: ['Caixas: Movimento intenso após 17h30; necessário abrir caixa 04 e 05.'],
    criadoEm: '2026-12-05T19:50:00Z',
  },
  {
    id: 3,
    modulo: MODULOS.FEEDBACK_DEMANDA,
    itemChave: 'embalagem_fracionada_queijo_minas',
    titulo: 'Cliente pediu queijo minas em porção menor (200g)',
    status: STATUS_CHAMADO.REPORTADO,
    nivelAtual: 1,
    escalonado: false,
    totalOcorrencias: 1,
    slaRestanteMinutos: 45,
    contagemPorSetor: [{ setor: 'Frios', quantidade: 1 }],
    observacoes: ['Frios: Três clientes desistiram da bandeja de 500g no turno da tarde.'],
    criadoEm: '2026-12-05T19:20:00Z',
  },
  {
    id: 4,
    modulo: MODULOS.MELHORIAS_CONTINUAS,
    itemChave: 'kit_reposicao_rapida_embalagens',
    titulo: 'Kit fixo de reposição rápida de embalagens por turno',
    status: STATUS_CHAMADO.REPORTADO,
    nivelAtual: 1,
    escalonado: false,
    totalOcorrencias: 3,
    slaRestanteMinutos: 120,
    contagemPorSetor: [
      { setor: 'Padaria', quantidade: 2 },
      { setor: 'Frios', quantidade: 1 },
    ],
    observacoes: ['Padaria: Reduz deslocamento até o estoque central nos horários de pico.'],
    statusMelhoria: 'Em análise',
    criadoEm: '2026-12-05T18:30:00Z',
  },
];

function cloneDefaultChamados() {
  return JSON.parse(JSON.stringify(DEFAULT_MOCK_CHAMADOS));
}

/**
 * Incrementa ocorrências totais, contagem do setor e observação opcional em um chamado.
 * @param {object} chamado
 * @param {string} setorNome
 * @param {string} [observacao]
 * @returns {object}
 */
export function incrementSectorOccurrence(chamado, setorNome, observacao = '') {
  chamado.totalOcorrencias = (Number(chamado.totalOcorrencias) || 0) + 1;
  chamado.contagemPorSetor = Array.isArray(chamado.contagemPorSetor)
    ? chamado.contagemPorSetor
    : [];

  const sectorEntry = chamado.contagemPorSetor.find((entry) => entry.setor === setorNome);
  if (sectorEntry) {
    sectorEntry.quantidade = (Number(sectorEntry.quantidade) || 0) + 1;
  } else {
    chamado.contagemPorSetor.push({ setor: setorNome, quantidade: 1 });
  }

  const cleanObs = String(observacao || '').trim();
  if (cleanObs) {
    chamado.observacoes = Array.isArray(chamado.observacoes) ? chamado.observacoes : [];
    chamado.observacoes.push(`${setorNome}: ${cleanObs}`);
  }

  return chamado;
}

/**
 * Lê e inicializa o armazenamento local de chamados para o modo fallback.
 * @returns {Array<object>}
 */
export function readMockChamados() {
  const raw = storage.getItem(MOCK_CHAMADOS_KEY);
  if (!raw) {
    const initial = cloneDefaultChamados();
    storage.setItem(MOCK_CHAMADOS_KEY, JSON.stringify(initial));
    return initial;
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    const fallback = cloneDefaultChamados();
    storage.setItem(MOCK_CHAMADOS_KEY, JSON.stringify(fallback));
    return fallback;
  }
}

/**
 * Persiste a lista de chamados no armazenamento local do fallback.
 * @param {Array<object>} chamados
 */
export function writeMockChamados(chamados) {
  storage.setItem(MOCK_CHAMADOS_KEY, JSON.stringify(chamados));
}

function buildQueryString(filtros = {}) {
  const params = new URLSearchParams();
  if (filtros.modulo) params.set('modulo', filtros.modulo);
  if (filtros.setor) params.set('setor', filtros.setor);
  if (filtros.status) params.set('status', filtros.status);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/**
 * Consulta o contexto do usuário autenticado (GET /api/me).
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function buscarContextoUsuario({ signal } = {}) {
  const context = await apiRequest('/me', {
    method: 'GET',
    signal,
    mockHandler: () => {
      const session = getActiveSession();
      return {
        usuarioId: session.usuarioId,
        nome: session.usuarioNome,
        perfil: session.perfil,
        setorId: session.setorId,
        setor: session.setorNome,
      };
    },
  });

  if (getApiMode() === 'live' && context) {
    updateRemoteSessionContext(context);
  }

  return context;
}

/**
 * Lista os chamados agrupados com filtros opcionais (GET /api/chamados).
 * @param {{ modulo?: string, setor?: string, status?: string }} [filtros]
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function listarChamados(filtros = {}, { signal } = {}) {
  const qs = buildQueryString(filtros);
  return apiRequest(`/chamados${qs}`, {
    method: 'GET',
    signal,
    mockHandler: () => {
      const chamados = readMockChamados();
      return chamados
        .filter((item) => {
          if (filtros.modulo && item.modulo !== filtros.modulo) return false;
          if (filtros.status && item.status !== filtros.status) return false;
          if (
            filtros.setor &&
            !(item.contagemPorSetor || []).some((s) => s.setor === filtros.setor)
          ) {
            return false;
          }
          return true;
        })
        .sort((a, b) => Number(Boolean(b.escalonado)) - Number(Boolean(a.escalonado)) || b.id - a.id);
    },
  });
}

/**
 * Registra uma ocorrência no setor atual e aplica deduplicação multi-setor (POST /api/ocorrencias).
 * @param {{ modulo: string, itemChave?: string, titulo: string, observacao?: string }} [payload]
 */
export async function registrarOcorrencia({ modulo, itemChave, titulo, observacao = '' } = {}) {
  const cleanTitle = String(titulo || '').trim();
  if (!modulo) {
    throw new Error('Módulo operacional é obrigatório.');
  }
  if (!VALID_MODULOS.has(modulo)) {
    throw new Error('Módulo operacional inválido.');
  }
  if (!cleanTitle) {
    throw new Error('Informe o título ou item da ocorrência.');
  }
  if (cleanTitle.length > MAX_TITULO_LENGTH) {
    throw new Error(`O título deve ter no máximo ${MAX_TITULO_LENGTH} caracteres.`);
  }

  const rawKey = String(itemChave || '').trim() || cleanTitle;
  const normalizedKey = normalizeItemKey(rawKey)
    .slice(0, MAX_ITEM_KEY_LENGTH)
    .replace(/_+$/, '');
  if (!normalizedKey) {
    throw new Error('Informe um título válido contendo letras ou números.');
  }

  const requestBody = {
    modulo,
    itemChave: normalizedKey,
    titulo: cleanTitle,
    observacao: String(observacao || '').trim(),
  };

  const sessionSnapshot = getActiveSession();

  const result = await apiRequest('/ocorrencias', {
    method: 'POST',
    body: JSON.stringify(requestBody),
    mockHandler: () => {
      const session = getActiveSession();
      const chamados = readMockChamados();

      const existing = chamados.find(
        (c) =>
          c.modulo === requestBody.modulo &&
          c.itemChave === requestBody.itemChave &&
          c.status !== STATUS_CHAMADO.RESOLVIDO,
      );

      if (existing) {
        if (existing.modulo === MODULOS.MELHORIAS_CONTINUAS) {
          if (existing.statusMelhoria === 'Recusada') {
            throw new Error('Esta melhoria foi recusada e não aceita novos apoios.');
          }
          if (usuarioJaApoiouLocal(existing.id, session.usuarioId, 'mock')) {
            throw new Error('Você já apoiou ou registrou esta melhoria.');
          }
        }

        incrementSectorOccurrence(existing, session.setorNome, requestBody.observacao);

        if (isChamadoEscalonado(existing)) {
          existing.nivelAtual = Math.max(resolveNivelNumero(existing.nivelAtual), 2);
          existing.escalonado = true;
          if (existing.status === STATUS_CHAMADO.REPORTADO) {
            existing.status = STATUS_CHAMADO.EM_ACAO;
          }
        }

        if (existing.modulo === MODULOS.MELHORIAS_CONTINUAS) {
          registerLocalVote(existing.id, session.usuarioId, 'mock');
        }

        writeMockChamados(chamados);
        return existing;
      }

      const nextId = chamados.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
      const slaPadrao = requestBody.modulo === MODULOS.SUPORTE_OPERACIONAL ? 15 : 30;
      const created = {
        id: nextId,
        modulo: requestBody.modulo,
        itemChave: requestBody.itemChave,
        titulo: requestBody.titulo,
        status: STATUS_CHAMADO.REPORTADO,
        nivelAtual: 1,
        escalonado: false,
        totalOcorrencias: 0,
        slaRestanteMinutos: slaPadrao,
        contagemPorSetor: [],
        observacoes: [],
        ...(requestBody.modulo === MODULOS.MELHORIAS_CONTINUAS
          ? { statusMelhoria: 'Em análise' }
          : {}),
        criadoEm: new Date().toISOString(),
      };

      incrementSectorOccurrence(created, session.setorNome, requestBody.observacao);
      chamados.unshift(created);
      writeMockChamados(chamados);

      if (created.modulo === MODULOS.MELHORIAS_CONTINUAS) {
        registerLocalVote(created.id, session.usuarioId, 'mock');
      }

      return created;
    },
  });

  if (
    getApiMode() === 'live' &&
    requestBody.modulo === MODULOS.MELHORIAS_CONTINUAS &&
    result?.id !== undefined &&
    result?.id !== null
  ) {
    registerLocalVote(result.id, sessionSnapshot.usuarioId, 'live');
  }

  return result;
}
