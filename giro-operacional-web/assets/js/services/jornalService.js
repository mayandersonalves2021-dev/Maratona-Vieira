import { getActiveSession, storage, STORAGE_KEYS } from '../config/env.js';

export const DEFAULT_JORNAL_TITULO = 'Sugestão atendida pela gestão';
export const MAX_JORNAL_TITULO_LENGTH = 120;
export const MAX_JORNAL_DESCRICAO_LENGTH = 500;
export const LIDERANCA_JORNAL_PERFIS = new Set(['SUPERVISOR', 'GERENTE', 'DIRETOR']);

const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024;
const SAFE_DATA_IMAGE_REGEX =
  /^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml|bmp|ico|x-icon)(;[a-z0-9.=+-]+)*,/i;
const SCHEME_PREFIX_REGEX = /^[a-z][a-z0-9+.-]*:/i;

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildJornalSvgDataUrl({
  badge,
  title,
  subtitle,
  footer,
  bgStart,
  bgEnd,
  accent,
}) {
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 420" role="img">',
    '<defs>',
    `<linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `<stop offset="0%" stop-color="${bgStart}"/>`,
    `<stop offset="100%" stop-color="${bgEnd}"/>`,
    '</linearGradient>',
    '</defs>',
    '<rect width="800" height="420" rx="24" fill="url(#bg)"/>',
    `<circle cx="710" cy="70" r="120" fill="${accent}" fill-opacity="0.16"/>`,
    `<circle cx="110" cy="370" r="140" fill="${accent}" fill-opacity="0.12"/>`,
    `<rect x="48" y="44" width="290" height="36" rx="18" fill="${accent}" fill-opacity="0.22"/>`,
    `<text x="68" y="67" fill="#ffffff" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="700" letter-spacing="0.4">${escapeXml(badge)}</text>`,
    `<text x="48" y="176" fill="#ffffff" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="38" font-weight="800">${escapeXml(title)}</text>`,
    `<text x="48" y="226" fill="#e2e8f0" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="22" font-weight="500">${escapeXml(subtitle)}</text>`,
    `<rect x="48" y="280" width="92" height="6" rx="3" fill="${accent}"/>`,
    `<text x="48" y="346" fill="#cbd5e1" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="18" font-weight="600">${escapeXml(footer)}</text>`,
    '</svg>',
  ].join('');

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Seed inicial do Jornal para demonstração do MVP (3 publicações vinculadas a demandas resolvidas).
 */
export const DEFAULT_MVP_JORNAIS = Object.freeze([
  Object.freeze({
    id: 'jornal-mvp-1',
    titulo: 'Reposição emergencial de tigelas descartáveis normalizada',
    descricao:
      'A falta de tigelas descartáveis reportada pelos setores de Padaria e Frios foi solucionada com compra emergencial entregue ainda no turno da tarde.\n\nAlém da reposição imediata, definimos um novo estoque mínimo de segurança e conferência diária no turno da tarde para evitar novas rupturas.',
    fotoDataUrl: buildJornalSvgDataUrl({
      badge: 'LOGÍSTICA & INSUMOS',
      title: 'Reposição de Embalagens',
      subtitle: 'Padaria & Frios • Estoque mínimo reforçado',
      footer: 'Giro Operacional • Ação concluída pela gestão',
      bgStart: '#0f2942',
      bgEnd: '#1d4f7a',
      accent: '#38bdf8',
    }),
    origem: Object.freeze({
      chamadoId: 101,
      titulo: 'Falta de tigela descartável',
      modulo: 'LOGISTICA_INSUMOS',
      setores: Object.freeze(['Padaria', 'Frios']),
      urgenciaSupervisor: false,
    }),
    autorId: 5,
    autorNome: 'Fernanda Souza (Ger.)',
    autorPerfil: 'GERENTE',
    criadoEm: '2026-12-05T19:15:00.000Z',
    atualizadoEm: null,
    atualizadoPor: null,
  }),
  Object.freeze({
    id: 'jornal-mvp-2',
    titulo: 'Kit fixo de reposição rápida implantado nos turnos',
    descricao:
      'A sugestão votada pela equipe nas Melhorias Contínuas foi acatada pela gestão e já está ativa na troca de turnos da Padaria e dos Frios.\n\nCada setor passa a contar com um kit fixo de reposição rápida de embalagens, reduzindo deslocamentos até o estoque central nos horários de pico.',
    fotoDataUrl: buildJornalSvgDataUrl({
      badge: 'MELHORIA IMPLEMENTADA',
      title: 'Kit de Turno Implantado',
      subtitle: 'Sugestão votada pela equipe • Padaria & Frios',
      footer: 'Giro Operacional • Melhoria contínua em operação',
      bgStart: '#0f3d2e',
      bgEnd: '#1b6b50',
      accent: '#34d399',
    }),
    origem: Object.freeze({
      chamadoId: 4,
      titulo: 'Kit fixo de reposição rápida de embalagens por turno',
      modulo: 'MELHORIAS_CONTINUAS',
      setores: Object.freeze(['Padaria', 'Frios']),
      urgenciaSupervisor: false,
    }),
    autorId: 4,
    autorNome: 'Roberto Lima (Sup.)',
    autorPerfil: 'SUPERVISOR',
    criadoEm: '2026-12-05T18:45:00.000Z',
    atualizadoEm: null,
    atualizadoPor: null,
  }),
  Object.freeze({
    id: 'jornal-mvp-3',
    titulo: 'Reforço de caixas rápidos ativado no pico das 17h',
    descricao:
      'Após a urgência sinalizada pela supervisão, a gestão ativou o protocolo de reforço operacional na frente de loja para os horários de maior movimento.\n\nOs caixas 04 e 05 passaram a abrir automaticamente no pico das 17h, reduzindo o tempo de fila e trazendo mais agilidade para Caixas e Entrada.',
    fotoDataUrl: buildJornalSvgDataUrl({
      badge: 'SUPORTE OPERACIONAL',
      title: 'Operação de Caixas',
      subtitle: 'Fluxo Normalizado • Caixas 04 e 05 no pico das 17h',
      footer: 'Giro Operacional • Urgência atendida pela gerência',
      bgStart: '#431407',
      bgEnd: '#9a3412',
      accent: '#fb923c',
    }),
    origem: Object.freeze({
      chamadoId: 2,
      titulo: 'Fila longa nos caixas rápidos',
      modulo: 'SUPORTE_OPERACIONAL',
      setores: Object.freeze(['Caixas', 'Entrada']),
      urgenciaSupervisor: true,
    }),
    autorId: 5,
    autorNome: 'Fernanda Souza (Ger.)',
    autorPerfil: 'GERENTE',
    criadoEm: '2026-12-05T17:50:00.000Z',
    atualizadoEm: null,
    atualizadoPor: null,
  }),
]);

function normalizeEntityId(value) {
  if (value === null || value === undefined || typeof value === 'boolean') {
    return '';
  }
  return String(value).trim();
}

function normalizePerfil(perfil) {
  return String(perfil || '').trim().toUpperCase();
}

function cloneDefaultJornais() {
  return JSON.parse(JSON.stringify(DEFAULT_MVP_JORNAIS));
}

function cloneJornal(item) {
  return {
    ...item,
    origem: item?.origem
      ? {
          ...item.origem,
          setores: Array.isArray(item.origem.setores) ? [...item.origem.setores] : [],
        }
      : null,
  };
}

function readJornalPublicacoes() {
  const raw = storage.getItem(STORAGE_KEYS.JORNAL_PUBLICACOES);
  if (!raw || !String(raw).trim()) {
    const seeded = cloneDefaultJornais();
    storage.setItem(STORAGE_KEYS.JORNAL_PUBLICACOES, JSON.stringify(seeded));
    return seeded;
  }

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      const seeded = cloneDefaultJornais();
      storage.setItem(STORAGE_KEYS.JORNAL_PUBLICACOES, JSON.stringify(seeded));
      return seeded;
    }
    return parsed.filter((item) => item && typeof item === 'object');
  } catch {
    const seeded = cloneDefaultJornais();
    storage.setItem(STORAGE_KEYS.JORNAL_PUBLICACOES, JSON.stringify(seeded));
    return seeded;
  }
}

function writeJornalPublicacoes(publicacoes) {
  storage.setItem(STORAGE_KEYS.JORNAL_PUBLICACOES, JSON.stringify(publicacoes));
}

function readLidosMap() {
  const raw = storage.getItem(STORAGE_KEYS.JORNAL_LIDOS);
  if (!raw || !String(raw).trim()) {
    return {};
  }

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      storage.setItem(STORAGE_KEYS.JORNAL_LIDOS, '{}');
      return {};
    }
    return parsed;
  } catch {
    storage.setItem(STORAGE_KEYS.JORNAL_LIDOS, '{}');
    return {};
  }
}

function writeLidosMap(lidosMap) {
  storage.setItem(STORAGE_KEYS.JORNAL_LIDOS, JSON.stringify(lidosMap));
}

function resolveTargetUsuarioId(usuarioId) {
  if (usuarioId !== undefined && usuarioId !== null) {
    return normalizeEntityId(usuarioId);
  }
  return normalizeEntityId(getActiveSession().usuarioId);
}

function compareByCriadoEmDesc(a, b) {
  const timeA = Date.parse(a?.criadoEm || '');
  const timeB = Date.parse(b?.criadoEm || '');
  const safeA = Number.isFinite(timeA) ? timeA : 0;
  const safeB = Number.isFinite(timeB) ? timeB : 0;
  return safeB - safeA;
}

/**
 * Indica se o perfil informado pode criar e editar publicações no Jornal.
 * @param {string} [perfil]
 * @returns {boolean}
 */
export function podeGerenciarJornal(perfil = getActiveSession().perfil) {
  return LIDERANCA_JORNAL_PERFIS.has(normalizePerfil(perfil));
}

/**
 * Normaliza os metadados de origem de uma publicação do Jornal.
 * @param {object|null|undefined} origem
 * @returns {{ chamadoId: number|string|null, titulo: string, modulo: string, setores: string[], urgenciaSupervisor: boolean }|null}
 */
export function normalizeOrigemJornal(origem) {
  if (!origem || typeof origem !== 'object' || Array.isArray(origem)) {
    return null;
  }

  const rawId = origem.chamadoId;
  let chamadoId = null;
  if (rawId !== undefined && rawId !== null && typeof rawId !== 'boolean') {
    if (typeof rawId === 'number' && Number.isFinite(rawId)) {
      chamadoId = rawId;
    } else {
      const trimmedId = String(rawId).trim();
      if (trimmedId) {
        chamadoId = /^\d+$/.test(trimmedId) ? Number(trimmedId) : trimmedId;
      }
    }
  }

  const titulo = String(origem.titulo || '').trim();
  const modulo = String(origem.modulo || '').trim();

  const rawSetores = Array.isArray(origem.setores)
    ? origem.setores
    : Array.isArray(origem.contagemPorSetor)
      ? origem.contagemPorSetor
      : [];

  const setores = Array.from(
    new Set(
      rawSetores
        .map((entry) => (typeof entry === 'string' ? entry : entry?.setor || entry?.nome || ''))
        .map((setor) => String(setor || '').trim())
        .filter(Boolean),
    ),
  );

  const urgenciaSupervisor = Boolean(origem.urgenciaSupervisor);

  if (
    chamadoId === null &&
    !titulo &&
    !modulo &&
    setores.length === 0 &&
    !urgenciaSupervisor
  ) {
    return null;
  }

  return {
    chamadoId,
    titulo,
    modulo,
    setores,
    urgenciaSupervisor,
  };
}

/**
 * Valida URL ou data-URL de imagem para publicação no Jornal.
 * Aceita vazio, `data:image/*`, `http://`, `https://` ou caminho relativo seguro.
 * @param {string|null|undefined} url
 * @returns {string}
 */
export function validateSafeImageUrl(url) {
  const clean = String(url ?? '').trim();
  if (!clean) {
    return '';
  }

  if (/[\u0000-\u001F\u007F]/.test(clean)) {
    throw new Error('URL de imagem inválida.');
  }

  const lower = clean.toLowerCase();

  if (lower.startsWith('data:')) {
    if (!SAFE_DATA_IMAGE_REGEX.test(clean)) {
      throw new Error(
        'Formato de imagem inválido. Utilize uma imagem PNG, JPG, WebP, GIF ou SVG.',
      );
    }
    if (lower.startsWith('data:image/svg+xml')) {
      let decoded = clean;
      try {
        decoded = decodeURIComponent(clean);
      } catch {
        // Mantém verificação sobre o texto original caso não seja URI-encoded
      }
      if (/<script\b/i.test(decoded) || /\bon[a-z]+\s*=/i.test(decoded)) {
        throw new Error('Imagem SVG contém conteúdo não permitido.');
      }
    }
    return clean;
  }

  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    try {
      const parsed = new URL(clean);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Protocolo de imagem não permitido.');
      }
      return clean;
    } catch {
      throw new Error('URL de imagem inválida. Informe um endereço HTTP/HTTPS válido.');
    }
  }

  if (clean.startsWith('//') || clean.includes('\\')) {
    throw new Error('URL de imagem inválida ou não permitida.');
  }

  if (SCHEME_PREFIX_REGEX.test(clean)) {
    throw new Error('Esquema de URL não permitido para imagem.');
  }

  return clean;
}

/**
 * Verifica se um jornal já foi lido por um determinado usuário.
 * @param {string|number} jornalId
 * @param {string|number} [usuarioId]
 * @returns {boolean}
 */
export function isJornalLido(jornalId, usuarioId = getActiveSession().usuarioId) {
  const cleanJornalId = normalizeEntityId(jornalId);
  const cleanUserId = resolveTargetUsuarioId(usuarioId);
  if (!cleanJornalId || !cleanUserId) {
    return false;
  }

  const lidosMap = readLidosMap();
  const userReadList = Array.isArray(lidosMap[cleanUserId]) ? lidosMap[cleanUserId] : [];
  return userReadList.some((id) => String(id) === cleanJornalId);
}

/**
 * Marca uma publicação do Jornal como lida para o usuário informado.
 * @param {string|number} jornalId
 * @param {string|number} [usuarioId]
 * @returns {boolean}
 */
export function marcarJornalComoLido(jornalId, usuarioId = getActiveSession().usuarioId) {
  const cleanJornalId = normalizeEntityId(jornalId);
  const cleanUserId = resolveTargetUsuarioId(usuarioId);
  if (!cleanJornalId || !cleanUserId) {
    return false;
  }

  const lidosMap = readLidosMap();
  const userReadList = Array.isArray(lidosMap[cleanUserId])
    ? lidosMap[cleanUserId].map((id) => String(id))
    : [];

  if (!userReadList.includes(cleanJornalId)) {
    userReadList.push(cleanJornalId);
    lidosMap[cleanUserId] = userReadList;
    writeLidosMap(lidosMap);
  }

  return true;
}

/**
 * Lista todas as publicações do Jornal ordenadas da mais recente para a mais antiga,
 * enriquecidas com o sinalizador `lido` para o usuário informado.
 * @param {{ usuarioId?: string|number }} [options]
 * @returns {Array<object>}
 */
export function listarJornais({ usuarioId } = {}) {
  const targetUserId = resolveTargetUsuarioId(usuarioId);
  const publicacoes = readJornalPublicacoes();
  const lidosMap = readLidosMap();
  const readSet = new Set(
    Array.isArray(lidosMap[targetUserId])
      ? lidosMap[targetUserId].map((id) => String(id))
      : [],
  );

  return publicacoes
    .map((item) => ({
      ...cloneJornal(item),
      lido: Boolean(targetUserId && readSet.has(String(item.id))),
    }))
    .sort(compareByCriadoEmDesc);
}

/**
 * Busca uma publicação específica do Jornal pelo ID, enriquecida com `lido`.
 * @param {string|number} jornalId
 * @param {{ usuarioId?: string|number }} [options]
 * @returns {object|null}
 */
export function obterJornalPorId(jornalId, { usuarioId } = {}) {
  const cleanJornalId = normalizeEntityId(jornalId);
  if (!cleanJornalId) {
    return null;
  }

  const publicacoes = listarJornais({ usuarioId });
  return publicacoes.find((item) => String(item.id) === cleanJornalId) || null;
}

/**
 * Conta quantas publicações do Jornal ainda não foram lidas pelo usuário informado.
 * @param {string|number} [usuarioId]
 * @returns {number}
 */
export function contarJornaisNaoLidos(usuarioId = getActiveSession().usuarioId) {
  return listarJornais({ usuarioId }).filter((item) => !item.lido).length;
}

/**
 * Cria uma nova publicação no Jornal (restrito a SUPERVISOR, GERENTE e DIRETOR).
 * @param {{ titulo?: string, descricao?: string, fotoDataUrl?: string, origem?: object|null }} [payload]
 * @returns {object}
 */
export function criarJornal({
  titulo = '',
  descricao = '',
  fotoDataUrl = '',
  origem = null,
} = {}) {
  const session = getActiveSession();
  if (!podeGerenciarJornal(session.perfil)) {
    throw new Error('Apenas supervisão e gerência podem publicar no Jornal.');
  }

  const cleanTitulo = String(titulo || '').trim() || DEFAULT_JORNAL_TITULO;
  if (cleanTitulo.length > MAX_JORNAL_TITULO_LENGTH) {
    throw new Error(`O título deve ter no máximo ${MAX_JORNAL_TITULO_LENGTH} caracteres.`);
  }

  const cleanDescricao = String(descricao || '').trim();
  if (cleanDescricao.length > MAX_JORNAL_DESCRICAO_LENGTH) {
    throw new Error(
      `A descrição deve ter no máximo ${MAX_JORNAL_DESCRICAO_LENGTH} caracteres.`,
    );
  }

  const cleanFoto = validateSafeImageUrl(fotoDataUrl);
  const normalizedOrigem = normalizeOrigemJornal(origem);

  const created = {
    id: `jornal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    titulo: cleanTitulo,
    descricao: cleanDescricao,
    fotoDataUrl: cleanFoto,
    origem: normalizedOrigem,
    autorId: session.usuarioId,
    autorNome: session.usuarioNome,
    autorPerfil: normalizePerfil(session.perfil),
    criadoEm: new Date().toISOString(),
    atualizadoEm: null,
    atualizadoPor: null,
  };

  const publicacoes = readJornalPublicacoes();
  publicacoes.unshift(created);
  writeJornalPublicacoes(publicacoes);
  marcarJornalComoLido(created.id, session.usuarioId);

  return {
    ...cloneJornal(created),
    lido: true,
  };
}

/**
 * Edita uma publicação existente do Jornal (restrito a SUPERVISOR, GERENTE e DIRETOR).
 * @param {string|number} jornalId
 * @param {{ titulo?: string, descricao?: string, fotoDataUrl?: string, origem?: object|null }} [updates]
 * @returns {object}
 */
export function editarJornal(
  jornalId,
  { titulo, descricao, fotoDataUrl, origem } = {},
) {
  const session = getActiveSession();
  if (!podeGerenciarJornal(session.perfil)) {
    throw new Error('Apenas supervisão e gerência podem editar publicações do Jornal.');
  }

  const cleanJornalId = normalizeEntityId(jornalId);
  if (!cleanJornalId) {
    throw new Error('Identificador da publicação do Jornal é obrigatório.');
  }

  const publicacoes = readJornalPublicacoes();
  const target = publicacoes.find((item) => String(item.id) === cleanJornalId);
  if (!target) {
    throw new Error('Publicação do Jornal não encontrada.');
  }

  if (titulo !== undefined) {
    const cleanTitulo = String(titulo || '').trim() || DEFAULT_JORNAL_TITULO;
    if (cleanTitulo.length > MAX_JORNAL_TITULO_LENGTH) {
      throw new Error(`O título deve ter no máximo ${MAX_JORNAL_TITULO_LENGTH} caracteres.`);
    }
    target.titulo = cleanTitulo;
  }

  if (descricao !== undefined) {
    const cleanDescricao = String(descricao || '').trim();
    if (cleanDescricao.length > MAX_JORNAL_DESCRICAO_LENGTH) {
      throw new Error(
        `A descrição deve ter no máximo ${MAX_JORNAL_DESCRICAO_LENGTH} caracteres.`,
      );
    }
    target.descricao = cleanDescricao;
  }

  if (fotoDataUrl !== undefined) {
    target.fotoDataUrl = validateSafeImageUrl(fotoDataUrl);
  }

  if (origem !== undefined) {
    target.origem = normalizeOrigemJornal(origem);
  }

  target.atualizadoEm = new Date().toISOString();
  target.atualizadoPor = session.usuarioNome;

  writeJornalPublicacoes(publicacoes);

  return {
    ...cloneJornal(target),
    lido: isJornalLido(target.id, session.usuarioId),
  };
}

/**
 * Lê um arquivo de imagem (File/Blob) e o redimensiona/comprime em canvas no navegador.
 * @param {File|Blob} file
 * @param {{ maxWidth?: number, quality?: number }} [options]
 * @returns {Promise<string>}
 */
export function comprimirImagemArquivo(file, { maxWidth = 900, quality = 0.75 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || typeof file !== 'object') {
      reject(new Error('Selecione um arquivo de imagem válido.'));
      return;
    }

    const mimeType = typeof file.type === 'string' ? file.type.trim().toLowerCase() : '';
    if (!mimeType.startsWith('image/')) {
      reject(new Error('Arquivo inválido. Selecione uma imagem (JPG, PNG, WebP ou GIF).'));
      return;
    }

    if (typeof file.size === 'number' && file.size > MAX_IMAGE_FILE_BYTES) {
      reject(new Error('A imagem excede o limite de 5 MB.'));
      return;
    }

    if (typeof FileReader === 'undefined') {
      reject(new Error('Leitura de imagem não suportada neste ambiente.'));
      return;
    }

    const reader = new FileReader();

    reader.onerror = () => {
      reject(new Error('Não foi possível ler o arquivo de imagem.'));
    };

    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      let safeRawDataUrl;
      try {
        safeRawDataUrl = validateSafeImageUrl(rawDataUrl);
      } catch (err) {
        reject(err);
        return;
      }

      if (
        mimeType === 'image/svg+xml' ||
        typeof document === 'undefined' ||
        typeof Image === 'undefined'
      ) {
        resolve(safeRawDataUrl);
        return;
      }

      const img = new Image();

      img.onerror = () => {
        reject(new Error('Não foi possível processar a imagem selecionada.'));
      };

      img.onload = () => {
        try {
          const safeMaxWidth = Number.isFinite(Number(maxWidth)) && Number(maxWidth) > 0
            ? Number(maxWidth)
            : 900;
          const safeQuality = Number.isFinite(Number(quality))
            ? Math.min(1, Math.max(0.1, Number(quality)))
            : 0.75;

          const naturalWidth = img.naturalWidth || img.width || safeMaxWidth;
          const naturalHeight = img.naturalHeight || img.height || safeMaxWidth;
          const scale = naturalWidth > safeMaxWidth ? safeMaxWidth / naturalWidth : 1;
          const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
          const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

          const canvas = document.createElement('canvas');
          canvas.width = targetWidth;
          canvas.height = targetHeight;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(safeRawDataUrl);
            return;
          }

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetWidth, targetHeight);
          ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

          const compressed = canvas.toDataURL('image/jpeg', safeQuality);
          resolve(validateSafeImageUrl(compressed));
        } catch {
          resolve(safeRawDataUrl);
        }
      };

      img.src = safeRawDataUrl;
    };

    reader.readAsDataURL(file);
  });
}
