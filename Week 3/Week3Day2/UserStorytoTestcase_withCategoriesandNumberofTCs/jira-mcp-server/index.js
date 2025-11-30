#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import fetch from 'node-fetch';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Load environment variables from .env file
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: join(__dirname, '.env') });

// Jira configuration from environment variables
const JIRA_URL = process.env.JIRA_URL || 'https://your-domain.atlassian.net';
const JIRA_EMAIL = process.env.JIRA_EMAIL;
const JIRA_API_TOKEN = process.env.JIRA_API_TOKEN;

// Validate configuration
if (!JIRA_EMAIL || !JIRA_API_TOKEN) {
  console.error('Error: JIRA_EMAIL and JIRA_API_TOKEN environment variables are required');
  console.error('Please set them in your .env file or environment');
  process.exit(1);
}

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

// Register tools list handler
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

// Register tool call handler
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
      
      // Extract description text from Atlassian Document Format (ADF)
      let description = '';
      if (data.fields.description && data.fields.description.content) {
        description = extractTextFromADF(data.fields.description);
      }

      // Try to find acceptance criteria in common custom fields
      let acceptanceCriteria = '';
      const commonAcceptanceCriteriaFields = [
        'customfield_10000',
        'customfield_10001',
        'customfield_10002',
        'customfield_10100',
        'customfield_10101'
      ];

      for (const field of commonAcceptanceCriteriaFields) {
        if (data.fields[field]) {
          if (typeof data.fields[field] === 'string') {
            acceptanceCriteria = data.fields[field];
            break;
          } else if (data.fields[field].content) {
            acceptanceCriteria = extractTextFromADF(data.fields[field]);
            break;
          }
        }
      }
      
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              key: data.key,
              summary: data.fields.summary,
              description: description,
              acceptanceCriteria: acceptanceCriteria,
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

// Helper function to extract plain text from Atlassian Document Format (ADF)
function extractTextFromADF(adf) {
  if (!adf || !adf.content) return '';
  
  let text = '';
  
  function traverse(node) {
    if (node.type === 'text') {
      text += node.text;
    } else if (node.type === 'hardBreak') {
      text += '\n';
    } else if (node.content) {
      node.content.forEach(child => traverse(child));
      if (node.type === 'paragraph') {
        text += '\n';
      }
    }
  }
  
  adf.content.forEach(node => traverse(node));
  return text.trim();
}

// Start the server
const transport = new StdioServerTransport();
await server.connect(transport);
console.error('Jira MCP Server running on stdio');
