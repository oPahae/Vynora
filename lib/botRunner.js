import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { safeFetch } from './safeFetch.js';
import { BOT_LIMITS, parseBotInput, validateBotOutput } from './botOutput.js';

// Execution d'un bot dans un processus enfant isole (voir scripts/botSandbox.js).
//  - environnement vide : le code du bot ne voit aucun secret du serveur ;
//  - modele de permissions de Node (`--permission`) si la version le supporte :
//    ni lecture de fichier (hors du script du bac a sable), ni sous-processus ;
//  - memoire plafonnee, delai total plafonne, sortie plafonnee ;
//  - reseau uniquement via safeFetch (anti-SSRF), nombre de requetes plafonne.
//
// Limite a connaitre : un bac a sable JavaScript n'est jamais une garantie
// absolue. La validation par un administrateur avant publication est la
// premiere barriere ; pour un usage public a grande echelle, executer ce
// processus dans un conteneur sans reseau interne (voir README).

const TOTAL_TIMEOUT_MS = 10000;
const MAX_FETCHES = 8;
const MAX_SLEEP_MS = 3000;
const MAX_STDOUT_BYTES = 2 * 1024 * 1024;
const MAX_LOG_LINES = 20;

function permissionFlags(scriptPath) {
  const flags = process.allowedNodeEnvironmentFlags;
  if (flags && flags.has('--permission')) return ['--permission', `--allow-fs-read=${scriptPath}`];
  if (flags && flags.has('--experimental-permission')) return ['--experimental-permission', `--allow-fs-read=${scriptPath}`];
  return [];
}

export function sandboxStatus() {
  const flags = process.allowedNodeEnvironmentFlags;
  return { permissionModel: Boolean(flags && (flags.has('--permission') || flags.has('--experimental-permission'))) };
}

// Execute `code` avec `input` (deja valide) et renvoie { value, logs } ou lance une Error.
function executeInSandbox({ code, input, ctx }) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(process.cwd(), 'scripts', 'botSandbox.js');
    const child = spawn(process.execPath, [...permissionFlags(scriptPath), '--max-old-space-size=64', scriptPath], {
      stdio: ['pipe', 'pipe', 'ignore'],
      env: {},
      cwd: os.tmpdir(),
      windowsHide: true
    });

    const logs = [];
    let settled = false;
    let fetchCount = 0;
    let bytes = 0;
    let buffer = '';

    function done(error, value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.kill('SIGKILL');
      } catch (e) {
        // deja termine
      }
      if (error) reject(error);
      else resolve({ value, logs });
    }

    const timer = setTimeout(() => done(new Error('Le bot a mis trop de temps a repondre')), TOTAL_TIMEOUT_MS);

    function sendDeliver(id, body) {
      if (settled || !child.stdin.writable) return;
      child.stdin.write(`${JSON.stringify({ type: 'deliver', payload: JSON.stringify({ id, ...body }) })}\n`);
    }

    async function handleMessage(message) {
      if (message.kind === 'result') return done(null, message.value);
      if (message.kind === 'error') return done(new Error(String(message.message || 'Erreur dans le bot')));
      if (message.kind === 'log') {
        if (logs.length < MAX_LOG_LINES) logs.push(String(message.payload).slice(0, 300));
        return undefined;
      }
      if (message.kind === 'sleep') {
        const ms = Math.min(Math.max(Number(message.payload && message.payload.ms) || 0, 0), MAX_SLEEP_MS);
        setTimeout(() => sendDeliver(message.id, { value: null }), ms);
        return undefined;
      }
      if (message.kind === 'fetch') {
        fetchCount += 1;
        if (fetchCount > MAX_FETCHES) return sendDeliver(message.id, { error: 'Trop de requetes reseau' });
        try {
          const payload = message.payload || {};
          const response = await safeFetch(payload.url, payload.options || {});
          return sendDeliver(message.id, { value: response });
        } catch (error) {
          return sendDeliver(message.id, { error: error.message || 'Requete impossible' });
        }
      }
      return undefined;
    }

    child.stdout.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_STDOUT_BYTES) return done(new Error('Sortie du bot trop volumineuse'));
      buffer += chunk.toString('utf8');
      let index = buffer.indexOf('\n');
      while (index !== -1) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 1);
        if (line.trim()) {
          try {
            handleMessage(JSON.parse(line));
          } catch (error) {
            // ligne illisible : ignoree
          }
        }
        index = buffer.indexOf('\n');
      }
      return undefined;
    });
    child.on('error', () => done(new Error("Impossible de demarrer l'environnement d'execution")));
    child.on('close', () => {
      // Flux fermes sans resultat (plantage, memoire epuisee...).
      done(new Error("Le bot s'est arrete de maniere inattendue"));
    });
    child.stdin.on('error', () => {});
    child.stdin.write(`${JSON.stringify({ type: 'run', code, input, ctx })}\n`);
  });
}

// Point d'entree : valide l'entree selon le type du bot, execute, valide la sortie.
// Renvoie { ok: true, output, logs } ou { ok: false, message, logs }.
export async function runBot(bot, rawInput, ctx = {}) {
  const parsed = parseBotInput(bot.inputType, rawInput);
  if (parsed.error) return { ok: false, message: parsed.error, logs: [] };

  let execution;
  try {
    execution = await executeInSandbox({ code: bot.code, input: parsed.value, ctx });
  } catch (error) {
    return { ok: false, message: error.message || 'Erreur dans le bot', logs: [] };
  }

  let value;
  try {
    value = JSON.parse(execution.value);
  } catch (error) {
    return { ok: false, message: 'Reponse du bot illisible', logs: execution.logs };
  }
  const checked = validateBotOutput(bot.outputType, value);
  if (checked.error) return { ok: false, message: checked.error, logs: execution.logs };
  return { ok: true, output: checked.output, logs: execution.logs };
}

export { BOT_LIMITS };
