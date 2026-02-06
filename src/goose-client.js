import { config } from './config.js';

const headers = {
  'Content-Type': 'application/json',
  'X-Secret-Key': config.goose.secretKey,
};

export async function startSession(workingDir = process.cwd()) {
  const response = await fetch(`${config.goose.url}/agent/start`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ working_dir: workingDir }),
  });
  
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to start session: ${response.status} - ${text}`);
  }
  
  const session = await response.json();
  
  // Set the provider after starting the session
  await setProvider(session.id);
  
  // Set all tools to require approval
  await setAllToolsToAskBefore(session.id);
  
  return session;
}

/**
 * Set all tools to require approval before execution
 */
async function setAllToolsToAskBefore(sessionId) {
  try {
    // Wait a moment for extensions to load
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Get list of available tools
    const tools = await getTools(sessionId);
    
    if (tools.length > 0) {
      const toolNames = tools.map(t => t.name);
      await setToolPermissions(toolNames, 'ask_before');
      console.log(`  ↳ Set ${toolNames.length} tools to require approval`);
    }
  } catch (error) {
    console.log('  ↳ Could not set tool permissions:', error.message);
  }
}

export async function setProvider(sessionId) {
  const response = await fetch(`${config.goose.url}/agent/update_provider`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      session_id: sessionId,
      provider: config.goose.provider,
      model: config.goose.model,
    }),
  });
  
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to set provider: ${response.status} - ${text}`);
  }
}

export async function resumeSession(sessionId) {
  const response = await fetch(`${config.goose.url}/agent/resume`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ 
      session_id: sessionId,
      load_model_and_extensions: true,
    }),
  });
  
  if (!response.ok) {
    throw new Error(`Failed to resume session: ${response.status}`);
  }
  
  return response.json();
}

export async function sendMessage(sessionId, userMessage) {
  const response = await fetch(`${config.goose.url}/reply`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      session_id: sessionId,
      user_message: {
        role: 'user',
        created: Math.floor(Date.now() / 1000),
        content: [{ type: 'text', text: userMessage }],
        metadata: { userVisible: true, agentVisible: true },
      },
    }),
  });
  
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to send message: ${response.status} - ${text}`);
  }
  
  return response; // Returns SSE stream
}

export async function stopSession(sessionId) {
  const response = await fetch(`${config.goose.url}/agent/stop`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ session_id: sessionId }),
  });
  
  return response.ok;
}

/**
 * Respond to a tool confirmation request (approve/deny)
 * @param {string} sessionId - The session ID
 * @param {string} toolRequestId - The tool request ID to confirm
 * @param {string} action - One of: 'allow_once', 'always_allow', 'deny'
 */
export async function confirmToolAction(sessionId, toolRequestId, action) {
  const response = await fetch(`${config.goose.url}/action-required/tool-confirmation`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: toolRequestId,
      principal_type: 'Tool',
      action: action,
      session_id: sessionId,
    }),
  });
  
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to confirm tool action: ${response.status} - ${text}`);
  }
  
  return response.json();
}

/**
 * Set tool permissions to require approval
 * @param {string[]} toolNames - List of tool names to set to "ask_before"
 */
export async function setToolPermissions(toolNames, permission = 'ask_before') {
  const toolPermissions = toolNames.map(name => ({
    tool_name: name,
    permission: permission,
  }));
  
  const response = await fetch(`${config.goose.url}/config/permissions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ tool_permissions: toolPermissions }),
  });
  
  if (!response.ok) {
    const text = await response.text();
    console.error(`Failed to set tool permissions: ${response.status} - ${text}`);
  }
}

/**
 * Get list of available tools for a session
 */
export async function getTools(sessionId) {
  const response = await fetch(`${config.goose.url}/agent/tools?session_id=${sessionId}`, {
    method: 'GET',
    headers,
  });
  
  if (!response.ok) {
    return [];
  }
  
  return response.json();
}
