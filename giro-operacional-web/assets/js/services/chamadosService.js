import { getActiveSession, storage, STORAGE_KEYS } from '../config/env.js';
import {
  MODULOS,
  STATUS_CHAMADO,
  isChamadoEscalonado,
} from '../utils/formatters.js';
import { apiRequest } from './apiClient.js';
import { readMockChamados, writeMockChamados } from './ocorrenciasService.js';

const MOCK_RECEITA_PROTEGIDA_KEY = STORAGE_KEYS.MOCK_RECEITA_PROTEGIDA;
const RECEITA_PROTEGIDA_INICIAL = 3850.0;
const MIN_HORAS_JANELA = 1.0;
const MAX_HORAS_JANELA = 8.0;
const LIDERANCA_PERFIS = new Set(['SUPERVISOR', 'GERENTE', 'DIRETOR']);
const TRANSICAO_PERMITIDA_SET = new Set([STATUS_CHAMADO.EM_ACAO, STATUS_CHAMADO.RESOLVIDO]);
const MODULOS_COM_PERDA_PDV = new Set([
  MODULOS.LOGISTICA_INSUMOS,
  MODULOS.SUPORTE_OPERACIONAL,
]);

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

export function roundCurrency(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/**
 * Calcula o multiplicador de ROI (Perda / Custo) com 1 casa decimal.
 * @param {number|string|null|undefined} perdaEstimadaReais
 * @param {number|string|null|undefined} custoReposicaoRef
 * @returns {number}
 */
export function calcularRoiMultiplicador(perdaEstimadaReais, custoReposicaoRef) {
  const perda = Number(perdaEstimadaReais);
  const custo = Number(custoReposicaoRef);
  if (!Number.isFinite(perda) || !Number.isFinite(custo) || custo <= 0 || perda < 0) {
    return 0;
  }
  return Math.round((perda / custo) * 10) / 10;
}

/**
 * Normaliza o DTO ImpactoFinanceiroResponse do backend garantindo campos numéricos e ROI.
 * @param {object|null|undefined} raw
 * @returns {object}
 */
export function normalizeImpactoResponse(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const perdaEstimadaReais = roundCurrency(source.perdaEstimadaReais);
  const custoReposicaoRef = roundCurrency(source.custoReposicaoRef);
  const rawReceita = source.receitaProtegidaReais;
  const receitaProtegidaReais =
    rawReceita !== null &&
    rawReceita !== undefined &&
    rawReceita !== '' &&
    typeof rawReceita !== 'boolean' &&
    Number.isFinite(Number(rawReceita))
      ? roundCurrency(rawReceita)
      : roundCurrency(Math.max(0, perdaEstimadaReais - custoReposicaoRef));

  const rawRoi = source.roiMultiplicador ?? source.roi;
  const roiMultiplicador =
    rawRoi !== null &&
    rawRoi !== undefined &&
    rawRoi !== '' &&
    typeof rawRoi !== 'boolean' &&
    Number.isFinite(Number(rawRoi)) &&
    Number(rawRoi) >= 0
      ? Math.round(Number(rawRoi) * 10) / 10
      : calcularRoiMultiplicador(perdaEstimadaReais, custoReposicaoRef);

  return {
    ...source,
    perdaEstimadaReais,
    custoReposicaoRef,
    receitaProtegidaReais,
    roi: roiMultiplicador,
    roiMultiplicador,
  };
}

function normalizeId(chamadoId) {
  if (chamadoId === null || chamadoId === undefined || typeof chamadoId === 'boolean') {
    return '';
  }
  return String(chamadoId).trim();
}

function extractSetores(chamado) {
  if (Array.isArray(chamado?.contagemPorSetor)) return chamado.contagemPorSetor;
  if (Array.isArray(chamado?.setores)) return chamado.setores;
  return [];
}

function computeHorasEmAberto(chamado) {
  const horasCongeladas = chamado?.horasCongeladas;
  if (
    chamado?.status === STATUS_CHAMADO.RESOLVIDO &&
    horasCongeladas !== null &&
    horasCongeladas !== undefined &&
    typeof horasCongeladas !== 'boolean' &&
    (typeof horasCongeladas !== 'string' || horasCongeladas.trim() !== '')
  ) {
    const numericHoras = Number(horasCongeladas);
    if (Number.isFinite(numericHoras) && numericHoras > 0) {
      return numericHoras;
    }
  }
  const parsed = Date.parse(chamado?.criadoEm || '');
  if (!Number.isFinite(parsed)) {
    return MIN_HORAS_JANELA;
  }
  const diffMinutes = Math.max(0, Math.floor((Date.now() - parsed) / 60_000));
  const diffHours = Math.round((diffMinutes / 60) * 100) / 100;
  return Math.max(MIN_HORAS_JANELA, Math.min(diffHours, MAX_HORAS_JANELA));
}

/**
 * Lê e auto-repara a receita protegida acumulada no mês (modo fallback).
 * @returns {number}
 */
export function readReceitaProtegidaMes() {
  const raw = storage.getItem(MOCK_RECEITA_PROTEGIDA_KEY);
  if (raw === null || raw === '') {
    return RECEITA_PROTEGIDA_INICIAL;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    storage.setItem(MOCK_RECEITA_PROTEGIDA_KEY, String(RECEITA_PROTEGIDA_INICIAL));
    return RECEITA_PROTEGIDA_INICIAL;
  }
  return parsed;
}

function addReceitaProtegida(valorLiquido) {
  const atual = readReceitaProtegidaMes();
  const proximo = roundCurrency(atual + Math.max(0, Number(valorLiquido) || 0));
  storage.setItem(MOCK_RECEITA_PROTEGIDA_KEY, String(proximo));
  return proximo;
}

/**
 * Calcula Perda Estimada vs. Custo do Insumo e ROI de forma simétrica entre setores.
 * @param {object} chamado
 * @returns {{ perdaEstimadaReais: number, custoReposicaoRef: number, receitaProtegidaReais: number, roi: number, roiMultiplicador: number }}
 */
export function calcularImpactoLocal(chamado) {
  if (!MODULOS_COM_PERDA_PDV.has(chamado?.modulo)) {
    return {
      perdaEstimadaReais: 0,
      custoReposicaoRef: 0,
      receitaProtegidaReais: 0,
      roi: 0,
      roiMultiplicador: 0,
    };
  }

  const setores = extractSetores(chamado);
  const setoresUnicos = Array.from(
    new Set(setores.map((entry) => entry?.setor).filter(Boolean)),
  );
  if (setoresUnicos.length === 0) {
    setoresUnicos.push('Padaria');
  }

  const horas = computeHorasEmAberto(chamado);

  let perdaTotal = 0;
  let custoTotal = 0;
  for (const setorNome of setoresUnicos) {
    const metrica = METRICAS_PDV_SEED.get(setorNome) || DEFAULT_METRICA_SETOR;
    perdaTotal += metrica.vendaMediaHora * horas * metrica.fatorImpacto;
    custoTotal += metrica.custoInsumoRef;
  }

  const perdaEstimadaReais = roundCurrency(perdaTotal);
  const custoReposicaoRef = roundCurrency(custoTotal);
  const roiMultiplicador = calcularRoiMultiplicador(perdaEstimadaReais, custoReposicaoRef);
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
 * @param {{ novoStatus: string, observacaoResolucao?: string }} [payload]
 */
export async function atualizarStatusChamado(
  chamadoId,
  { novoStatus, observacaoResolucao = '' } = {},
) {
  const cleanId = normalizeId(chamadoId);
  if (!cleanId) {
    throw new Error('Identificador do chamado é obrigatório.');
  }
  if (!TRANSICAO_PERMITIDA_SET.has(novoStatus)) {
    throw new Error(`Transição de status inválida: ${novoStatus}`);
  }

  const body = {
    status: novoStatus,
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
      if (chamado.status === STATUS_CHAMADO.RESOLVIDO) {
        throw new Error('Este chamado já foi resolvido e não pode ser reaberto.');
      }

      if (novoStatus === STATUS_CHAMADO.RESOLVIDO) {
        chamado.horasCongeladas = computeHorasEmAberto(chamado);
      }

      chamado.status = novoStatus;

      if (body.observacaoResolucao) {
        chamado.observacoes = Array.isArray(chamado.observacoes) ? chamado.observacoes : [];
        chamado.observacoes.push(`${session.usuarioNome}: ${body.observacaoResolucao}`);
      }

      if (novoStatus === STATUS_CHAMADO.RESOLVIDO) {
        if (chamado.modulo === MODULOS.MELHORIAS_CONTINUAS) {
          chamado.statusMelhoria = 'Implementada';
        }
        const impacto = calcularImpactoLocal(chamado);
        chamado.slaRestanteMinutos = 0;
        chamado.escalonado = isChamadoEscalonado(chamado);
        addReceitaProtegida(impacto.receitaProtegidaReais);
      }

      writeMockChamados(chamados);
      return chamado;
    },
  });
}

/**
 * Consulta o impacto financeiro estimado de um chamado (GET /api/chamados/{id}/impacto).
 * @param {number|string} chamadoId
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function buscarImpactoChamado(chamadoId, { signal } = {}) {
  const cleanId = normalizeId(chamadoId);
  if (!cleanId) {
    throw new Error('Identificador do chamado é obrigatório.');
  }

  const response = await apiRequest(`/chamados/${encodeURIComponent(cleanId)}/impacto`, {
    method: 'GET',
    signal,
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

  return normalizeImpactoResponse(response);
}
