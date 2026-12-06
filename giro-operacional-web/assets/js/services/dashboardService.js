import { getActiveSession } from '../config/env.js';
import {
  MODULOS,
  STATUS_CHAMADO,
  isChamadoEscalonado,
} from '../utils/formatters.js';
import { apiRequest } from './apiClient.js';
import {
  calcularImpactoLocal,
  readReceitaProtegidaMes,
  roundCurrency,
} from './chamadosService.js';
import { readMockChamados } from './ocorrenciasService.js';

const EXECUTIVO_PERFIS = new Set(['GERENTE', 'DIRETOR']);
const MODULOS_OPERACIONAIS = new Set([
  MODULOS.LOGISTICA_INSUMOS,
  MODULOS.SUPORTE_OPERACIONAL,
]);

/**
 * Carrega KPIs consolidados e chamados operacionais com termômetro Perda vs. Ganho (GET /api/dashboard/executivo).
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function buscarDashboardExecutivo({ signal } = {}) {
  return apiRequest('/dashboard/executivo', {
    method: 'GET',
    signal,
    mockHandler: () => {
      const session = getActiveSession();
      if (!EXECUTIVO_PERFIS.has(session.perfil)) {
        throw new Error('Acesso negado ao painel executivo.');
      }

      const chamados = readMockChamados();
      const operacionais = chamados.filter((item) => MODULOS_OPERACIONAIS.has(item.modulo));

      const enriquecidos = operacionais
        .map((chamado) => {
          const impacto = calcularImpactoLocal(chamado);
          return {
            ...chamado,
            custoReposicaoRef: impacto.custoReposicaoRef,
            perdaEstimadaReais: impacto.perdaEstimadaReais,
            roiMultiplicador: impacto.roiMultiplicador,
            escalonado: isChamadoEscalonado(chamado),
          };
        })
        .sort((a, b) => {
          const aRes = a.status === STATUS_CHAMADO.RESOLVIDO ? 1 : 0;
          const bRes = b.status === STATUS_CHAMADO.RESOLVIDO ? 1 : 0;
          if (aRes !== bRes) return aRes - bRes;
          const aEsc = a.escalonado ? 1 : 0;
          const bEsc = b.escalonado ? 1 : 0;
          if (aEsc !== bEsc) return bEsc - aEsc;
          return b.perdaEstimadaReais - a.perdaEstimadaReais;
        });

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
}
