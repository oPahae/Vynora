import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

// Requete HTTP(S) sortante a l'usage des bots : protegee contre le SSRF.
//  - uniquement http/https, ports standards et usuels ;
//  - l'adresse IP est verifiee AU MOMENT de la connexion (hook `lookup`), ce qui
//    empeche aussi le "DNS rebinding" ; les adresses privees, locales, de
//    liaison (169.254.x.x, metadonnees cloud) et reservees sont refusees ;
//  - redirections suivies a la main (3 max), chacune re-verifiee ;
//  - delai, taille de reponse et taille de corps plafonnes.

const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const MAX_REQUEST_BODY = 100 * 1024;
const REQUEST_TIMEOUT_MS = 5000;
const ALLOWED_METHODS = ['GET', 'POST', 'HEAD'];
const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443']);
const FORBIDDEN_HEADERS = new Set(['host', 'content-length', 'connection', 'transfer-encoding', 'upgrade', 'cookie', 'authorization-proxy']);

function ipv4ToInt(ip) {
  return ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

const BLOCKED_V4 = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4]
].map(([base, bits]) => ({ base: ipv4ToInt(base), mask: bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0 }));

export function isPublicAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const value = ipv4ToInt(address);
    return !BLOCKED_V4.some((range) => ((value & range.mask) >>> 0) === range.base);
  }
  if (family === 6) {
    const lower = address.toLowerCase();
    if (lower === '::' || lower === '::1') return false;
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPublicAddress(mapped[1]);
    const first = parseInt(lower.split(':')[0] || '0', 16);
    if ((first & 0xfe00) === 0xfc00) return false; // fc00::/7 (adresses locales uniques)
    if ((first & 0xffc0) === 0xfe80) return false; // fe80::/10 (lien local)
    if ((first & 0xff00) === 0xff00) return false; // multicast
    return true;
  }
  return false;
}

// Hook `lookup` de http(s).request : resout, puis ne garde que les adresses publiques.
function guardedLookup(hostname, options, callback) {
  dns.lookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
    if (error) return callback(error);
    const allowed = addresses.filter((entry) => isPublicAddress(entry.address));
    if (allowed.length === 0) return callback(new Error('Adresse non autorisee'));
    if (options && options.all) return callback(null, allowed);
    return callback(null, allowed[0].address, allowed[0].family);
  });
}

function requestOnce(url, { method, headers, body }) {
  return new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    const request = client.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method,
        headers,
        lookup: guardedLookup,
        timeout: REQUEST_TIMEOUT_MS
      },
      (response) => {
        const chunks = [];
        let size = 0;
        response.on('data', (chunk) => {
          size += chunk.length;
          if (size > MAX_RESPONSE_BYTES) {
            response.destroy(new Error('Reponse trop volumineuse'));
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () => resolve({ status: response.statusCode || 0, headers: response.headers, body: Buffer.concat(chunks) }));
        response.on('error', reject);
      }
    );
    request.on('timeout', () => request.destroy(new Error('Delai depasse')));
    request.on('error', reject);
    if (body) request.write(body);
    request.end();
  });
}

function cleanHeaders(input) {
  const headers = { 'user-agent': 'VynoraBot/1.0', accept: '*/*', 'accept-encoding': 'identity' };
  if (input && typeof input === 'object') {
    Object.entries(input)
      .slice(0, 20)
      .forEach(([key, value]) => {
        const name = String(key).toLowerCase();
        if (!/^[a-z0-9-]{1,40}$/.test(name) || FORBIDDEN_HEADERS.has(name)) return;
        headers[name] = String(value).slice(0, 500);
      });
  }
  return headers;
}

// Renvoie { ok, status, headers: { 'content-type': ... }, body: string }.
export async function safeFetch(rawUrl, options = {}) {
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch (error) {
    throw new Error('URL invalide');
  }

  const method = String(options.method || 'GET').toUpperCase();
  if (!ALLOWED_METHODS.includes(method)) throw new Error('Methode non autorisee');
  let body = options.body === undefined || options.body === null ? null : String(options.body);
  if (body && Buffer.byteLength(body) > MAX_REQUEST_BODY) throw new Error('Corps de requete trop volumineux');
  if (method !== 'POST') body = null;
  const headers = cleanHeaders(options.headers);
  if (body) headers['content-length'] = String(Buffer.byteLength(body));

  let currentMethod = method;
  let currentBody = body;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Protocole non autorise');
    if (!ALLOWED_PORTS.has(url.port)) throw new Error('Port non autorise');
    if (url.username || url.password) throw new Error('URL invalide');
    // Adresse litterale : verifiee tout de suite (le hook lookup n'est pas appele pour une IP).
    const bare = url.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(bare) && !isPublicAddress(bare)) throw new Error('Adresse non autorisee');

    const response = await requestOnce(url, { method: currentMethod, headers, body: currentBody });
    if ([301, 302, 303, 307, 308].includes(response.status) && response.headers.location) {
      url = new URL(response.headers.location, url);
      if (response.status === 303 || ((response.status === 301 || response.status === 302) && currentMethod === 'POST')) {
        currentMethod = 'GET';
        currentBody = null;
        delete headers['content-length'];
      }
      continue;
    }
    const responseHeaders = {};
    ['content-type', 'content-length', 'location'].forEach((name) => {
      if (response.headers[name]) responseHeaders[name] = String(response.headers[name]);
    });
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      headers: responseHeaders,
      body: response.body.toString('utf8')
    };
  }
  throw new Error('Trop de redirections');
}
