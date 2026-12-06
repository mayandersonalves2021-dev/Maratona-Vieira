import { getActiveSession, storage, STORAGE_KEYS } from '../config/env.js';
import { MODULOS, STATUS_CHAMADO } from '../utils/formatters.js';
import { apiRequest, getApiMode } from './apiClient.js';
import {
  incrementSectorOccurrence,
  readMockChamados,
  writeMockChamados,
} from './ocorrenciasService.js';

export const MOCK_VOTOS_KEY = STORAGE_KEYS.MOCK_VOTOS;

function normalizeChamadoId(chamadoId) {
  if (chamadoId === null || chamadoId === undefined) return '';
  return String(chamadoId).trim();
}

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
  return `${mode}:${normalizeChamadoId(chamadoId)}`;
}

/**
 * Registra o voto local de um usuário para um chamado no modo informado ('live' ou 'mock').
 * @param {number|string} chamadoId
 * @param {number|string} usuarioId
 * @param {'live'|'mock'} [mode]
 */
export function registerLocalVote(chamadoId, usuarioId, mode = getApiMode()) {
  const cleanId = normalizeChamadoId(chamadoId);
  if (!cleanId || usuarioId === undefined || usuarioId === null) {
    return;
  }

  const normalizedUserId = String(usuarioId).trim();
  if (!normalizedUserId) {
    return;
  }

  const registry = readVotesRegistry();
  const key = buildVoteKey(cleanId, mode);
  const voters = Array.isArray(registry[key]) ? registry[key] : [];
  if (!voters.some((v) => String(v) === normalizedUserId)) {
    voters.push(normalizedUserId);
    registry[key] = voters;
    writeVotesRegistry(registry);
  }
}

/**
 * Verifica no armazenamento local se o colaborador já apoiou a melhoria no modo informado.
 * @param {number|string} chamadoId
 * @param {number|string} [usuarioId]
 * @param {'live'|'mock'} [mode]
 * @returns {boolean}
 */
export function usuarioJaApoiouLocal(chamadoId, usuarioId, mode = getApiMode()) {
  const cleanId = normalizeChamadoId(chamadoId);
  if (!cleanId) return false;

  const resolvedUserId =
    usuarioId !== undefined && usuarioId !== null ? usuarioId : getActiveSession().usuarioId;
  if (resolvedUserId === undefined || resolvedUserId === null) return false;

  const normalizedUserId = String(resolvedUserId).trim();
  if (!normalizedUserId) return false;

  const registry = readVotesRegistry();
  const voters = Array.isArray(registry[buildVoteKey(cleanId, mode)])
    ? registry[buildVoteKey(cleanId, mode)]
    : [];
  return voters.some((v) => String(v) === normalizedUserId);
}

/**
 * Registra apoio único do colaborador em uma melhoria (POST /api/melhorias/{id}/apoiar).
 * @param {number|string} chamadoId
 */
export async function apoiarMelhoria(chamadoId) {
  const cleanId = normalizeChamadoId(chamadoId);
  if (!cleanId) {
    throw new Error('Identificador da melhoria é obrigatório.');
  }

  const sessionSnapshot = getActiveSession();

  const result = await apiRequest(`/melhorias/${encodeURIComponent(cleanId)}/apoiar`, {
    method: 'POST',
    mockHandler: () => {
      const session = getActiveSession();
      const chamados = readMockChamados();
      const melhoria = chamados.find((item) => String(item.id) === cleanId);

      if (!melhoria) {
        throw new Error('Melhoria não encontrada.');
      }
      if (melhoria.modulo !== MODULOS.MELHORIAS_CONTINUAS) {
        throw new Error('Apenas itens do módulo Melhorias Contínuas podem receber apoio.');
      }
      if (melhoria.status === STATUS_CHAMADO.RESOLVIDO || melhoria.statusMelhoria === 'Recusada') {
        throw new Error('Esta melhoria não aceita novos apoios.');
      }

      const normalizedUserId = String(session.usuarioId).trim();
      const registry = readVotesRegistry();
      const voters = Array.isArray(registry[buildVoteKey(cleanId, 'mock')])
        ? registry[buildVoteKey(cleanId, 'mock')]
        : [];

      if (voters.some((v) => String(v) === normalizedUserId)) {
        throw new Error('Você já registrou apoio para esta melhoria.');
      }

      registerLocalVote(cleanId, normalizedUserId, 'mock');
      incrementSectorOccurrence(melhoria, session.setorNome);

      writeMockChamados(chamados);
      return {
        ...melhoria,
        usuarioApoiou: true,
      };
    },
  });

  if (getApiMode() === 'live') {
    registerLocalVote(cleanId, sessionSnapshot.usuarioId, 'live');
  }

  return result;
}
