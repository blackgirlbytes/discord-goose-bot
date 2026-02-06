# Discord Goose Bot

A Discord bot that provides a chat interface to [Goose](https://github.com/block/goose).

## Features

- DM the bot or @mention it in a channel
- Allowlist-based access control
- Approval flow for tool execution (✅/❌ reactions)

## Setup

1. Create a Discord bot at https://discord.com/developers/applications
2. Enable MESSAGE CONTENT INTENT in Bot settings
3. Copy `.env.example` to `.env` and fill in values
4. Start goosed on a separate port:
   ```bash
   GOOSE_PORT=3001 GOOSE_SERVER__SECRET_KEY=your-secret goosed agent
   ```
5. Start the bot:
   ```bash
   npm install
   npm start
   ```

## Invite URL

Replace `YOUR_CLIENT_ID` with your bot's application ID:
```
https://discord.com/api/oauth2/authorize?client_id=YOUR_CLIENT_ID&permissions=274877975552&scope=bot
```

## Configuration

| Variable | Description |
|----------|-------------|
| `DISCORD_TOKEN` | Bot token from Discord Developer Portal |
| `DISCORD_ALLOWED_USERS` | Comma-separated Discord user IDs |
| `GOOSE_URL` | Goosed server URL (default: `http://localhost:3001`) |
| `GOOSE_SECRET_KEY` | Secret key for goosed authentication |
| `APPROVAL_TIMEOUT_MS` | Timeout for tool approval (default: 60000) |

## Usage

- **DM the bot**: Send a direct message to interact with Goose
- **@mention**: Mention the bot in a channel to interact with Goose
- **Tool approval**: When Goose wants to use a tool, react with ✅ to approve or ❌ to deny
