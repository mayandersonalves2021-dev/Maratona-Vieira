import { getActiveSession, storage } from '../config/env.js';
import {
  MODULOS,
  STATUS_CHAMADO,
  isChamadoEscalonado,
} from '../utils/formatters.js';
import { apiRequest } from './apiClient.js';
import { readMockChamados, writeMockChamados } from './ocorrenciasService.js';

const MOCK_RECEITA_PROTEGIDA_KEY = 'giro_mock_receita_protegida';
const RECEITA_PROTEGIDA_INICIAL = 42600.0;
const HORAS_JANELA_DIA_BASE = 2.86;
const LIDERANCA_PERFIS = new Set(['SUPERVISOR', 'GERENTE', 'DIRETOR']);
const VALID_STATUS_SET = new Set(Object.values(STATUS_CHAMADO));

/**
 * Espelho das métricas do PDV definidas em V3__seed_dados_iniciais_mvp.sql.
 */
export const METRICAS_PDV_SEED = new Map([
  ['Padaria', { vendaMediaHora: 1850.0, fatorImpacto: 0.35, custoInsumoRef: 120.0 }],
  ['Frios', { vendaMediaHora: 2100.0, fatorImpacto: 0.3, custoInsumoRef: 110.0 }],
  ['Açougue', { vendaMediaHora: 2600.0, fatorImpacto: 0.35, custoInsumoRef: 140.0 }],
  ['Caixas', { vendaMediaHora: 4500.0, fatorImpacto: 0.4, custoInsumoRef: 80.0 }],
  ['Hortifruti', { vendaMediaHora: 1650.0, fatorImpacto: 0.25, custoInsumoRef: 95.0 }],
  ['Mercearia', { vendaMediaHora: 2300.0, fatorImpacto: 0.2, custoInsumoRef: 75.0 }],
  ['Entrada', { vendaMediaHora: 1200.0, fatorImpacto: 0.15, custoInsumoRef: 50.0 }],
]);

const DEFAULT_METRICA_SETOR = { vendaMediaHora: 1850.0, fatorImpacto: 0.3, custoInsumoRef: 100.0 };

function roundCurrency(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function normalizeId(chamadoId) {
  if (chamadoId === null || chamadoId === undefined) return '';
  return String(chamadoId).trim();
}

function computeHorasEmAberto(criadoEm) {
  const parsed = Date.parse(criadoEm || '');
  if (!Number.isFinite(parsed)) {
    return HORAS_JANELA_DIA_BASE;
  }
  const diffHours = Math.max(0, (Date.now() - parsed) / 3_600_000);
  return Math.max(HORAS_JANELA_DIA_BASE, Math.min(diffHours, 12));
}

/**
 * Lê a receita protegida acumulada no mês (modo fallback).
 * @returns {number}
 */
export function readReceitaProtegidaMes() {
  const raw = storage.getItem(MOCK_RECEITA_PROTEGIDA_KEY);
  if (raw === null || raw === '') {
    storage.setItem(MOCK_RECEITA_PROTEGIDA_KEY, String(RECEITA_PROTEGIDA_INICIAL));
    return RECEITA_PROTEGIDA_INICIAL;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : RECEITA_PROTEGIDA_INICIAL;
}

function addReceitaProtegida(valor) {
  const atual = readReceitaProtegidaMes();
  const proximo = roundCurrency(atual + (Number(valor) || 0));
  storage.setItem(MOCK_RECEITA_PROTEGIDA_KEY, String(proximo));
  return proximo;
}

/**
 * Calcula Perda Estimada vs. Custo do Insumo e ROI com base em metricas_pdv_setor.
 * @param {object} chamado
 * @returns {{ perdaEstimadaReais: number, custoReposicaoRef: number, receitaProtegidaReais: number, roi: number, roiMultiplicador: number }}
 */
export function calcularImpactoLocal(chamado) {
  const setores = Array.isArray(chamado?.contagemPorSetor)
    ? chamado.contagemPorSetor
    : Array.isArray(chamado?.setores)
      ? chamado.setores
      : [];

  const horas = computeHorasEmAberto(chamado?.criadoEm);
  const setorPrincipal = setores[0]?.setor || 'Padaria';
  const metricaPrincipal = METRICAS_PDV_SEED.get(setorPrincipal) || DEFAULT_METRICA_SETOR;

  let perdaTotal = 0;
  if (setores.length <= 1) {
    perdaTotal = metricaPrincipal.vendaMediaHora * horas * metricaPrincipal.fatorImpacto;
  } else {
    perdaTotal = setores.reduce((acc, entry) => {
      const m = METRICAS_PDV_SEED.get(entry?.setor) || DEFAULT_METRICA_SETOR;
      return acc + m.vendaMediaHora * horas * m.fatorImpacto;
    }, 0);
  }

  // Suporte operacional tem impacto direto em fluxo de caixa; melhorias não computam perda de ruptura
  if (chamado?.modulo === MODULOS.MELHORIAS_CONTINUAS) {
    perdaTotal = 0;
  }

  const perdaEstimadaReais = roundCurrency(perdaTotal);
  const custoReposicaoRef = roundCurrency(metricaPrincipal.custoInsumoRef);
  const roiMultiplicador =
    custoReposicaoRef > 0 ? Math.round((perdaEstimadaReais / custoReposicaoRef) * 10) / 10 : 0;
  const receitaProtegidaReais = roundCurrency(Math.max(0, perdaEstimadaReais - custoReposicaoRef));

  return {
    perdaEstimadaReais,
    custoReposicaoRef,
    receitaProtegidaReais,
    roi: roiMultiplicador,
    roiMultiplicador,
  };
}

/**
 * Atualiza o status de um chamado agrupado (PATCH /api/chamados/{id}/status).
 * Permitido apenas para SUPERVISOR, GERENTE ou DIRETOR.
 * @param {number|string} chamadoId
 * @param {{ novoStatus: string, observacaoResolucao?: string }} payload
 */
export async function atualizarStatusChamado(chamadoId, { novoStatus, observacaoResolucao = '' }) {
  const cleanId = normalizeId(chamadoId);
  if (!cleanId) {
    throw new Error('Identificador do chamado é obrigatório.');
  }
  if (!VALID_STATUS_SET.has(novoStatus)) {
    throw new Error(`Status inválido: ${novoStatus}`);
  }

  const body = {
    novoStatus,
    observacaoResolucao: String(observacaoResolucao || '').trim(),
  };

  return apiRequest(`/chamados/${encodeURIComponent(cleanId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    mockHandler: () => {
      const session = getActiveSession();
      if (!LIDERANCA_PERFIS.has(session.perfil)) {
        throw new Error('Acesso negado: apenas liderança pode alterar o status do chamado.');
      }

      const chamados = readMockChamados();
      const chamado = chamados.find((item) => String(item.id) === cleanId);
      if (!chamado) {
        throw new Error('Chamado não encontrado.');
      }

      const statusAnterior = chamado.status;
      chamado.status = novoStatus;

      if (body.observacaoResolucao) {
        chamado.observacoes = chamado.observacoes || [];
        chamado.observacoes.push(`${session.usuarioNome}: ${body.observacaoResolucao}`);
      }

      if (novoStatus === STATUS_CHAMADO.RESOLVIDO) {
        chamado.slaRestanteMinutos = 0;
        chamado.escalonado = isChamadoEscalonado(chamado, { ignoreResolved: false });
        if (statusAnterior !== STATUS_CHAMADO.RESOLVIDO) {
          const impacto = calcularImpactoLocal(chamado);
          addReceitaProtegida(impacto.perdaEstimadaReais);
        }
      }

      writeMockChamados(chamados);
      return {
        ...chamado,
        receitaProtegidaMesReais: readReceitaProtegidaMes(),
      };
    },
  });
}

/**
 * Consulta o impacto financeiro estimado de um chamado (GET /api/chamados/{id}/impacto).
 * @param {number|string} chamadoId
 */
export async function buscarImpactoChamado(chamadoId) {
  const cleanId = normalizeId(chamadoId);
  if (!cleanId) {
    throw new Error('Identificador do chamado é obrigatório.');
  }

  return apiRequest(`/chamados/${encodeURIComponent(cleanId)}/impacto`, {
    method: 'GET',
    mockHandler: () => {
      const session = getActiveSession();
      if (!LIDERANCA_PERFIS.has(session.perfil)) {
        throw new Error('Acesso negado: apenas liderança pode consultar impacto financeiro.');
      }

      const chamados = readMockChamados();
      const chamado = chamados.find((item) => String(item.id) === cleanId);
      if (!chamado) {
        throw new Error('Chamado não encontrado.');
      }

      return calcularImpactoLocal(chamado);
    },
  });
}
