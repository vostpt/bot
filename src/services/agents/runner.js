const DEFAULT_ERROR_MESSAGE = 'Infelizmente não te posso responder';

const createAgentRunner = ({
  client,
  chat = (...args) => require('../llm/orchestrator').runChat(...args),
  resolveDateRange = (...args) => require('../llm/time').resolveDateRange(...args),
  getChannel = (...args) => require('../Discord').getChannel(...args),
  sendMessageToChannel = (...args) => require('../Discord').sendMessageToChannel(...args),
  ERROR_MESSAGE = DEFAULT_ERROR_MESSAGE,
} = {}) => {
  const resolveTarget = async (label, lookup) => {
    try {
      return await lookup();
    } catch (error) {
      console.error(`[agents] falha ao procurar ${label}`, error);
      return null;
    }
  };

  const deliver = async (target, label, text) => {
    if (!target || typeof target.send !== 'function') {
      console.warn(`[agents] destinatário indisponível: ${label}`);
      return false;
    }

    try {
      await sendMessageToChannel(target, text);
      return true;
    } catch (error) {
      console.error(`[agents] falha ao enviar para ${label}`, error);
      return false;
    }
  };

  const runAgent = async (agent) => {
    const [channel, owner] = await Promise.all([
      resolveTarget('canal', () => getChannel(client, agent.channelId)),
      resolveTarget('utilizador', () => client?.users.fetch(agent.ownerId)),
    ]);

    try {
      const dateContext = resolveDateRange(agent.prompt);
      const result = await chat({
        question: agent.prompt,
        history: [],
        dateContext,
      });
      const answer = result && typeof result === 'object' ? result.answer : result;

      await deliver(channel, 'canal', answer);
      await deliver(owner, 'utilizador', answer);
    } catch (error) {
      console.error('[agents] falha ao executar agente', error);
      await deliver(channel, 'canal', ERROR_MESSAGE);
      await deliver(owner, 'utilizador', ERROR_MESSAGE);
    }
  };

  return { runAgent };
};

module.exports = {
  createAgentRunner,
  DEFAULT_ERROR_MESSAGE,
};
