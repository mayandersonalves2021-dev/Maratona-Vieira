import { getActiveSession, storage } from '../config/env.js';
import { normalizeItemKey } from '../utils/formatters.js';
import { apiRequest } from './apiClient.js';

export const MOCK_CHAMADOS_KEY = 'giro_mock_chamados';

const DEFAULT_MOCK_CHAMADOS = [
  {
    id: 1,
    modulo: 'LOGISTICA_INSUMOS',
    itemChave: 'falta_papel_filme',
    titulo: 'Falta de papel filme PVC',
    status: 'REPORTADO',
    nivelAtual: 1,
    escalonado: false,
    totalOcorrencias: 1,
    slaRestanteMinutos: 24,
    contagemPorSetor: [{ setor: 'Hortifruti', quantidade: 1 }],
    observacoes: ['Rolo reserva no fim da banca de folhas.'],
    criadoEm: '2026-12-05T19:40:00Z',
  },
  {
    id: 2,
    modulo: 'SUPORTE_OPERACIONAL',
    itemChave: 'fila_longa_caixas_rapidos',
    titulo: 'Fila longa nos caixas rápidos',
    status: 'EM_ACAO',
    nivelAtual: 2,
    escalonado: true,
    totalOcorrencias: 2,
    slaRestanteMinutos: 8,
    contagemPorSetor: [
      { setor: 'Caixas', quantidade: 1 },
      { setor: 'Entrada', quantidade: 1 },
    ],
    observacoes: ['Movimento intenso após 17h30; necessário abrir caixa 04 e 05.'],
    criadoEm: '2026-12-05T19:50:00Z',
  },
  {
    id: 3,
    modulo: 'FEEDBACK_DEMANDA',
    itemChave: 'embalagem_fracionada_queijo_minas',
    titulo: 'Cliente pediu queijo minas em porção menor (200g)',
    status: 'REPORTADO',
    nivelAtual: 1,
    escalonado: false,
    totalOcorrencias: 1,
    slaRestanteMinutos: 45,
    contagemPorSetor: [{ setor: 'Frios', quantidade: 1 }],
    observacoes: ['Três clientes desistiram da bandeja de 500g no turno da tarde.'],
    criadoEm: '2026-12-05T19:20:00Z',
  },
  {
    id: 4,
    modulo: 'MELHORIAS_CONTINUAS',
    itemChave: 'kit_reposicao_rapida_embalagens',
    titulo: 'Kit fixo de reposição rápida de embalagens por turno',
    status: 'REPORTADO',
    nivelAtual: 1,
    escalonado: false,
    totalOcorrencias: 3,
    slaRestanteMinutos: 120,
    contagemPorSetor: [
      { setor: 'Padaria', quantidade: 2 },
      { setor: 'Frios', quantidade: 1 },
    ],
    observacoes: ['Reduz deslocamento até o estoque central nos horários de pico.'],
    statusMelhoria: 'Em análise',
    criadoEm: '2026-12-05T18:30:00Z',
  },
];

function cloneDefaultChamados() {
  return JSON.parse(JSON.stringify(DEFAULT_MOCK_CHAMADOS));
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
 */
export async function buscarContextoUsuario() {
  return apiRequest('/me', {
    method: 'GET',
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
}

/**
 * Lista os chamados agrupados com filtros opcionais (GET /api/chamados).
 * @param {{ modulo?: string, setor?: string, status?: string }} [filtros]
 */
export async function listarChamados(filtros = {}) {
  const qs = buildQueryString(filtros);
  return apiRequest(`/chamados${qs}`, {
    method: 'GET',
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
        .sort((a, b) => Number(b.escalonado) - Number(a.escalonado) || b.id - a.id);
    },
  });
}

/**
 * Registra uma ocorrência no setor atual e aplica deduplicação multi-setor (POST /api/ocorrencias).
 * @param {{ modulo: string, itemChave?: string, titulo: string, observacao?: string }} payload
 */
export async function registrarOcorrencia({ modulo, itemChave, titulo, observacao = '' }) {
  const cleanTitle = String(titulo || '').trim();
  if (!modulo) {
    throw new Error('Módulo operacional é obrigatório.');
  }
  if (!cleanTitle) {
    throw new Error('Informe o título ou item da ocorrência.');
  }

  const normalizedKey = itemChave ? normalizeItemKey(itemChave) : normalizeItemKey(cleanTitle);
  if (!normalizedKey) {
    throw new Error('Informe um título válido contendo letras ou números.');
  }
  const requestBody = {
    modulo,
    itemChave: normalizedKey,
    titulo: cleanTitle,
    observacao: String(observacao || '').trim(),
  };

  return apiRequest('/ocorrencias', {
    method: 'POST',
    body: JSON.stringify(requestBody),
    mockHandler: () => {
      const session = getActiveSession();
      const chamados = readMockChamados();

      const existing = chamados.find(
        (c) =>
          c.modulo === requestBody.modulo &&
          c.itemChave === requestBody.itemChave &&
          c.status !== 'RESOLVIDO',
      );

      if (existing) {
        existing.totalOcorrencias += 1;
        existing.contagemPorSetor = existing.contagemPorSetor || [];
        const sectorEntry = existing.contagemPorSetor.find(
          (entry) => entry.setor === session.setorNome,
        );

        if (sectorEntry) {
          sectorEntry.quantidade += 1;
        } else {
          existing.contagemPorSetor.push({ setor: session.setorNome, quantidade: 1 });
        }

        if (requestBody.observacao) {
          existing.observacoes = existing.observacoes || [];
          existing.observacoes.push(`${session.setorNome}: ${requestBody.observacao}`);
        }

        if (
          existing.modulo !== 'MELHORIAS_CONTINUAS' &&
          existing.contagemPorSetor.length >= 2
        ) {
          existing.nivelAtual = Math.max(existing.nivelAtual || 1, 2);
          existing.escalonado = true;
          if (existing.status === 'REPORTADO') {
            existing.status = 'EM_ACAO';
          }
        }

        writeMockChamados(chamados);
        return existing;
      }

      const nextId = chamados.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
      const slaPadrao = requestBody.modulo === 'SUPORTE_OPERACIONAL' ? 15 : 30;
      const created = {
        id: nextId,
        modulo: requestBody.modulo,
        itemChave: requestBody.itemChave,
        titulo: requestBody.titulo,
        status: 'REPORTADO',
        nivelAtual: 1,
        escalonado: false,
        totalOcorrencias: 1,
        slaRestanteMinutos: slaPadrao,
        contagemPorSetor: [{ setor: session.setorNome, quantidade: 1 }],
        observacoes: requestBody.observacao
          ? [`${session.setorNome}: ${requestBody.observacao}`]
          : [],
        ...(requestBody.modulo === 'MELHORIAS_CONTINUAS' ? { statusMelhoria: 'Em análise' } : {}),
        criadoEm: new Date().toISOString(),
      };

      chamados.unshift(created);
      writeMockChamados(chamados);
      return created;
    },
  });
}
