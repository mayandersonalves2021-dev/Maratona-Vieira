const memoryStorage = new Map();

/**
 * Wrapper seguro de armazenamento (usa localStorage no navegador e Map em memória fora dele).
 */
export const storage = {
  getItem(key) {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(key);
      }
    } catch {
      // Ignora bloqueio de storage em modo privado e usa fallback em memória
    }
    return memoryStorage.has(key) ? memoryStorage.get(key) : null;
  },
  setItem(key, value) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, String(value));
        return;
      }
    } catch {
      // Fallback em memória abaixo
    }
    memoryStorage.set(key, String(value));
  },
  removeItem(key) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(key);
        return;
      }
    } catch {
      // Fallback em memória abaixo
    }
    memoryStorage.delete(key);
  },
};

export const DEMO_SECTORS = [
  { id: 1, nome: 'Padaria', codigoPdv: 'PDV-PAD', token: 'token-colab-padaria', usuarioId: 101, usuarioNome: 'Ana Paula' },
  { id: 2, nome: 'Frios', codigoPdv: 'PDV-FRI', token: 'token-colab-frios', usuarioId: 102, usuarioNome: 'Carlos Silva' },
  { id: 3, nome: 'Caixas', codigoPdv: 'PDV-CXA', token: 'token-colab-caixas', usuarioId: 103, usuarioNome: 'Mariana Costa' },
  { id: 4, nome: 'Hortifruti', codigoPdv: 'PDV-HRT', token: 'token-colab-hortifruti', usuarioId: 104, usuarioNome: 'João Mendes' },
  { id: 5, nome: 'Entrada', codigoPdv: 'PDV-ENT', token: 'token-colab-entrada', usuarioId: 105, usuarioNome: 'Lucas Rocha' },
];

export const ENV = {
  API_BASE_URL: 'http://localhost:8080/api',
  DEFAULT_TOKEN: 'token-colab-padaria',
  USE_MOCK_FALLBACK: true,
  FORCE_MOCK: false,
};

/**
 * Retorna a sessão ativa (token, perfil e setor do colaborador).
 */
export function getActiveSession() {
  const savedSector = storage.getItem('giro_setor') || 'Padaria';
  const sectorObj = DEMO_SECTORS.find((s) => s.nome === savedSector) || DEMO_SECTORS[0];
  const token = storage.getItem('giro_token') || sectorObj.token || ENV.DEFAULT_TOKEN;
  const perfil = storage.getItem('giro_perfil') || 'COLABORADOR';

  return {
    token,
    perfil,
    setorId: sectorObj.id,
    setorNome: sectorObj.nome,
    usuarioId: sectorObj.usuarioId,
    usuarioNome: storage.getItem('giro_usuario_nome') || sectorObj.usuarioNome,
  };
}

/**
 * Atualiza o setor ativo na sessão simulada (usado na troca rápida da demo Padaria <-> Frios).
 * @param {string} sectorName
 */
export function setActiveSector(sectorName) {
  const sectorObj = DEMO_SECTORS.find((s) => s.nome === sectorName) || DEMO_SECTORS[0];
  storage.setItem('giro_setor', sectorObj.nome);
  storage.setItem('giro_token', sectorObj.token);
  storage.setItem('giro_usuario_nome', sectorObj.usuarioNome);
  if (!storage.getItem('giro_perfil')) {
    storage.setItem('giro_perfil', 'COLABORADOR');
  }
  return getActiveSession();
}
