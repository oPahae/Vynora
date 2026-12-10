'use strict';
// Processus enfant : execute le code d'UN bot puis se termine.
// Lance par lib/botRunner.js avec un environnement VIDE (aucun secret), le modele
// de permissions de Node active quand il est disponible (aucun acces fichier
// hors de ce script, aucun sous-processus, aucun worker) et une memoire plafonnee.
//
// Le code du bot tourne dans un contexte `vm` sans aucun objet Node (ni
// `process`, ni `require`), avec la generation de code dynamique (eval,
// new Function) interdite. Les seules passerelles vers l'exterieur sont
// fetch(), sleep() et console.log(), qui passent par le parent (qui applique
// les limites reseau). Rien d'autre que des CHAINES ne traverse la frontiere
// entre les deux mondes, pour qu'aucun objet du monde exterieur (et donc aucun
// constructeur de Function) ne soit atteignable depuis le code du bot.
//
// Protocole : lignes JSON sur stdin/stdout.
//   parent -> enfant : { type: 'run', code, input, ctx } puis { type: 'deliver', payload }
//   enfant -> parent : { kind: 'fetch'|'sleep'|'log', id?, payload } et
//                      { kind: 'result', value } ou { kind: 'error', message }

const vm = require('node:vm');
const readline = require('node:readline');

const BOOTSTRAP = `
(function (hostSend) {
  'use strict';
  var seq = 0;
  var pending = Object.create(null);
  var g = globalThis;
  function call(kind, payload) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      try {
        hostSend(JSON.stringify({ kind: kind, id: id, payload: payload }));
      } catch (e) {
        delete pending[id];
        reject(new Error('Erreur interne'));
      }
    });
  }
  function deliver(json) {
    var message = JSON.parse(json);
    var entry = pending[message.id];
    if (!entry) return;
    delete pending[message.id];
    if (message.error) entry.reject(new Error(String(message.error)));
    else entry.resolve(message.value);
  }
  function makeResponse(r) {
    return {
      ok: !!r.ok,
      status: r.status,
      headers: { get: function (name) { var v = r.headers[String(name).toLowerCase()]; return v === undefined ? null : v; } },
      text: function () { return Promise.resolve(r.body); },
      json: function () { return Promise.resolve().then(function () { return JSON.parse(r.body); }); }
    };
  }
  g.fetch = function (url, options) {
    var opts = {};
    if (options && typeof options === 'object') {
      opts.method = options.method === undefined ? undefined : String(options.method);
      opts.body = options.body === undefined ? undefined : String(options.body);
      if (options.headers && typeof options.headers === 'object') {
        opts.headers = {};
        Object.keys(options.headers).forEach(function (k) { opts.headers[k] = String(options.headers[k]); });
      }
    }
    return call('fetch', { url: String(url), options: opts }).then(makeResponse);
  };
  g.sleep = function (ms) { return call('sleep', { ms: Number(ms) || 0 }); };
  g.console = {
    log: function () {
      var parts = [];
      for (var i = 0; i < arguments.length; i++) {
        var x = arguments[i];
        try { parts.push(typeof x === 'string' ? x : JSON.stringify(x)); } catch (e) { parts.push('[objet]'); }
      }
      try { hostSend(JSON.stringify({ kind: 'log', payload: parts.join(' ').slice(0, 300) })); } catch (e) {}
    }
  };
  g.console.info = g.console.warn = g.console.error = g.console.log;
  g.__invoke = function (inputJson, ctxJson) {
    if (typeof g.run !== 'function') throw new Error('Le code doit definir une fonction run(input, ctx)');
    return Promise.resolve(g.run(JSON.parse(inputJson), JSON.parse(ctxJson))).then(function (value) {
      return JSON.stringify(value === undefined ? null : value);
    });
  };
  return deliver;
})
`;

function emit(object) {
  process.stdout.write(`${JSON.stringify(object)}\n`);
}

let deliver = null;

function hostSend(json) {
  process.stdout.write(`${json}\n`);
}

function finish() {
  // Laisse le temps a stdout de se vider avant de quitter.
  process.stdout.write('', () => process.exit(0));
}

async function start(message) {
  try {
    const context = vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });
    deliver = vm.runInContext(BOOTSTRAP, context, { timeout: 500 })(hostSend);
    vm.runInContext(String(message.code), context, { timeout: 1500, filename: 'bot.js' });
    // Appel dans un `runInContext` avec delai : coupe aussi une boucle infinie
    // synchrone dans run() (la partie asynchrone est limitee par le parent).
    const inputJson = JSON.stringify(message.input === undefined ? null : message.input);
    const ctxJson = JSON.stringify(message.ctx || {});
    const pendingResult = vm.runInContext(`__invoke(${JSON.stringify(inputJson)}, ${JSON.stringify(ctxJson)})`, context, { timeout: 2000 });
    const result = await pendingResult;
    emit({ kind: 'result', value: String(result) });
  } catch (error) {
    let text = 'Erreur dans le bot';
    try {
      text = String((error && error.message) || error).slice(0, 300);
      if (/timed out/i.test(text)) text = 'Le bot a mis trop de temps a repondre';
    } catch (e) {
      // ignore
    }
    emit({ kind: 'error', message: text });
  }
  finish();
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  let message;
  try {
    message = JSON.parse(line);
  } catch (error) {
    return;
  }
  if (message.type === 'run') start(message);
  else if (message.type === 'deliver' && deliver) {
    try {
      deliver(String(message.payload));
    } catch (error) {
      // ignore
    }
  }
});
rl.on('close', () => process.exit(0));
