const memoryStorage = new Map();

export const STORAGE_KEYS = Object.freeze({
  TOKEN: 'giro_token',
  PERFIL: 'giro_perfil',
  SETOR: 'giro_setor',
  USUARIO_ID: 'giro_usuario_id',
  USUARIO_NOME: 'giro_usuario_nome',
  FORCE_MOCK: 'giro_force_mock',
  API_MODE: 'giro_api_mode',
  MOCK_CHAMADOS: 'giro_mock_chamados',
  MOCK_VOTOS: 'giro_mock_votos',
  MOCK_RECEITA_PROTEGIDA: 'giro_mock_receita_protegida',
  JORNAL_PUBLICACOES: 'giro_jornal_publicacoes',
  JORNAL_LIDOS: 'giro_jornal_lidos',
  URGENCIA_SUPERVISOR: 'giro_urgencia_supervisor',
});

function withStorageFallback(localAction, memoryAction) {
  try {
    if (typeof localStorage !== 'undefined') {
      return localAction(localStorage);
    }
  } catch {
    // Ignora bloqueio de storage em modo privado e usa fallback em memória
  }
  return memoryAction();
}

/**
 * Wrapper seguro de armazenamento (usa localStorage no navegador e Map em memória fora dele).
 */
export const storage = {
  getItem(key) {
    return withStorageFallback(
      (ls) => ls.getItem(key),
      () => (memoryStorage.has(key) ? memoryStorage.get(key) : null),
    );
  },
  setItem(key, value) {
    const normalized = String(value);
    withStorageFallback(
      (ls) => {
        ls.setItem(key, normalized);
      },
      () => {
        memoryStorage.set(key, normalized);
      },
    );
  },
  removeItem(key) {
    withStorageFallback(
      (ls) => {
        ls.removeItem(key);
      },
      () => {
        memoryStorage.delete(key);
      },
    );
  },
};

export const DEMO_SECTORS = [
  {
    id: 1,
    nome: 'Padaria',
    codigoPdv: 'PDV-PAD-01',
    usuarioId: 1,
    usuarioNome: 'Ana Paula (Padaria)',
    perfil: 'COLABORADOR',
    token: 'token-colab-padaria',
    hasBackendToken: true,
  },
  {
    id: 2,
    nome: 'Frios',
    codigoPdv: 'PDV-FRI-02',
    usuarioId: 2,
    usuarioNome: 'Carlos Silva (Frios)',
    perfil: 'COLABORADOR',
    token: 'token-colab-frios',
    hasBackendToken: true,
  },
  {
    id: 3,
    nome: 'Açougue',
    codigoPdv: 'PDV-ACO-03',
    usuarioId: 103,
    usuarioNome: 'Equipe Açougue',
    perfil: 'COLABORADOR',
    token: 'token-demo-acougue',
    hasBackendToken: false,
  },
  {
    id: 4,
    nome: 'Caixas',
    codigoPdv: 'PDV-CXA-04',
    usuarioId: 3,
    usuarioNome: 'Mariana Costa (Caixas)',
    perfil: 'COLABORADOR',
    token: 'token-colab-caixas',
    hasBackendToken: true,
  },
  {
    id: 5,
    nome: 'Hortifruti',
    codigoPdv: 'PDV-HRT-05',
    usuarioId: 105,
    usuarioNome: 'Equipe Hortifruti',
    perfil: 'COLABORADOR',
    token: 'token-demo-hortifruti',
    hasBackendToken: false,
  },
  {
    id: 6,
    nome: 'Mercearia',
    codigoPdv: 'PDV-MER-06',
    usuarioId: 106,
    usuarioNome: 'Equipe Mercearia',
    perfil: 'COLABORADOR',
    token: 'token-demo-mercearia',
    hasBackendToken: false,
  },
  {
    id: 7,
    nome: 'Entrada',
    codigoPdv: 'PDV-ENT-07',
    usuarioId: 4,
    usuarioNome: 'Roberto Lima (Sup.)',
    perfil: 'SUPERVISOR',
    token: 'token-supervisor-loja',
    hasBackendToken: true,
  },
];

const STATIC_DEV_PORTS = new Set(['5500', '5501', '3000', '5173', '4173', '8000']);

function resolveDefaultApiBaseUrl() {
  if (typeof window !== 'undefined' && window.location) {
    const { protocol, origin, port } = window.location;
    if ((protocol === 'http:' || protocol === 'https:') && origin && !STATIC_DEV_PORTS.has(String(port || ''))) {
      return `${origin}/api`;
    }
  }
  return 'http://localhost:8080/api';
}

export const ENV = {
  API_BASE_URL: resolveDefaultApiBaseUrl(),
  USE_MOCK_FALLBACK: true,
  FORCE_MOCK: false,
};

/**
 * Indica se o modo demo offline forçado está ativo.
 * @returns {boolean}
 */
export function getForceMock() {
  return Boolean(ENV.FORCE_MOCK || storage.getItem(STORAGE_KEYS.FORCE_MOCK) === 'true');
}

/**
 * Ativa ou desativa o modo demo offline forçado no armazenamento local.
 * @param {boolean} enabled
 * @returns {boolean}
 */
export function setForceMock(enabled) {
  const normalized = Boolean(enabled);
  storage.setItem(STORAGE_KEYS.FORCE_MOCK, normalized ? 'true' : 'false');
  return getForceMock();
}

/**
 * Retorna a sessão ativa (token, perfil, usuário e setor do colaborador).
 */
export function getActiveSession() {
  const savedSector = storage.getItem(STORAGE_KEYS.SETOR) || DEMO_SECTORS[0].nome;
  const matchedSector = DEMO_SECTORS.find((s) => s.nome === savedSector);
  const sectorObj = matchedSector || DEMO_SECTORS[0];
  const token = storage.getItem(STORAGE_KEYS.TOKEN) || sectorObj.token;
  const perfil = storage.getItem(STORAGE_KEYS.PERFIL) || sectorObj.perfil;
  const rawUsuarioId = storage.getItem(STORAGE_KEYS.USUARIO_ID);
  const parsedUsuarioId = rawUsuarioId !== null && rawUsuarioId !== '' ? Number(rawUsuarioId) : NaN;
  const usuarioId = Number.isFinite(parsedUsuarioId) ? parsedUsuarioId : sectorObj.usuarioId;
  const tokenSector = DEMO_SECTORS.find((s) => s.token === token);
  const hasBackendToken = tokenSector ? tokenSector.hasBackendToken : true;

  return {
    token,
    perfil,
    setorId: sectorObj.id,
    setorNome: matchedSector ? matchedSector.nome : savedSector,
    usuarioId,
    usuarioNome: storage.getItem(STORAGE_KEYS.USUARIO_NOME) || sectorObj.usuarioNome,
    hasBackendToken,
  };
}

/**
 * Atualiza o setor ativo na sessão simulada, sobrescrevendo perfil e usuário sem vazar sessão anterior.
 * @param {string} sectorName
 */
export function setActiveSector(sectorName) {
  const sectorObj = DEMO_SECTORS.find((s) => s.nome === sectorName) || DEMO_SECTORS[0];
  storage.setItem(STORAGE_KEYS.SETOR, sectorObj.nome);
  storage.setItem(STORAGE_KEYS.TOKEN, sectorObj.token);
  storage.setItem(STORAGE_KEYS.USUARIO_ID, sectorObj.usuarioId);
  storage.setItem(STORAGE_KEYS.USUARIO_NOME, sectorObj.usuarioNome);
  storage.setItem(STORAGE_KEYS.PERFIL, sectorObj.perfil);
  return getActiveSession();
}

/**
 * Sincroniza dados reais de sessão retornados pelo endpoint /api/me.
 * @param {{ usuarioId?: number|string, nome?: string, perfil?: string, setor?: string|{ id?: number, nome?: string } }} [context]
 */
export function updateRemoteSessionContext({ usuarioId, nome, perfil, setor } = {}) {
  if (usuarioId !== undefined && usuarioId !== null && String(usuarioId).trim() !== '') {
    storage.setItem(STORAGE_KEYS.USUARIO_ID, usuarioId);
  }
  if (nome !== undefined && nome !== null && String(nome).trim() !== '') {
    storage.setItem(STORAGE_KEYS.USUARIO_NOME, String(nome).trim());
  }
  if (perfil !== undefined && perfil !== null && String(perfil).trim() !== '') {
    storage.setItem(STORAGE_KEYS.PERFIL, String(perfil).trim());
  }
  const setorNome = setor && typeof setor === 'object' ? setor.nome : setor;
  if (setorNome !== undefined && setorNome !== null && String(setorNome).trim() !== '') {
    storage.setItem(STORAGE_KEYS.SETOR, String(setorNome).trim());
  }
  return getActiveSession();
}
