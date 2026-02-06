import { EmbedBuilder } from 'discord.js';
import { config } from './config.js';

/**
 * Request approval for a tool execution via Discord reactions
 * @param {Message} message - The Discord message to reply to
 * @param {Object} toolRequest - The tool request from Goose
 * @returns {Promise<boolean>} - Whether the tool was approved
 */
export async function requestApproval(message, toolRequest) {
  const toolName = toolRequest.name || 'unknown';
  const toolArgs = toolRequest.arguments || toolRequest.input || {};
  
  // Format arguments for display
  let argsDisplay = '';
  try {
    argsDisplay = JSON.stringify(toolArgs, null, 2);
    if (argsDisplay.length > 1000) {
      argsDisplay = argsDisplay.slice(0, 1000) + '\n... (truncated)';
    }
  } catch {
    argsDisplay = String(toolArgs);
  }

  const embed = new EmbedBuilder()
    .setTitle('🔧 Tool Execution Request')
    .setDescription(`Goose wants to run: **${toolName}**`)
    .addFields(
      { name: 'Arguments', value: `\`\`\`json\n${argsDisplay}\n\`\`\`` }
    )
    .setColor(0xFFA500) // Orange
    .setFooter({ text: 'React with ✅ to approve or ❌ to deny' });

  const approvalMsg = await message.reply({ embeds: [embed] });
  
  // Add reactions
  await approvalMsg.react('✅');
  await approvalMsg.react('❌');

  // Wait for reaction from allowed user
  const filter = (reaction, user) => {
    return ['✅', '❌'].includes(reaction.emoji.name) && 
           config.discord.allowedUsers.includes(user.id) &&
           !user.bot;
  };

  try {
    const collected = await approvalMsg.awaitReactions({
      filter,
      max: 1,
      time: config.approvalTimeoutMs,
      errors: ['time'],
    });

    const reaction = collected.first();
    const approved = reaction?.emoji.name === '✅';
    
    // Update embed to show result
    const resultEmbed = EmbedBuilder.from(embed)
      .setColor(approved ? 0x00FF00 : 0xFF0000) // Green or Red
      .setFooter({ text: approved ? '✅ Approved' : '❌ Denied' });
    
    await approvalMsg.edit({ embeds: [resultEmbed] });
    
    return approved;
  } catch (error) {
    // Timeout - treat as denied
    const timeoutEmbed = EmbedBuilder.from(embed)
      .setColor(0xFF0000)
      .setFooter({ text: '⏱️ Timed out - denied' });
    
    await approvalMsg.edit({ embeds: [timeoutEmbed] });
    return false;
  }
}
