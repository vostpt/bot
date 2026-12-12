const linkShortenerEnvironment = {
  LINK_SHORTENER_ENABLED: process.env.LINK_SHORTENER_ENABLED,
  LINK_SHORTENER_BASE_URL: process.env.LINK_SHORTENER_BASE_URL,
  LINK_SHORTENER_TOKEN: process.env.LINK_SHORTENER_TOKEN,
  LINK_SHORTENER_TIMEOUT_MS: process.env.LINK_SHORTENER_TIMEOUT_MS,
};

const mockResponse = (slug) => ({
  ok: true,
  status: 201,
  json: async () => ({ slug, url: 'https://example.test/long/path', project: 'bot' }),
});

const restoreEnvironment = () => {
  Object.entries(linkShortenerEnvironment).forEach(([key, value]) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  });
};

describe('shortenLinksInText', () => {
  beforeEach(() => {
    Object.keys(linkShortenerEnvironment).forEach(key => delete process.env[key]);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    restoreEnvironment();
  });

  test('leaves text unchanged when no token is configured', async () => {
    const fetch = jest.spyOn(global, 'fetch');
    const text = 'Report: https://example.test/long/path';

    await expect(require('../../src/helpers/linkShortener').shortenLinksInText(text))
      .resolves.toBe(text);
    expect(fetch).not.toHaveBeenCalled();
  });

  test('shortens URLs once per unique target and preserves punctuation', async () => {
    process.env.LINK_SHORTENER_TOKEN = 'secret';
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(mockResponse('abc123'));
    const { shortenLinksInText } = require('../../src/helpers/linkShortener');
    const text = 'Ver https://example.test/long/path, outra vez https://example.test/long/path!';

    await expect(shortenLinksInText(text)).resolves
      .toBe('Ver https://go.vost.pt/abc123, outra vez https://go.vost.pt/abc123!');
    expect(fetch).toHaveBeenCalledTimes(1);
    const [, options] = fetch.mock.calls[0];
    expect(options.method).toBe('POST');
    expect(options.headers.Authorization).toBe('Bearer secret');
    expect(JSON.parse(options.body)).toEqual({ url: 'https://example.test/long/path' });
  });

  test('skips links already using the shortener host', async () => {
    process.env.LINK_SHORTENER_TOKEN = 'secret';
    const fetch = jest.spyOn(global, 'fetch');
    const { shortenLinksInText } = require('../../src/helpers/linkShortener');
    const text = 'Existing https://go.vost.pt/old and https://www.go.vost.pt/other';

    await expect(shortenLinksInText(text)).resolves.toBe(text);
    expect(fetch).not.toHaveBeenCalled();
  });

  test('uses the original URL when the shortener fails', async () => {
    process.env.LINK_SHORTENER_TOKEN = 'secret';
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 500,
    });
    const { shortenLinksInText } = require('../../src/helpers/linkShortener');
    const text = 'Report: https://example.test/long/path';

    await expect(shortenLinksInText(text)).resolves.toBe(text);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('HTTP 500'));
  });

  test('respects the explicit disable switch', async () => {
    process.env.LINK_SHORTENER_TOKEN = 'secret';
    process.env.LINK_SHORTENER_ENABLED = 'false';
    const fetch = jest.spyOn(global, 'fetch');
    const { shortenLinksInText } = require('../../src/helpers/linkShortener');
    const text = 'Report: https://example.test/long/path';

    await expect(shortenLinksInText(text)).resolves.toBe(text);
    expect(fetch).not.toHaveBeenCalled();
  });

  test('supports a custom base URL', async () => {
    process.env.LINK_SHORTENER_TOKEN = 'secret';
    process.env.LINK_SHORTENER_BASE_URL = 'https://go.example.test/base';
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(mockResponse('xyz789'));
    const { shortenLinksInText } = require('../../src/helpers/linkShortener');

    await expect(shortenLinksInText('https://example.test/long/path')).resolves
      .toBe('https://go.example.test/base/xyz789');
    expect(fetch.mock.calls[0][0]).toBe('https://go.example.test/base/');
  });

  test('preserves the original text for insecure or credential-bearing endpoints', async () => {
    process.env.LINK_SHORTENER_TOKEN = 'secret';
    const fetch = jest.spyOn(global, 'fetch');
    const { shortenLinksInText } = require('../../src/helpers/linkShortener');
    const url = 'https://example.test/report';

    for (const endpoint of ['http://go.example.test', 'https://user:pass@go.example.test']) {
      process.env.LINK_SHORTENER_BASE_URL = endpoint;
      await expect(shortenLinksInText(url)).resolves.toBe(url);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  test('keeps a failed URL without logging its query and continues with another URL', async () => {
    process.env.LINK_SHORTENER_TOKEN = 'secret';
    const fetch = jest.spyOn(global, 'fetch')
      .mockRejectedValueOnce(new Error('request for ?key=private failed'))
      .mockResolvedValueOnce(mockResponse('second'));
    const { shortenLinksInText } = require('../../src/helpers/linkShortener');

    await expect(shortenLinksInText('https://example.test/first?key=private https://example.test/second'))
      .resolves.toBe('https://example.test/first?key=private https://go.vost.pt/second');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0][1].redirect).toBe('error');
    expect(console.warn.mock.calls.flat().join(' ')).not.toContain('private');
  });

  test('supplies a deterministic timeout to the transport and rejects unsafe timeout values', async () => {
    process.env.LINK_SHORTENER_TOKEN = 'secret';
    process.env.LINK_SHORTENER_TIMEOUT_MS = '2147483648';
    const requestShortLink = jest.fn().mockResolvedValue('https://go.vost.pt/abc');
    const { shortenLinksInText } = require('../../src/helpers/linkShortener');

    await shortenLinksInText('https://example.test/report', { requestShortLink });

    expect(requestShortLink).toHaveBeenCalledWith(
      'https://example.test/report',
      expect.objectContaining({ timeoutMs: 5000 }),
    );
  });
});
