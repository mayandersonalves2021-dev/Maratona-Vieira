import { ENV, getActiveSession, getForceMock, storage, STORAGE_KEYS } from '../config/env.js';

export const DEFAULT_TIMEOUT_MS = 5000;

function hasHeaderCaseInsensitive(headers, name) {
  const target = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === target);
}

/**
 * Executa chamadas HTTP padronizadas para a API do Giro Operacional.
 * Quando a API está offline (ou excede o timeout) e `ENV.USE_MOCK_FALLBACK` está ativo,
 * executa `options.mockHandler` se fornecido.
 * @param {string} endpoint - Caminho relativo ao `ENV.API_BASE_URL` (ex.: '/ocorrencias').
 * @param {RequestInit & { mockHandler?: () => Promise<any>|any, timeoutMs?: number }} [options]
 * @returns {Promise<any>}
 */
export async function apiRequest(endpoint, options = {}) {
  const {
    mockHandler,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal: callerSignal,
    ...fetchOptions
  } = options;

  if (callerSignal?.aborted) {
    const abortError = new Error('Requisição cancelada.');
    abortError.name = 'AbortError';
    throw abortError;
  }

  const session = getActiveSession();
  const forceMock = getForceMock() || ENV.FORCE_MOCK;
  const shouldUseLocalDemo =
    session.hasBackendToken === false &&
    ENV.USE_MOCK_FALLBACK &&
    typeof mockHandler === 'function';

  if (forceMock) {
    if (typeof mockHandler !== 'function') {
      throw new Error(`Modo simulado ativo sem mockHandler para ${endpoint}`);
    }
    storage.setItem(STORAGE_KEYS.API_MODE, 'mock');
    return await mockHandler();
  }

  if (shouldUseLocalDemo) {
    storage.setItem(STORAGE_KEYS.API_MODE, 'mock');
    return await mockHandler();
  }

  const headers = {
    Authorization: `Bearer ${session.token}`,
    ...(fetchOptions.headers || {}),
  };

  if (fetchOptions.body !== undefined && !hasHeaderCaseInsensitive(headers, 'Content-Type')) {
    headers['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  let timedOut = false;
  let timeoutId;

  const onCallerAbort = () => {
    controller.abort(callerSignal.reason);
  };

  if (callerSignal) {
    callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }

  if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error(`Tempo limite de ${timeoutMs}ms excedido.`));
    }, timeoutMs);
  }

  let response;
  try {
    response = await fetch(`${ENV.API_BASE_URL}${endpoint}`, {
      ...fetchOptions,
      signal: controller.signal,
      headers,
    });
  } catch (networkError) {
    if (callerSignal?.aborted && !timedOut) {
      throw networkError;
    }
    if (ENV.USE_MOCK_FALLBACK && typeof mockHandler === 'function') {
      storage.setItem(STORAGE_KEYS.API_MODE, 'mock');
      return await mockHandler();
    }
    throw new Error(`Falha de conexão com a API: ${networkError.message}`);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }

  storage.setItem(STORAGE_KEYS.API_MODE, 'live');

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.mensagem || errorBody.message || `Erro HTTP ${response.status}`);
  }

  if (response.status === 204) {
    return null;
  }

  const rawBody = await response.text();
  if (!rawBody || !rawBody.trim()) {
    return null;
  }

  try {
    return JSON.parse(rawBody);
  } catch {
    throw new Error(`Resposta inválida (não JSON) recebida de ${endpoint}`);
  }
}

/**
 * Retorna o modo de comunicação observado ('live' ou 'mock').
 * @returns {'live'|'mock'}
 */
export function getApiMode() {
  if (getForceMock() || ENV.FORCE_MOCK) {
    return 'mock';
  }
  return storage.getItem(STORAGE_KEYS.API_MODE) === 'mock' ? 'mock' : 'live';
}
