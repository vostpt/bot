const mockTwitterClient = {
  v1: { uploadMedia: jest.fn() },
  v2: { tweet: jest.fn() },
};

const originalTwitterEnvironment = {
  TWITTER_CONSUMER_KEY: process.env.TWITTER_CONSUMER_KEY,
  TWITTER_CONSUMER_SECRET: process.env.TWITTER_CONSUMER_SECRET,
  TWITTER_ACCESS_TOKEN_KEY: process.env.TWITTER_ACCESS_TOKEN_KEY,
  TWITTER_ACCESS_TOKEN_SECRET: process.env.TWITTER_ACCESS_TOKEN_SECRET,
  PUBLISH_MODE: process.env.PUBLISH_MODE,
  LINK_SHORTENER_ENABLED: process.env.LINK_SHORTENER_ENABLED,
  LINK_SHORTENER_BASE_URL: process.env.LINK_SHORTENER_BASE_URL,
  LINK_SHORTENER_TOKEN: process.env.LINK_SHORTENER_TOKEN,
};

jest.mock('twitter-api-v2', () => ({
  TwitterApi: jest.fn(() => mockTwitterClient),
}));

const mockTelegramClient = {
  sendMessage: jest.fn(),
  sendPhoto: jest.fn(),
  sendDocument: jest.fn(),
};

jest.mock('messaging-api-telegram', () => ({
  TelegramClient: jest.fn(() => mockTelegramClient),
}));

describe('social adapter smoke tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.PUBLISH_MODE = 'live';
    delete process.env.LINK_SHORTENER_ENABLED;
    delete process.env.LINK_SHORTENER_BASE_URL;
    delete process.env.LINK_SHORTENER_TOKEN;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    ['PUBLISH_MODE', 'LINK_SHORTENER_ENABLED', 'LINK_SHORTENER_BASE_URL', 'LINK_SHORTENER_TOKEN'].forEach((key) => {
      if (originalTwitterEnvironment[key] === undefined) delete process.env[key];
      else process.env[key] = originalTwitterEnvironment[key];
    });
  });

  afterAll(() => {
    Object.entries(originalTwitterEnvironment).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  });

  test('Twitter sends every text item in a thread in order', async () => {
    jest.resetModules();
    process.env.TWITTER_CONSUMER_KEY = 'key';
    process.env.TWITTER_CONSUMER_SECRET = 'secret';
    process.env.TWITTER_ACCESS_TOKEN_KEY = 'token';
    process.env.TWITTER_ACCESS_TOKEN_SECRET = 'token-secret';
    mockTwitterClient.v2.tweet.mockResolvedValue({ data: {} });
    const { uploadThreadTwitter } = require('../../src/services/Twitter');

    await uploadThreadTwitter([{ status: 'first' }, { status: 'second' }]);

    expect(mockTwitterClient.v2.tweet.mock.calls).toEqual([
      [{ text: 'first', media: undefined }],
      [{ text: 'second', media: undefined }],
    ]);
  });

  test('Twitter shortens URLs in post text before publishing', async () => {
    jest.resetModules();
    process.env.TWITTER_CONSUMER_KEY = 'key';
    process.env.TWITTER_CONSUMER_SECRET = 'secret';
    process.env.TWITTER_ACCESS_TOKEN_KEY = 'token';
    process.env.TWITTER_ACCESS_TOKEN_SECRET = 'token-secret';
    process.env.LINK_SHORTENER_TOKEN = 'shortener-token';
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ slug: 'short1', url: 'https://example.test/report', project: 'bot' }),
    });
    mockTwitterClient.v2.tweet.mockResolvedValue({ data: {} });
    const { uploadThreadTwitter } = require('../../src/services/Twitter');

    await uploadThreadTwitter([
      { status: 'Report: https://example.test/report.' },
      { status: 'Details: https://example.test/report' },
    ]);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(mockTwitterClient.v2.tweet.mock.calls).toEqual([
      [{ text: 'Report: https://go.vost.pt/short1.', media: undefined }],
      [{ text: 'Details: https://go.vost.pt/short1', media: undefined }],
    ]);
  });

  test('Twitter dry runs keep the original URL and do not call the shortener', async () => {
    jest.resetModules();
    process.env.PUBLISH_MODE = 'dry-run';
    process.env.LINK_SHORTENER_TOKEN = 'shortener-token';
    const record = jest.spyOn(require('../../src/helpers/publicationLog'), 'recordPublication')
      .mockResolvedValue({});
    const fetch = jest.spyOn(global, 'fetch');
    const { uploadThreadTwitter } = require('../../src/services/Twitter');
    const status = 'Report: https://example.test/report';

    await uploadThreadTwitter([{ status }]);

    expect(record).toHaveBeenCalledWith('twitter', expect.objectContaining({ text: status }));
    expect(fetch).not.toHaveBeenCalled();
    expect(mockTwitterClient.v2.tweet).not.toHaveBeenCalled();
  });

  test('Twitter without credentials keeps the no-op publisher and skips shortening', async () => {
    jest.resetModules();
    delete process.env.TWITTER_CONSUMER_KEY;
    process.env.LINK_SHORTENER_TOKEN = 'shortener-token';
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const fetch = jest.spyOn(global, 'fetch');
    const { uploadThreadTwitter } = require('../../src/services/Twitter');

    await expect(uploadThreadTwitter([{ status: 'https://example.test/report' }]))
      .resolves.toBeUndefined();

    expect(fetch).not.toHaveBeenCalled();
    expect(mockTwitterClient.v2.tweet).not.toHaveBeenCalled();
  });

  test('Twitter rejects API responses containing publication errors', async () => {
    jest.resetModules();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    process.env.TWITTER_CONSUMER_KEY = 'key';
    process.env.TWITTER_CONSUMER_SECRET = 'secret';
    process.env.TWITTER_ACCESS_TOKEN_KEY = 'token';
    process.env.TWITTER_ACCESS_TOKEN_SECRET = 'token-secret';
    mockTwitterClient.v2.tweet.mockResolvedValue({
      data: { errors: [{ message: 'post rejected' }] },
    });
    const { uploadThreadTwitter } = require('../../src/services/Twitter');

    await expect(uploadThreadTwitter([{ status: 'will fail' }]))
      .rejects.toThrow('Twitter rejected the post');
  });

  test('Telegram batch sending does not mutate caller data', async () => {
    jest.resetModules();
    const { sendMessagesTelegram } = require('../../src/services/Telegram');
    const messages = [
      { chatId: '123', text: 'first', options: {} },
      { chatId: '123', text: 'second', options: {} },
    ];
    const original = JSON.parse(JSON.stringify(messages));

    await sendMessagesTelegram(messages);

    expect(messages).toEqual(original);
    expect(mockTelegramClient.sendMessage).toHaveBeenCalledTimes(2);
  });

  test('Telegram accepts an empty publication batch', async () => {
    jest.resetModules();
    const { sendMessagesTelegram } = require('../../src/services/Telegram');

    await expect(sendMessagesTelegram([])).resolves.toBeUndefined();
    expect(mockTelegramClient.sendMessage).not.toHaveBeenCalled();
  });

  test('Telegram uploads report image bytes with the caption', async () => {
    jest.resetModules();
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true }),
    });
    const { sendMessageTelegram } = require('../../src/services/Telegram');
    const photo = Buffer.from('current report image');

    await sendMessageTelegram({
      chatId: '123',
      photo,
      options: { caption: 'Daily report', disable_notification: false },
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, { method, body }] = fetch.mock.calls[0];
    expect(url).toMatch(/\/sendPhoto$/);
    expect(method).toBe('POST');
    expect(body.get('chat_id')).toBe('123');
    expect(body.get('caption')).toBe('Daily report');
    expect(body.get('disable_notification')).toBe('false');
    expect(Buffer.from(await body.get('photo').arrayBuffer())).toEqual(photo);
    expect(mockTelegramClient.sendPhoto).not.toHaveBeenCalled();
  });
});
