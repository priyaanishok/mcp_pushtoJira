# Jira MCP Server Setup Guide

## Option 1: Create a Simple Jira MCP Server

Create a new directory for your Jira MCP server:

```bash
mkdir jira-mcp-server
cd jira-mcp-server
npm init -y
npm install @modelcontextprotocol/sdk node-fetch @types/node
```

Create `index.js`:

```javascript
#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import fetch from 'node-fetch';

// Jira configuration from environment variables
const JIRA_URL = process.env.JIRA_URL || 'https://your-domain.atlassian.net';
const JIRA_EMAIL = process.env.JIRA_EMAIL;
const JIRA_API_TOKEN = process.env.JIRA_API_TOKEN;

// Create MCP server
const server = new Server(
  {
    name: 'jira-mcp-server',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Tool: Fetch Jira Ticket
server.setRequestHandler('tools/list', async () => {
  return {
    tools: [
      {
        name: 'fetch_jira_ticket',
        description: 'Fetch details of a specific Jira ticket',
        inputSchema: {
          type: 'object',
          properties: {
            ticketKey: {
              type: 'string',
              description: 'The Jira ticket key (e.g., PROJ-123)',
            },
          },
          required: ['ticketKey'],
        },
      },
      {
        name: 'list_jira_tickets',
        description: 'List Jira tickets using JQL',
        inputSchema: {
          type: 'object',
          properties: {
            jql: {
              type: 'string',
              description: 'JQL query string',
            },
            maxResults: {
              type: 'number',
              description: 'Maximum number of results',
              default: 50,
            },
          },
        },
      },
    ],
  };
});

server.setRequestHandler('tools/call', async (request) => {
  const { name, arguments: args } = request.params;

  if (name === 'fetch_jira_ticket') {
    const { ticketKey } = args;
    
    try {
      const auth = Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');
      const response = await fetch(`${JIRA_URL}/rest/api/3/issue/${ticketKey}`, {
        headers: {
          'Authorization': `Basic ${auth}`,
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch ticket: ${response.statusText}`);
      }

      const data = await response.json();
      
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              key: data.key,
              summary: data.fields.summary,
              description: data.fields.description || '',
              acceptanceCriteria: data.fields.customfield_10000 || '', // Adjust field ID
              status: data.fields.status.name,
              type: data.fields.issuetype.name,
            }),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ error: error.message }),
          },
        ],
        isError: true,
      };
    }
  }

  if (name === 'list_jira_tickets') {
    const { jql = 'ORDER BY created DESC', maxResults = 50 } = args;
    
    try {
      const auth = Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');
      const response = await fetch(
        `${JIRA_URL}/rest/api/3/search?jql=${encodeURIComponent(jql)}&maxResults=${maxResults}`,
        {
          headers: {
            'Authorization': `Basic ${auth}`,
            'Accept': 'application/json',
          },
        }
      );

      if (!response.ok) {
        throw new Error(`Failed to list tickets: ${response.statusText}`);
      }

      const data = await response.json();
      
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              issues: data.issues.map(issue => ({
                key: issue.key,
                summary: issue.fields.summary,
              })),
            }),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ error: error.message }),
          },
        ],
        isError: true,
      };
    }
  }

  throw new Error(`Unknown tool: ${name}`);
});

// Start the server
const transport = new StdioServerTransport();
await server.connect(transport);
console.error('Jira MCP Server running on stdio');
```

Update `package.json`:

```json
{
  "type": "module",
  "main": "index.js",
  "bin": {
    "jira-mcp-server": "./index.js"
  }
}
```

Create `.env` file in jira-mcp-server:

```
JIRA_URL=https://your-domain.atlassian.net
JIRA_EMAIL=your-email@example.com
JIRA_API_TOKEN=your-api-token
```

Make it executable:

```bash
chmod +x index.js
```

## Option 2: Use Existing MCP Server

Check if there are existing Jira MCP servers on:
- GitHub: https://github.com/topics/mcp-server
- MCP Registry: https://github.com/modelcontextprotocol/servers

## Configure Your Application

After creating the server, update the `.env` file in your user-story-to-tests project:

```
JIRA_MCP_SERVER_PATH=/full/path/to/jira-mcp-server/index.js
```

## Getting Jira API Token

1. Log in to https://id.atlassian.com/manage-profile/security/api-tokens
2. Click "Create API token"
3. Give it a label and copy the token
4. Use this token in your Jira MCP server's .env file

## Testing

Test the MCP server independently:
```bash
node index.js
```

Then test with your application by starting it and trying to fetch a Jira ticket.
