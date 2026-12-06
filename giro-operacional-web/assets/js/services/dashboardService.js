import { getActiveSession } from '../config/env.js';
import {
  MODULOS,
  STATUS_CHAMADO,
  isChamadoEscalonado,
} from '../utils/formatters.js';
import { apiRequest } from './apiClient.js';
import {
  buscarImpactoChamado,
  calcularImpactoLocal,
  calcularRoiMultiplicador,
  readReceitaProtegidaMes,
  roundCurrency,
} from './chamadosService.js';
import { readMockChamados } from './ocorrenciasService.js';
import { obterUrgenciaChamado } from './urgenciaService.js';

const EXECUTIVO_PERFIS = new Set(['GERENTE', 'DIRETOR']);
const VALID_MODULOS = new Set(Object.values(MODULOS));

function parseFiniteNumber(value) {
  if (
    value === null ||
    value === undefined ||
    typeof value === 'boolean' ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function firstValidCurrency(candidates, fallback) {
  for (const candidate of candidates) {
    const parsed = parseFiniteNumber(candidate);
    if (parsed !== null) {
      return roundCurrency(parsed);
    }
  }
  return roundCurrency(fallback);
}

function firstValidCount(candidates, fallback) {
  for (const candidate of candidates) {
    const parsed = parseFiniteNumber(candidate);
    if (parsed !== null && parsed >= 0) {
      return Math.floor(parsed);
    }
  }
  return fallback;
}

function createAbortError() {
  const error = new Error('Operação cancelada.');
  error.name = 'AbortError';
  return error;
}

function resolveUrgenciaFields(item) {
  const storedUrgencia = obterUrgenciaChamado(item?.id);
  const urgenciaInfo =
    storedUrgencia ||
    (item?.urgenciaInfo && typeof item.urgenciaInfo === 'object'
      ? { ...item.urgenciaInfo }
      : null);
  const urgenciaSupervisor = Boolean(urgenciaInfo || item?.urgenciaSupervisor);
  const escalonado =
    urgenciaSupervisor && item?.status !== STATUS_CHAMADO.RESOLVIDO
      ? true
      : isChamadoEscalonado(item);

  return {
    escalonado,
    urgenciaSupervisor,
    urgenciaInfo: urgenciaInfo || null,
  };
}

function sortDashboardChamados(chamados) {
  return [...chamados].sort((a, b) => {
    const aRes = a.status === STATUS_CHAMADO.RESOLVIDO ? 1 : 0;
    const bRes = b.status === STATUS_CHAMADO.RESOLVIDO ? 1 : 0;
    if (aRes !== bRes) return aRes - bRes;
    const aUrg = a.urgenciaSupervisor === true ? 1 : 0;
    const bUrg = b.urgenciaSupervisor === true ? 1 : 0;
    if (aUrg !== bUrg) return bUrg - aUrg;
    const aEsc = a.escalonado ? 1 : 0;
    const bEsc = b.escalonado ? 1 : 0;
    if (aEsc !== bEsc) return bEsc - aEsc;
    return (Number(b.perdaEstimadaReais) || 0) - (Number(a.perdaEstimadaReais) || 0);
  });
}

async function enrichDashboardChamado(chamado, { signal } = {}) {
  const item = chamado && typeof chamado === 'object' ? chamado : {};
  const urgenciaFields = resolveUrgenciaFields(item);
  const inlinePerda = parseFiniteNumber(item.perdaEstimadaReais);
  const inlineCusto = parseFiniteNumber(item.custoReposicaoRef);

  if (inlinePerda !== null && inlineCusto !== null) {
    const perdaEstimadaReais = roundCurrency(inlinePerda);
    const custoReposicaoRef = roundCurrency(inlineCusto);
    const rawRoi = parseFiniteNumber(item.roiMultiplicador ?? item.roi);
    const roiMultiplicador =
      rawRoi !== null && rawRoi >= 0
        ? Math.round(rawRoi * 10) / 10
        : calcularRoiMultiplicador(perdaEstimadaReais, custoReposicaoRef);

    return {
      ...item,
      custoReposicaoRef,
      perdaEstimadaReais,
      roi: roiMultiplicador,
      roiMultiplicador,
      ...urgenciaFields,
    };
  }

  let impacto = null;
  if (item.id !== null && item.id !== undefined && String(item.id).trim() !== '') {
    try {
      impacto = await buscarImpactoChamado(item.id, { signal });
    } catch (error) {
      if (error?.name === 'AbortError' || signal?.aborted) {
        throw error;
      }
      impacto = null;
    }
  }

  const resolvedImpacto = impacto || calcularImpactoLocal(item);
  return {
    ...item,
    custoReposicaoRef: resolvedImpacto.custoReposicaoRef,
    perdaEstimadaReais: resolvedImpacto.perdaEstimadaReais,
    roi: resolvedImpacto.roiMultiplicador,
    roiMultiplicador: resolvedImpacto.roiMultiplicador,
    ...urgenciaFields,
  };
}

/**
 * Normaliza tanto o contrato da spec quanto o DashboardExecutivoResponse real do Spring Boot
 * (`perdaAcumuladaReais`, `receitaProtegidaTotalReais`, `chamadosEscalados`, `chamadosCriticos`).
 * @param {object} raw
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function normalizeDashboardResponse(raw, { signal } = {}) {
  if (signal?.aborted) {
    throw createAbortError();
  }

  const source = raw && typeof raw === 'object' ? raw : {};
  const rawChamados = Array.isArray(source.chamados)
    ? source.chamados
    : Array.isArray(source.chamadosCriticos)
      ? source.chamadosCriticos
      : [];

  const enriched = await Promise.all(
    rawChamados.map((chamado) => enrichDashboardChamado(chamado, { signal })),
  );

  if (signal?.aborted) {
    throw createAbortError();
  }

  const chamadosOrdenados = sortDashboardChamados(enriched);
  const abertos = chamadosOrdenados.filter((c) => c.status !== STATUS_CHAMADO.RESOLVIDO);

  const perdaCalculada = abertos.reduce((acc, c) => acc + (Number(c.perdaEstimadaReais) || 0), 0);
  const custoCalculado = abertos.reduce((acc, c) => acc + (Number(c.custoReposicaoRef) || 0), 0);
  const escaladosCalculados = abertos.filter((c) => c.escalonado).length;

  return {
    perdaDiariaTotalReais: firstValidCurrency(
      [source.perdaDiariaTotalReais, source.perdaAcumuladaReais],
      perdaCalculada,
    ),
    custoResolucaoTotalReais: firstValidCurrency(
      [source.custoResolucaoTotalReais],
      custoCalculado,
    ),
    receitaProtegidaMesReais: firstValidCurrency(
      [source.receitaProtegidaMesReais, source.receitaProtegidaTotalReais],
      0,
    ),
    chamadosEscaladosCount: firstValidCount(
      [source.chamadosEscaladosCount, source.chamadosEscalados],
      escaladosCalculados,
    ),
    totalChamadosAbertos: firstValidCount([source.totalChamadosAbertos], abertos.length),
    totalChamadosResolvidos: firstValidCount(
      [source.totalChamadosResolvidos],
      chamadosOrdenados.length - abertos.length,
    ),
    rankingGargalosPorSetor: Array.isArray(source.rankingGargalosPorSetor)
      ? source.rankingGargalosPorSetor
      : [],
    chamados: chamadosOrdenados,
  };
}

/**
 * Carrega KPIs consolidados e chamados operacionais com termômetro Perda vs. Ganho (GET /api/dashboard/executivo).
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function buscarDashboardExecutivo({ signal } = {}) {
  const raw = await apiRequest('/dashboard/executivo', {
    method: 'GET',
    signal,
    mockHandler: () => {
      const session = getActiveSession();
      if (!EXECUTIVO_PERFIS.has(session.perfil)) {
        throw new Error('Acesso negado ao painel executivo.');
      }

      const chamados = readMockChamados();
      const visiveis = chamados.filter((item) => VALID_MODULOS.has(item.modulo));

      const enriquecidos = sortDashboardChamados(
        visiveis.map((chamado) => {
          const impacto = calcularImpactoLocal(chamado);
          const urgenciaFields = resolveUrgenciaFields(chamado);
          return {
            ...chamado,
            custoReposicaoRef: impacto.custoReposicaoRef,
            perdaEstimadaReais: impacto.perdaEstimadaReais,
            roi: impacto.roiMultiplicador,
            roiMultiplicador: impacto.roiMultiplicador,
            ...urgenciaFields,
          };
        }),
      );

      const abertos = enriquecidos.filter((c) => c.status !== STATUS_CHAMADO.RESOLVIDO);
      const perdaDiariaTotalReais = roundCurrency(
        abertos.reduce((acc, c) => acc + c.perdaEstimadaReais, 0),
      );
      const custoResolucaoTotalReais = roundCurrency(
        abertos.reduce((acc, c) => acc + c.custoReposicaoRef, 0),
      );
      const chamadosEscaladosCount = abertos.filter((c) => c.escalonado).length;

      return {
        perdaDiariaTotalReais,
        custoResolucaoTotalReais,
        receitaProtegidaMesReais: readReceitaProtegidaMes(),
        chamadosEscaladosCount,
        chamados: enriquecidos,
      };
    },
  });

  return normalizeDashboardResponse(raw, { signal });
}
