const partialCache = new Map();

function createAbortError() {
  const err = new Error('Carregamento de parcial cancelado.');
  err.name = 'AbortError';
  return err;
}

function isValidElement(target) {
  if (!target || typeof target !== 'object') return false;
  if (typeof HTMLElement !== 'undefined') {
    return target instanceof HTMLElement;
  }
  return 'innerHTML' in target;
}

/**
 * Limpa o cache em memória dos parciais carregados.
 */
export function clearPartialCache() {
  partialCache.clear();
}

/**
 * Carrega um fragmento HTML de `partials/` e injeta no container informado.
 * Suporta cancelamento via `AbortSignal` para evitar race conditions e cache em memória.
 * @param {string|HTMLElement} target - Seletor CSS ou elemento DOM de destino.
 * @param {string} partialPath - Caminho relativo/absoluto do arquivo HTML parcial.
 * @param {{ signal?: AbortSignal, useCache?: boolean }} [options]
 * @returns {Promise<HTMLElement>}
 */
export async function loadPartial(target, partialPath, options = {}) {
  const { signal, useCache = true } = options;

  if (signal?.aborted) {
    throw createAbortError();
  }

  const container = typeof target === 'string' ? document.querySelector(target) : target;
  if (!isValidElement(container)) {
    throw new Error(`Container inválido ou não encontrado para o parcial: ${partialPath}`);
  }

  if (useCache && partialCache.has(partialPath)) {
    if (signal?.aborted) {
      throw createAbortError();
    }
    container.innerHTML = partialCache.get(partialPath);
    return container;
  }

  const response = await fetch(partialPath, { cache: 'no-cache', signal });
  if (!response.ok) {
    throw new Error(`Falha ao carregar parcial "${partialPath}" (HTTP ${response.status})`);
  }

  const html = await response.text();
  if (signal?.aborted) {
    throw createAbortError();
  }

  if (useCache) {
    partialCache.set(partialPath, html);
  }

  container.innerHTML = html;
  return container;
}

/**
 * Carrega múltiplos parciais em paralelo.
 * @param {Array<{target: string|HTMLElement, path: string}>} mappings
 * @param {{ signal?: AbortSignal, useCache?: boolean }} [options]
 * @returns {Promise<HTMLElement[]>}
 */
export async function loadPartials(mappings, options = {}) {
  if (!Array.isArray(mappings)) {
    throw new TypeError('O parâmetro mappings deve ser um array.');
  }

  return Promise.all(mappings.map(({ target, path }) => loadPartial(target, path, options)));
}
