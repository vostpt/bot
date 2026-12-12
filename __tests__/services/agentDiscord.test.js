const { PermissionsBitField } = require('discord.js');
const { createAgentRunner } = require('../../src/services/agents/runner');
const { canManage } = require('../../src/services/agents/permissions');

const agent = { channelId: 'canal', ownerId: 'criador', prompt: 'Houve sismos hoje?' };

describe('entrega de respostas dos agentes no Discord', () => {
  const channel = { send: jest.fn() };
  const owner = { send: jest.fn() };
  const chat = jest.fn().mockResolvedValue({ answer: 'Resposta' });
  let client;

  beforeEach(() => {
    client = {
      channels: { cache: new Map(), fetch: jest.fn().mockResolvedValue(channel) },
      users: { fetch: jest.fn().mockResolvedValue(owner) },
    };
  });

  const run = () => createAgentRunner({
    client,
    chat,
    resolveDateRange: jest.fn(),
    sendMessageToChannel: (target, text) => target.send(text),
  }).runAgent(agent);

  test('procura o canal e o utilizador e entrega a resposta a ambos', async () => {
    await run();

    expect(client.channels.fetch).toHaveBeenCalledWith(agent.channelId);
    expect(client.users.fetch).toHaveBeenCalledWith(agent.ownerId);
    expect(channel.send).toHaveBeenCalledWith('Resposta');
    expect(owner.send).toHaveBeenCalledWith('Resposta');
  });

  test('mantém a entrega no canal quando a consulta do utilizador falha', async () => {
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
    const warnLog = jest.spyOn(console, 'warn').mockImplementation(() => {});
    client.channels.cache.set(agent.channelId, channel);
    client.users.fetch.mockRejectedValue(new Error('Utilizador indisponível'));

    try {
      await run();

      expect(client.channels.fetch).not.toHaveBeenCalled();
      expect(channel.send).toHaveBeenCalledWith('Resposta');
      expect(owner.send).not.toHaveBeenCalled();
    } finally {
      errorLog.mockRestore();
      warnLog.mockRestore();
    }
  });
});

describe('permissões de gestão dos agentes', () => {
  test.each([
    ['criador', [], true],
    ['dono do servidor', [], true],
    ['administrador', ['Administrator'], true],
    ['membro', ['ManageGuild'], false],
  ])('verifica as permissões de %s', (id, permissions, allowed) => {
    const message = {
      author: { id },
      guild: { ownerId: 'dono do servidor' },
      member: { permissions: new PermissionsBitField(permissions) },
    };

    expect(canManage(message, agent)).toBe(allowed);
  });
});
