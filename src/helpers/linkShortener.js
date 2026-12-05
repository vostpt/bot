const DEFAULT_BASE_URL = 'https://go.vost.pt';
const DEFAULT_TIMEOUT_MS = 5000;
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
  if (!parsed) return null;

  parsed.search = '';
  parsed.hash = '';
  if (!parsed.pathname.endsWith('/')) parsed.pathname += '/';
  return parsed.toString();
};

const readConfig = () => {
  const timeoutMs = Number.parseInt(process.env.LINK_SHORTENER_TIMEOUT_MS || '', 10);

  return {
    enabled: isEnvEnabled('LINK_SHORTENER_ENABLED'),
    token: (process.env.LINK_SHORTENER_TOKEN || '').trim(),
    baseUrl: normalizeBaseUrl(process.env.LINK_SHORTENER_BASE_URL || DEFAULT_BASE_URL),
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS,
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
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const response = await fetch(config.baseUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`shortener returned HTTP ${response.status}`);
    }

    const result = await response.json();
    if (!result || typeof result.slug !== 'string' || !SLUG_PATTERN.test(result.slug)) {
      throw new Error('shortener returned an invalid slug');
    }

    return new URL(result.slug, config.baseUrl).toString();
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Replace HTTP(S) URLs in text with go.vost.pt short links.
 *
 * Missing credentials, a disabled switch, malformed URLs, and API failures all
 * leave the original text unchanged so publication is never blocked.
 *
 * @param {String} text
 * @param {Object} options
 * @param {Map} options.cache Reuse shortened URLs across a thread.
 * @returns {Promise<String>}
 */
const shortenLinksInText = async (text, { cache } = {}) => {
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
    if (!parsed || host === shortenerHost || host === `www.${shortenerHost}`) {
      result += text.slice(cursor, match.index + raw.length);
      cursor = match.index + raw.length;
      continue;
    }

    let replacement = linkCache.get(url);
    if (replacement === undefined) {
      try {
        replacement = await shortenUrl(url, config);
      } catch (error) {
        console.warn(`[LINK-SHORTENER] Could not shorten ${url}: ${error.message}; using original URL`);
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
  normalizeBaseUrl,
  shortenLinksInText,
  shortenUrl,
};
