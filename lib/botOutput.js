// Regles communes aux bots (importable cote serveur ET navigateur) :
// types d'entree / de sortie, validation du nom, de la commande, de l'entree
// envoyee au bot et de la sortie qu'il renvoie, liste des lecteurs integrables.

export const BOT_INPUT_TYPES = ['text', 'url', 'number'];
export const BOT_OUTPUT_TYPES = ['text', 'image', 'audio', 'video', 'embed'];

// Sorties qui peuvent etre jouees ensemble dans un salon vocal.
export const SHAREABLE_OUTPUT_TYPES = ['embed', 'audio', 'video'];

export const BOT_LIMITS = {
  nameMin: 2,
  nameMax: 40,
  commandMin: 2,
  commandMax: 24,
  descriptionMin: 10,
  descriptionMax: 500,
  codeMax: 20000,
  inputTextMax: 500,
  outputTextMax: 2000,
  outputUrlMax: 2000,
  titleMax: 120,
  botsPerUser: 10
};

// Commandes qui ne peuvent pas etre prises par un bot.
export const RESERVED_COMMANDS = ['help', 'bots', 'bot', 'me', 'everyone', 'here', 'admin', 'mod', 'nick', 'kick', 'ban', 'mute', 'leave'];

export const COMMAND_PATTERN = /^[a-z][a-z0-9_-]{1,23}$/;

export function normalizeCommand(value) {
  return (value || '').toString().trim().replace(/^\//, '').toLowerCase();
}

// Code propose par defaut dans l'editeur (YouTube : lien -> lien integrable).
export const BOT_CODE_TEMPLATE = `// Fonction appelee a chaque commande. Elle recoit :
//   input : ce que l'utilisateur a tape apres la commande (texte, lien ou nombre)
//   ctx   : { user: { id, firstName }, guild: { id, name }, command }
// Elle renvoie le resultat, du type choisi comme "sortie" du bot :
//   texte -> une chaine ; image / audio / video / lecteur integre -> un lien https.
// Disponible : fetch(url), sleep(ms), console.log(...), JSON, Math, Date, RegExp...
async function run(input, ctx) {
  const match = String(input).match(/(?:v=|youtu\\.be\\/|shorts\\/)([\\w-]{11})/);
  if (!match) throw new Error('Lien YouTube invalide');
  return 'https://www.youtube.com/embed/' + match[1];
}
`;

const MAX_URL_LENGTH = BOT_LIMITS.outputUrlMax;

export function isHttpsUrl(value) {
  if (typeof value !== 'string' || value.length > MAX_URL_LENGTH) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch (error) {
    return false;
  }
}

// ---------------------------------------------------------------------
// Lecteurs integrables (iframe) : liste blanche stricte.
// ---------------------------------------------------------------------

const YOUTUBE_ID = /^[\w-]{11}$/;

// Transforme les liens YouTube "normaux" (watch, youtu.be, shorts) en lien
// integrable ; renvoie l'URL inchangee pour les autres.
export function normalizeEmbedUrl(value) {
  if (!isHttpsUrl(value)) return value;
  const url = new URL(value);
  const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else if (url.pathname.startsWith('/shorts/') || url.pathname.startsWith('/live/')) id = url.pathname.split('/')[2];
  }
  if (id && YOUTUBE_ID.test(id)) return `https://www.youtube.com/embed/${id}`;
  return value;
}

const EMBED_RULES = [
  { hosts: ['youtube.com', 'youtube-nocookie.com'], pathPrefix: '/embed/' },
  { hosts: ['player.vimeo.com'], pathPrefix: '/video/' },
  { hosts: ['open.spotify.com'], pathPrefix: '/embed/' },
  { hosts: ['w.soundcloud.com'], pathPrefix: '/player' },
  { hosts: ['dailymotion.com'], pathPrefix: '/embed/' },
  { hosts: ['player.twitch.tv'], pathPrefix: '' },
  { hosts: ['drive.google.com'], pathPrefix: '/file/d/' }
];

export const EMBED_HOSTS_LABEL = 'YouTube, Vimeo, Spotify, SoundCloud, Dailymotion, Twitch, Google Drive';

export function isAllowedEmbedUrl(value) {
  if (!isHttpsUrl(value)) return false;
  const url = new URL(value);
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  return EMBED_RULES.some((rule) => rule.hosts.includes(host) && url.pathname.startsWith(rule.pathPrefix));
}

// ---------------------------------------------------------------------
// Validation des champs d'un bot (creation / modification)
// ---------------------------------------------------------------------

// Renvoie { value } ou { error }.
export function validateBotFields(fields) {
  const name = (fields.name || '').toString().trim().replace(/\s+/g, ' ');
  const command = normalizeCommand(fields.command);
  const description = (fields.description || '').toString().trim();
  const code = (fields.code || '').toString();
  const inputType = (fields.inputType || '').toString();
  const outputType = (fields.outputType || '').toString();

  if (name.length < BOT_LIMITS.nameMin || name.length > BOT_LIMITS.nameMax) {
    return { error: `Le nom doit faire entre ${BOT_LIMITS.nameMin} et ${BOT_LIMITS.nameMax} caracteres` };
  }
  if (!COMMAND_PATTERN.test(command)) {
    return { error: 'La commande doit commencer par une lettre et contenir 2 a 24 caracteres (a-z, 0-9, - ou _)' };
  }
  if (RESERVED_COMMANDS.includes(command)) return { error: 'Cette commande est reservee' };
  if (description.length < BOT_LIMITS.descriptionMin || description.length > BOT_LIMITS.descriptionMax) {
    return { error: `La description doit faire entre ${BOT_LIMITS.descriptionMin} et ${BOT_LIMITS.descriptionMax} caracteres` };
  }
  if (!BOT_INPUT_TYPES.includes(inputType)) return { error: "Type d'entree invalide" };
  if (!BOT_OUTPUT_TYPES.includes(outputType)) return { error: 'Type de sortie invalide' };
  if (!code.trim()) return { error: 'Le code du bot est vide' };
  if (code.length > BOT_LIMITS.codeMax) return { error: `Le code est trop long (${BOT_LIMITS.codeMax} caracteres max)` };
  if (!/\brun\b/.test(code)) return { error: 'Le code doit definir une fonction run(input, ctx)' };

  return { value: { name, command, description, code, inputType, outputType } };
}

// ---------------------------------------------------------------------
// Entree envoyee au bot
// ---------------------------------------------------------------------

// Renvoie { value } (valeur a donner a run()) ou { error }.
export function parseBotInput(inputType, raw) {
  const text = (raw || '').toString().trim();
  if (!text) return { error: 'Precisez une valeur apres la commande' };
  if (inputType === 'number') {
    const number = Number(text.replace(',', '.'));
    if (!Number.isFinite(number)) return { error: 'Un nombre est attendu' };
    return { value: number };
  }
  if (text.length > (inputType === 'url' ? BOT_LIMITS.outputUrlMax : BOT_LIMITS.inputTextMax)) {
    return { error: 'Valeur trop longue' };
  }
  if (inputType === 'url') {
    let url;
    try {
      url = new URL(text);
    } catch (error) {
      return { error: 'Un lien valide (http ou https) est attendu' };
    }
    if (!['http:', 'https:'].includes(url.protocol)) return { error: 'Un lien valide (http ou https) est attendu' };
    return { value: text };
  }
  return { value: text };
}

export function inputHint(inputType) {
  if (inputType === 'url') return 'lien';
  if (inputType === 'number') return 'nombre';
  return 'texte';
}

// ---------------------------------------------------------------------
// Sortie renvoyee par le bot
// ---------------------------------------------------------------------

// `raw` : ce que run() a renvoye (chaine, ou objet { url | text, title }).
// Renvoie { output: { kind, url?, text?, title? } } ou { error }.
export function validateBotOutput(outputType, raw) {
  let value = raw;
  let title = null;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    value = raw.url ?? raw.text ?? raw.value;
    if (typeof raw.title === 'string') title = raw.title.trim().slice(0, BOT_LIMITS.titleMax) || null;
  }
  if (typeof value === 'number') value = String(value);
  if (typeof value !== 'string' || !value.trim()) return { error: 'Le bot n\'a rien renvoye' };
  value = value.trim();

  if (outputType === 'text') {
    return { output: { kind: 'text', text: value.slice(0, BOT_LIMITS.outputTextMax), title } };
  }
  if (outputType === 'embed') value = normalizeEmbedUrl(value);
  if (!isHttpsUrl(value)) return { error: 'Le bot doit renvoyer un lien https valide' };
  if (outputType === 'embed' && !isAllowedEmbedUrl(value)) {
    return { error: `Lecteur non autorise (${EMBED_HOSTS_LABEL})` };
  }
  return { output: { kind: outputType, url: value, title } };
}
