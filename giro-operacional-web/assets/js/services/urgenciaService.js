import { getActiveSession, getForceMock, storage, STORAGE_KEYS } from '../config/env.js';
import { STATUS_CHAMADO, resolveNivelNumero } from '../utils/formatters.js';
import { getApiMode } from './apiClient.js';
import {
  readMockChamados,
  registrarOcorrencia,
  writeMockChamados,
} from './ocorrenciasService.js';

export const SUPERVISOR_URGENCIA_PERFIS = new Set(['SUPERVISOR']);
export const MAX_URGENCIA_MOTIVO_LENGTH = 300;

function normalizePerfil(perfil) {
  return String(perfil || '').trim().toUpperCase();
}

function normalizeChamadoId(chamadoId) {
  if (chamadoId === null || chamadoId === undefined || typeof chamadoId === 'boolean') {
    return '';
  }
  return String(chamadoId).trim();
}

function readRawUrgenciasMap() {
  const raw = storage.getItem(STORAGE_KEYS.URGENCIA_SUPERVISOR);
  if (!raw || !String(raw).trim()) {
    return {};
  }

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      storage.setItem(STORAGE_KEYS.URGENCIA_SUPERVISOR, '{}');
      return {};
    }
    return parsed;
  } catch {
    storage.setItem(STORAGE_KEYS.URGENCIA_SUPERVISOR, '{}');
    return {};
  }
}

function writeUrgenciasMap(map) {
  storage.setItem(STORAGE_KEYS.URGENCIA_SUPERVISOR, JSON.stringify(map));
}

/**
 * Indica se o perfil informado tem permissão para enviar urgência à Gerência (apenas SUPERVISOR).
 * @param {string} [perfil]
 * @returns {boolean}
 */
export function podeEnviarUrgencia(perfil = getActiveSession().perfil) {
  return SUPERVISOR_URGENCIA_PERFIS.has(normalizePerfil(perfil));
}

/**
 * Lê o mapa de urgências sinalizadas pela supervisão com auto-reparo em JSON inválido.
 * @returns {Record<string, { chamadoId: number|string, motivo: string, supervisorNome: string, supervisorId: number|string, criadoEm: string }>}
 */
export function listarUrgenciasMap() {
  const rawMap = readRawUrgenciasMap();
  const cloned = {};
  for (const [key, entry] of Object.entries(rawMap)) {
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      cloned[key] = { ...entry };
    }
  }
  return cloned;
}

/**
 * Retorna os metadados de urgência de um chamado específico ou `null`.
 * @param {number|string} chamadoId
 * @returns {{ chamadoId: number|string, motivo: string, supervisorNome: string, supervisorId: number|string, criadoEm: string }|null}
 */
export function obterUrgenciaChamado(chamadoId) {
  const cleanId = normalizeChamadoId(chamadoId);
  if (!cleanId) {
    return null;
  }
  const map = readRawUrgenciasMap();
  const entry = map[cleanId];
  return entry && typeof entry === 'object' && !Array.isArray(entry) ? { ...entry } : null;
}

/**
 * Indica se o chamado possui sinalização de urgência feita pela supervisão.
 * @param {number|string} chamadoId
 * @returns {boolean}
 */
export function isChamadoUrgenciaSupervisor(chamadoId) {
  return Boolean(obterUrgenciaChamado(chamadoId));
}

/**
 * Sinaliza urgência de um chamado para a Gerência (exclusivo do perfil SUPERVISOR).
 * @param {object} chamado
 * @param {{ motivo?: string }} [options]
 * @returns {Promise<{ chamado: object, urgencia: object }>}
 */
export async function marcarUrgenciaSupervisor(chamado, { motivo = '' } = {}) {
  const session = getActiveSession();
  if (!podeEnviarUrgencia(session.perfil)) {
    throw new Error('Apenas o perfil Supervisor pode sinalizar urgência para a Gerência.');
  }

  const cleanId = normalizeChamadoId(chamado?.id);
  if (!cleanId) {
    throw new Error('Identificador do chamado é obrigatório para sinalizar urgência.');
  }

  if (chamado.status === STATUS_CHAMADO.RESOLVIDO) {
    throw new Error('Chamados já resolvidos não podem receber sinalização de urgência.');
  }

  const cleanMotivo = String(motivo || '').trim();
  if (cleanMotivo.length > MAX_URGENCIA_MOTIVO_LENGTH) {
    throw new Error(
      `O motivo da urgência deve ter no máximo ${MAX_URGENCIA_MOTIVO_LENGTH} caracteres.`,
    );
  }

  const isMockMode = getApiMode() === 'mock' || getForceMock();
  let mockChamados = null;
  let mockFound = null;

  if (isMockMode) {
    mockChamados = readMockChamados();
    mockFound = mockChamados.find((item) => String(item.id) === cleanId) || null;
    if (mockFound && mockFound.status === STATUS_CHAMADO.RESOLVIDO) {
      throw new Error('Chamados já resolvidos não podem receber sinalização de urgência.');
    }
  }

  const urgencia = {
    chamadoId:
      typeof chamado.id === 'number' && Number.isFinite(chamado.id) ? chamado.id : cleanId,
    motivo: cleanMotivo,
    supervisorNome: session.usuarioNome,
    supervisorId: session.usuarioId,
    criadoEm: new Date().toISOString(),
  };

  const urgenciasMap = readRawUrgenciasMap();
  urgenciasMap[cleanId] = urgencia;
  writeUrgenciasMap(urgenciasMap);

  let updatedChamado = { ...chamado };

  if (isMockMode) {
    if (mockFound) {
      mockFound.nivelAtual = Math.max(resolveNivelNumero(mockFound.nivelAtual), 2);
      mockFound.escalonado = true;
      if (cleanMotivo) {
        mockFound.observacoes = Array.isArray(mockFound.observacoes)
          ? mockFound.observacoes
          : [];
        mockFound.observacoes.push(`[Urgência Supervisor] ${cleanMotivo}`);
      }
      writeMockChamados(mockChamados);
      updatedChamado = { ...mockFound };
    } else {
      updatedChamado = {
        ...chamado,
        nivelAtual: Math.max(resolveNivelNumero(chamado.nivelAtual), 2),
        escalonado: true,
        observacoes: cleanMotivo
          ? [
              ...(Array.isArray(chamado.observacoes) ? chamado.observacoes : []),
              `[Urgência Supervisor] ${cleanMotivo}`,
            ]
          : Array.isArray(chamado.observacoes)
            ? [...chamado.observacoes]
            : [],
      };
    }
  } else if (
    resolveNivelNumero(chamado.nivelAtual) < 2 &&
    chamado.modulo &&
    chamado.titulo
  ) {
    try {
      const reinforced = await registrarOcorrencia({
        modulo: chamado.modulo,
        itemChave: chamado.itemChave,
        titulo: chamado.titulo,
        observacao: cleanMotivo
          ? `[URGÊNCIA SUPERVISOR] ${cleanMotivo}`
          : '[URGÊNCIA SUPERVISOR] Sinalizado como prioritário para a Gerência.',
      });
      if (reinforced && typeof reinforced === 'object') {
        updatedChamado = { ...chamado, ...reinforced };
      }
    } catch {
      // Mantém o registro local de urgência sem quebrar o fluxo em caso de falha de rede/regra
    }
  }

  return {
    chamado: updatedChamado,
    urgencia: { ...urgencia },
  };
}
