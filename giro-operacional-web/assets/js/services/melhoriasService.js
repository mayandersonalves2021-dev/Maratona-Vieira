import { getActiveSession, storage } from '../config/env.js';
import { apiRequest, getApiMode } from './apiClient.js';
import { readMockChamados, writeMockChamados } from './ocorrenciasService.js';

export const MOCK_VOTOS_KEY = 'giro_mock_votos';

function readVotesRegistry() {
  const raw = storage.getItem(MOCK_VOTOS_KEY);
  if (!raw) return {};

  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeVotesRegistry(registry) {
  storage.setItem(MOCK_VOTOS_KEY, JSON.stringify(registry));
}

function buildVoteKey(chamadoId, mode = getApiMode()) {
  return `${mode}:${chamadoId}`;
}

function recordVote(chamadoId, usuarioId, mode) {
  const registry = readVotesRegistry();
  const key = buildVoteKey(chamadoId, mode);
  const voters = registry[key] || [];
  if (!voters.includes(usuarioId)) {
    voters.push(usuarioId);
    registry[key] = voters;
    writeVotesRegistry(registry);
  }
}

/**
 * Verifica no armazenamento local se o colaborador ativo já apoiou a melhoria no modo atual.
 * @param {number|string} chamadoId
 * @returns {boolean}
 */
export function usuarioJaApoiouLocal(chamadoId) {
  const session = getActiveSession();
  const registry = readVotesRegistry();
  const voters = registry[buildVoteKey(chamadoId)] || [];
  return voters.includes(session.usuarioId);
}

/**
 * Registra apoio único do colaborador em uma melhoria (POST /api/melhorias/{id}/apoiar).
 * @param {number|string} chamadoId
 */
export async function apoiarMelhoria(chamadoId) {
  if (!chamadoId) {
    throw new Error('Identificador da melhoria é obrigatório.');
  }

  const result = await apiRequest(`/melhorias/${chamadoId}/apoiar`, {
    method: 'POST',
    mockHandler: () => {
      const session = getActiveSession();
      const chamados = readMockChamados();
      const melhoria = chamados.find((item) => String(item.id) === String(chamadoId));

      if (!melhoria) {
        throw new Error('Melhoria não encontrada.');
      }
      if (melhoria.modulo !== 'MELHORIAS_CONTINUAS') {
        throw new Error('Apenas itens do módulo Melhorias Contínuas podem receber apoio.');
      }
      if (melhoria.status === 'RESOLVIDO') {
        throw new Error('Esta melhoria já foi concluída e não aceita novos apoios.');
      }

      const registry = readVotesRegistry();
      const voters = registry[buildVoteKey(chamadoId, 'mock')] || [];

      if (voters.includes(session.usuarioId)) {
        throw new Error('Você já registrou apoio para esta melhoria.');
      }

      recordVote(chamadoId, session.usuarioId, 'mock');

      melhoria.totalOcorrencias += 1;
      melhoria.contagemPorSetor = melhoria.contagemPorSetor || [];
      const sectorEntry = melhoria.contagemPorSetor.find(
        (entry) => entry.setor === session.setorNome,
      );

      if (sectorEntry) {
        sectorEntry.quantidade += 1;
      } else {
        melhoria.contagemPorSetor.push({ setor: session.setorNome, quantidade: 1 });
      }

      writeMockChamados(chamados);
      return {
        ...melhoria,
        usuarioApoiou: true,
      };
    },
  });

  if (getApiMode() === 'live') {
    const session = getActiveSession();
    recordVote(chamadoId, session.usuarioId, 'live');
  }

  return result;
}
