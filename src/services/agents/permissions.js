const { PermissionFlagsBits } = require('discord.js');

const isAdmin = (message) => {
  if (!message || message.local || !message.guild || !message.author) {
    return false;
  }

  const { guild, author } = message;

  if (guild.ownerId === author.id) {
    return true;
  }

  const member = message.member || guild.members.cache.get(author.id);

  return member?.permissions.has(PermissionFlagsBits.Administrator) ?? false;
};

const ownerIdOf = (agent) => {
  if (!agent) {
    return null;
  }

  if (agent.ownerId) {
    return agent.ownerId;
  }

  if (agent.owner && typeof agent.owner === 'object') {
    return agent.owner.id || null;
  }

  return typeof agent.owner === 'string' ? agent.owner : null;
};

const canManage = (message, agent) => {
  if (!message || !message.author || !agent) {
    return false;
  }

  const ownerId = ownerIdOf(agent);

  if (ownerId && String(ownerId) === String(message.author.id)) {
    return true;
  }

  return isAdmin(message);
};

module.exports = {
  canManage,
  isAdmin,
};
