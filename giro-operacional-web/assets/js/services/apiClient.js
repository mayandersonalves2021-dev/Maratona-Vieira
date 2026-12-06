import { ENV, storage } from '../config/env.js';

/**
 * Executa chamadas HTTP padronizadas para a API do Giro Operacional.
 * Quando a API está offline e `ENV.USE_MOCK_FALLBACK` está ativo, executa `options.mockHandler` se fornecido.
 * @param {string} endpoint - Caminho relativo ao `ENV.API_BASE_URL` (ex.: '/ocorrencias').
 * @param {RequestInit & { mockHandler?: () => Promise<any>|any }} [options]
 * @returns {Promise<any>}
 */
export async function apiRequest(endpoint, options = {}) {
  const { mockHandler, ...fetchOptions } = options;
  const token = storage.getItem('giro_token') || ENV.DEFAULT_TOKEN;
  const forceMock = ENV.FORCE_MOCK || storage.getItem('giro_force_mock') === 'true';

  if (forceMock && typeof mockHandler === 'function') {
    storage.setItem('giro_api_mode', 'mock');
    return await mockHandler();
  }

  let response;
  try {
    response = await fetch(`${ENV.API_BASE_URL}${endpoint}`, {
      ...fetchOptions,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(fetchOptions.headers || {}),
      },
    });
  } catch (networkError) {
    if (ENV.USE_MOCK_FALLBACK && typeof mockHandler === 'function') {
      storage.setItem('giro_api_mode', 'mock');
      return await mockHandler();
    }
    throw new Error(`Falha de conexão com a API: ${networkError.message}`);
  }

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.mensagem || errorBody.message || `Erro HTTP ${response.status}`);
  }

  storage.setItem('giro_api_mode', 'live');
  return response.status === 204 ? null : response.json();
}

/**
 * Retorna o modo de comunicação observado na última requisição ('live' ou 'mock').
 * @returns {'live'|'mock'}
 */
export function getApiMode() {
  return storage.getItem('giro_api_mode') === 'mock' ? 'mock' : 'live';
}
