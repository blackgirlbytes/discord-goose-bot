import 'dotenv/config';

export const config = {
  discord: {
    token: process.env.DISCORD_TOKEN,
    allowedUsers: (process.env.DISCORD_ALLOWED_USERS || '').split(',').filter(Boolean),
  },
  goose: {
    url: process.env.GOOSE_URL || 'http://localhost:3001',
    secretKey: process.env.GOOSE_SECRET_KEY || 'test',
    provider: process.env.GOOSE_PROVIDER || 'openrouter',
    model: process.env.GOOSE_MODEL || 'anthropic/claude-sonnet-4',
  },
  approvalTimeoutMs: parseInt(process.env.APPROVAL_TIMEOUT_MS || '60000', 10),
};
