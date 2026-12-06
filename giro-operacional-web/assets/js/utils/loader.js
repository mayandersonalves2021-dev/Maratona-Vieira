/**
 * Carrega um fragmento HTML de `partials/` e injeta no container informado.
 * @param {string|HTMLElement} target - Seletor CSS ou elemento DOM de destino.
 * @param {string} partialPath - Caminho relativo/absoluto do arquivo HTML parcial.
 * @returns {Promise<HTMLElement>}
 */
export async function loadPartial(target, partialPath) {
  const container = typeof target === 'string' ? document.querySelector(target) : target;

  if (!container) {
    throw new Error(`Container não encontrado para o parcial: ${partialPath}`);
  }

  const response = await fetch(partialPath, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`Falha ao carregar parcial "${partialPath}" (HTTP ${response.status})`);
  }

  container.innerHTML = await response.text();
  return container;
}

/**
 * Carrega múltiplos parciais em paralelo.
 * @param {Array<{target: string|HTMLElement, path: string}>} mappings
 * @returns {Promise<HTMLElement[]>}
 */
export async function loadPartials(mappings) {
  return Promise.all(mappings.map(({ target, path }) => loadPartial(target, path)));
}
