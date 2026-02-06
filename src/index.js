import { Client, GatewayIntentBits, Partials } from 'discord.js';
import { config } from './config.js';
import { startSession, sendMessage, confirmToolAction } from './goose-client.js';
import { parseSSE } from './sse-parser.js';
import { sessionStore } from './session-store.js';
import { requestApproval } from './approval.js';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.DirectMessageReactions,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.Reaction],
});

client.once('ready', () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  console.log(`📋 Allowed users: ${config.discord.allowedUsers.length}`);
  console.log(`🦆 Goose server: ${config.goose.url}`);
});

client.on('messageCreate', async (message) => {
  console.log(`📨 Message from ${message.author.tag} (${message.author.id}): "${message.content}"`);
  
  // Ignore bot messages
  if (message.author.bot) {
    console.log('  ↳ Ignored: bot message');
    return;
  }

  // Check if DM or @mention
  const isDM = !message.guild;
  const isMentioned = message.mentions.has(client.user);
  
  console.log(`  ↳ isDM: ${isDM}, isMentioned: ${isMentioned}`);
  
  if (!isDM && !isMentioned) {
    console.log('  ↳ Ignored: not DM and not mentioned');
    return;
  }

  // Check allowlist
  if (!config.discord.allowedUsers.includes(message.author.id)) {
    console.log(`  ↳ Denied: user ${message.author.id} not in allowlist`);
    await message.reply("Sorry, you don't have access to this bot. Contact the administrator if you believe this is an error.");
    return;
  }

  // Remove bot mention from message content
  const content = message.content.replace(/<@!?\d+>/g, '').trim();
  
  if (!content) {
    await message.reply("Hi! Send me a message and I'll pass it to Goose. 🦆");
    return;
  }

  // Get or create session
  let sessionId = sessionStore.get(message.author.id);
  if (!sessionId) {
    try {
      console.log('  ↳ Starting new Goose session...');
      const session = await startSession();
      sessionId = session.id;
      sessionStore.set(message.author.id, sessionId);
      console.log(`  ↳ Session created: ${sessionId}`);
    } catch (error) {
      console.error('Failed to start session:', error);
      await message.reply('❌ Failed to connect to Goose. Is goosed running?\n\nStart it with:\n```\nGOOSE_PORT=3001 GOOSE_SERVER__SECRET_KEY=discord-bot-secret goosed agent\n```');
      return;
    }
  } else {
    console.log(`  ↳ Using existing session: ${sessionId}`);
  }

  // Send typing indicator
  await message.channel.sendTyping();

  try {
    await processGooseResponse(message, sessionId, content);
  } catch (error) {
    console.error('Error communicating with Goose:', error);
    // If session is bad, clear it so next message creates a new one
    sessionStore.delete(message.author.id);
    await message.reply('❌ Error communicating with Goose. Session reset - try again.');
  }
});

/**
 * Process a Goose response stream, handling tool approvals
 */
async function processGooseResponse(message, sessionId, content) {
  console.log(`  ↳ Sending to Goose: "${content}"`);
  const response = await sendMessage(sessionId, content);
  let fullResponse = '';

  for await (const event of parseSSE(response)) {
    console.log('  ↳ SSE event:', event.type || 'unknown');
    
    if (event.type === 'Message') {
      const msg = event.message;
      if (msg && msg.role === 'assistant' && msg.content) {
        for (const item of msg.content) {
          if (item.type === 'text') {
            fullResponse += item.text;
          } else if (item.type === 'toolRequest') {
            const toolReq = item.toolCall?.value || item;
            const toolName = toolReq.name || 'unknown';
            console.log(`  ↳ Tool request: ${toolName}`);
          } else if (item.type === 'actionRequired') {
            // This is a tool confirmation request - needs approval!
            // Structure: { type: 'actionRequired', actionRequired: { ToolConfirmation: { id, tool_name, tool_call, reason } } }
            const actionRequired = item.actionRequired;
            console.log(`  ↳ 🔐 ActionRequired received:`, JSON.stringify(actionRequired).slice(0, 300));
            
            if (actionRequired && actionRequired.ToolConfirmation) {
              const toolConf = actionRequired.ToolConfirmation;
              const toolName = toolConf.tool_name;
              const toolCall = toolConf.tool_call;
              
              console.log(`  ↳ 🔐 Tool needs approval: ${toolName}`);
              
              // Send any accumulated text first
              if (fullResponse) {
                const chunks = splitMessage(fullResponse, 1900);
                for (const chunk of chunks) {
                  await message.reply(chunk);
                }
                fullResponse = '';
              }
              
              // Request approval from user
              const toolRequest = {
                id: toolConf.id,
                name: toolName,
                arguments: toolCall?.arguments || {},
                reason: toolConf.reason,
              };
              
              const approved = await requestApproval(message, toolRequest);
              
              if (approved) {
                console.log(`  ↳ ✅ Tool approved: ${toolName}`);
                await confirmToolAction(sessionId, toolConf.id, 'allow_once');
                await message.channel.sendTyping();
              } else {
                console.log(`  ↳ ❌ Tool denied: ${toolName}`);
                await confirmToolAction(sessionId, toolConf.id, 'deny');
                await message.reply(`🚫 Tool \`${toolName}\` was denied.`);
              }
            }
          }
        }
      }
    } else if (event.type === 'Error') {
      console.error('  ↳ Goose error:', event.error);
      await message.reply(`❌ Goose error: ${event.error}`);
      return;
    } else if (event.type === 'Finish') {
      console.log('  ↳ Stream finished:', event.reason);
      break;
    }
  }

  // Send any remaining text response
  if (fullResponse) {
    console.log(`  ↳ Response length: ${fullResponse.length} chars`);
    const chunks = splitMessage(fullResponse, 1900);
    for (const chunk of chunks) {
      await message.reply(chunk);
    }
  }
}

function splitMessage(text, maxLength) {
  const chunks = [];
  while (text.length > 0) {
    // Try to split at newline if possible
    let splitIndex = maxLength;
    if (text.length > maxLength) {
      const lastNewline = text.lastIndexOf('\n', maxLength);
      if (lastNewline > maxLength / 2) {
        splitIndex = lastNewline;
      }
    }
    chunks.push(text.slice(0, splitIndex));
    text = text.slice(splitIndex);
  }
  return chunks;
}

client.login(config.discord.token);
