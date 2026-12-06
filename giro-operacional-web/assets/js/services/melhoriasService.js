import { getActiveSession, storage } from '../config/env.js';
import { apiRequest } from './apiClient.js';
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

/**
 * Verifica no armazenamento local se o colaborador ativo já apoiou a melhoria.
 * @param {number|string} chamadoId
 * @returns {boolean}
 */
export function usuarioJaApoiouLocal(chamadoId) {
  const session = getActiveSession();
  const registry = readVotesRegistry();
  const voters = registry[String(chamadoId)] || [];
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

  return apiRequest(`/melhorias/${chamadoId}/apoiar`, {
    method: 'POST',
    mockHandler: () => {
      const session = getActiveSession();
      const chamados = readMockChamados();
      const melhoria = chamados.find((item) => String(item.id) === String(chamadoId));

      if (!melhoria) {
        throw new Error('Melhoria não encontrada.');
      }

      const registry = readVotesRegistry();
      const key = String(chamadoId);
      const voters = registry[key] || [];

      if (voters.includes(session.usuarioId)) {
        throw new Error('Você já registrou apoio para esta melhoria.');
      }

      voters.push(session.usuarioId);
      registry[key] = voters;
      writeVotesRegistry(registry);

      melhoria.totalOcorrencias += 1;
      const sectorEntry = (melhoria.contagemPorSetor || []).find(
        (entry) => entry.setor === session.setorNome,
      );

      if (sectorEntry) {
        sectorEntry.quantidade += 1;
      } else {
        melhoria.contagemPorSetor = melhoria.contagemPorSetor || [];
        melhoria.contagemPorSetor.push({ setor: session.setorNome, quantidade: 1 });
      }

      writeMockChamados(chamados);
      return {
        ...melhoria,
        usuarioApoiou: true,
      };
    },
  });
}
