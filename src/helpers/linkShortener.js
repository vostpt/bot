const DEFAULT_BASE_URL = 'https://go.vost.pt';
const DEFAULT_TIMEOUT_MS = 5000;
const MAX_TIMEOUT_MS = 2 ** 31 - 1;
const SLUG_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const TRAILING_PUNCTUATION = new Set([',', '.', ';', ':', '!', '?', ')', ']', '}', '"', "'"]);

const findLinks = (text) => [...text.matchAll(/https?:\/\/[^\s<>"']+/gi)];

const isEnvEnabled = (name) => {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') return true;
  return !['false', '0', 'no', 'off'].includes(value.trim().toLowerCase());
};

const parseHttpUrl = (value) => {
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed : null;
  } catch (error) {
    return null;
  }
};

const normalizeBaseUrl = (value) => {
  const parsed = parseHttpUrl(value);
  if (parsed?.protocol !== 'https:' || parsed.username || parsed.password) return null;

  parsed.search = '';
  parsed.hash = '';
  if (!parsed.pathname.endsWith('/')) parsed.pathname += '/';
  return parsed.toString();
};

const readConfig = () => {
  const timeoutMs = Number(process.env.LINK_SHORTENER_TIMEOUT_MS);

  return {
    enabled: isEnvEnabled('LINK_SHORTENER_ENABLED'),
    token: (process.env.LINK_SHORTENER_TOKEN || '').trim(),
    baseUrl: normalizeBaseUrl(process.env.LINK_SHORTENER_BASE_URL || DEFAULT_BASE_URL),
    timeoutMs: Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= MAX_TIMEOUT_MS
      ? timeoutMs : DEFAULT_TIMEOUT_MS,
  };
};

const splitTrailingPunctuation = (raw) => {
  let end = raw.length;

  while (end > 0 && TRAILING_PUNCTUATION.has(raw[end - 1])) {
    // Keep a closing parenthesis when it balances an opening one in the URL.
    if (raw[end - 1] === ')') {
      const prefix = raw.slice(0, end);
      const open = (prefix.match(/\(/g) || []).length;
      const close = (prefix.match(/\)/g) || []).length;
      if (open >= close) break;
    }
    end -= 1;
  }

  return { url: raw.slice(0, end), trailing: raw.slice(end) };
};

const shortenUrl = async (url, config) => {
  let response;
  try {
    response = await global.fetch(config.baseUrl, {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch {
    throw new Error('pedido ao encurtador falhou');
  }

  if (!response.ok) {
    throw new Error(`encurtador devolveu HTTP ${response.status}`);
  }

  const result = await response.json().catch(() => null);
  if (!result || typeof result.slug !== 'string' || !SLUG_PATTERN.test(result.slug)) {
    throw new Error('encurtador devolveu um identificador inválido');
  }

  return new URL(result.slug, config.baseUrl).toString();
};

/**
 * Replace HTTP(S) URLs in text with go.vost.pt short links.
 *
 * Missing credentials, a disabled switch, malformed URLs, and API failures all
 * preserve the affected URLs so publication can continue.
 *
 * @param {String} text
 * @param {Object} options
 * @param {Map} options.cache Reuse shortened URLs across a thread.
 * @param {Function} options.requestShortLink Request a short link from the transport.
 * @returns {Promise<String>}
 */
const shortenLinksInText = async (text, { cache, requestShortLink = shortenUrl } = {}) => {
  if (typeof text !== 'string' || text.length === 0) return text;

  const config = readConfig();
  if (!config.enabled || !config.token || !config.baseUrl) return text;

  const matches = findLinks(text);
  if (matches.length === 0) return text;

  const shortenerHost = new URL(config.baseUrl).hostname.toLowerCase();
  const linkCache = cache instanceof Map ? cache : new Map();
  let result = '';
  let cursor = 0;

  for (const match of matches) {
    const raw = match[0];
    const { url, trailing } = splitTrailingPunctuation(raw);
    const parsed = parseHttpUrl(url);

    const host = parsed?.hostname.toLowerCase();
    if (!parsed || parsed.username || parsed.password || host === shortenerHost || host === `www.${shortenerHost}`) {
      result += text.slice(cursor, match.index + raw.length);
      cursor = match.index + raw.length;
      continue;
    }

    let replacement = linkCache.get(url);
    if (replacement === undefined) {
      try {
        replacement = await requestShortLink(url, config);
      } catch (error) {
        console.warn(`[LINK-SHORTENER] ${error.message}. A ligação original será mantida.`);
        replacement = url;
      }
      linkCache.set(url, replacement);
    }

    result += text.slice(cursor, match.index) + replacement + trailing;
    cursor = match.index + raw.length;
  }

  return result + text.slice(cursor);
};

module.exports = {
  shortenLinksInText,
};
