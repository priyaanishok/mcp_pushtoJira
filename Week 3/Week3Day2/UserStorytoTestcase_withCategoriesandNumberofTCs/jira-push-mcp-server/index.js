#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import dotenv from 'dotenv';
import fetch from 'node-fetch';
import FormData from 'form-data';
import { Buffer } from 'buffer';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env from the current directory
dotenv.config({ path: join(__dirname, '.env') });

const JIRA_URL = process.env.JIRA_URL;
const JIRA_EMAIL = process.env.JIRA_EMAIL;
const JIRA_API_TOKEN = process.env.JIRA_API_TOKEN;

// Log credentials status to stderr (won't interfere with MCP JSON protocol)
console.error('MCP Server Jira Config:');
console.error('JIRA_URL:', JIRA_URL ? 'SET' : 'NOT SET');
console.error('JIRA_EMAIL:', JIRA_EMAIL ? 'SET' : 'NOT SET');
console.error('JIRA_API_TOKEN:', JIRA_API_TOKEN ? 'SET' : 'NOT SET');

class JiraPushMCPServer {
  constructor() {
    this.server = new Server(
      {
        name: 'jira-push-mcp-server',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupToolHandlers();
    this.setupErrorHandling();
  }

  setupErrorHandling() {
    this.server.onerror = (error) => {
      console.error('[MCP Error]', error);
    };

    process.on('SIGINT', async () => {
      await this.server.close();
      process.exit(0);
    });
  }

  setupToolHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        {
          name: 'convertTestCasesToCSV',
          description: 'Converts test cases JSON array to CSV format string',
          inputSchema: {
            type: 'object',
            properties: {
              testCases: {
                type: 'array',
                description: 'Array of test case objects with category, number, description, expectedResult',
                items: {
                  type: 'object',
                  properties: {
                    category: { type: 'string' },
                    number: { type: 'number' },
                    description: { type: 'string' },
                    expectedResult: { type: 'string' }
                  }
                }
              }
            },
            required: ['testCases'],
          },
        },
        {
          name: 'attachCSVToJiraTicket',
          description: 'Uploads a CSV file as an attachment to a Jira ticket',
          inputSchema: {
            type: 'object',
            properties: {
              ticketKey: {
                type: 'string',
                description: 'Jira ticket key (e.g., SCRUM-1)',
              },
              csvContent: {
                type: 'string',
                description: 'CSV content as a string',
              },
              filename: {
                type: 'string',
                description: 'Name for the CSV file (e.g., test-cases.csv)',
              },
            },
            required: ['ticketKey', 'csvContent', 'filename'],
          },
        },
        {
          name: 'pushTestCasesToJira',
          description: 'Complete workflow: converts test cases to CSV and attaches to Jira ticket',
          inputSchema: {
            type: 'object',
            properties: {
              ticketKey: {
                type: 'string',
                description: 'Jira ticket key (e.g., SCRUM-1)',
              },
              testCases: {
                type: 'array',
                description: 'Array of test case objects',
                items: {
                  type: 'object',
                  properties: {
                    category: { type: 'string' },
                    number: { type: 'number' },
                    description: { type: 'string' },
                    expectedResult: { type: 'string' }
                  }
                }
              },
              jiraUrl: {
                type: 'string',
                description: 'Jira URL (e.g., https://your-domain.atlassian.net)',
              },
              jiraEmail: {
                type: 'string',
                description: 'Jira user email',
              },
              jiraApiToken: {
                type: 'string',
                description: 'Jira API token',
              },
            },
            required: ['ticketKey', 'testCases'],
          },
        },
      ],
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        if (name === 'convertTestCasesToCSV') {
          return await this.convertTestCasesToCSV(args.testCases);
        } else if (name === 'attachCSVToJiraTicket') {
          return await this.attachCSVToJiraTicket(
            args.ticketKey,
            args.csvContent,
            args.filename
          );
        } else if (name === 'pushTestCasesToJira') {
          return await this.pushTestCasesToJira(
            args.ticketKey, 
            args.testCases,
            args.jiraUrl,
            args.jiraEmail,
            args.jiraApiToken
          );
        } else {
          throw new Error(`Unknown tool: ${name}`);
        }
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: `Error: ${error.message}`,
            },
          ],
          isError: true,
        };
      }
    });
  }

  async convertTestCasesToCSV(testCases) {
    try {
      // CSV header
      let csv = 'Category,Test Case Number,Description,Expected Result\n';

      // Add each test case
      for (const tc of testCases) {
        const category = this.escapeCsvField(tc.category || '');
        const number = tc.number || '';
        const description = this.escapeCsvField(tc.description || '');
        const expectedResult = this.escapeCsvField(tc.expectedResult || '');
        
        csv += `${category},${number},${description},${expectedResult}\n`;
      }

      return {
        content: [
          {
            type: 'text',
            text: csv,
          },
        ],
      };
    } catch (error) {
      throw new Error(`Failed to convert test cases to CSV: ${error.message}`);
    }
  }

  escapeCsvField(field) {
    // If field contains comma, newline, or quotes, wrap in quotes and escape quotes
    if (field.includes(',') || field.includes('\n') || field.includes('"')) {
      return `"${field.replace(/"/g, '""')}"`;
    }
    return field;
  }

  async attachCSVToJiraTicket(ticketKey, csvContent, filename, jiraUrl, jiraEmail, jiraApiToken) {
    try {
      // Use passed credentials or fall back to env vars
      const url = jiraUrl || JIRA_URL;
      const email = jiraEmail || JIRA_EMAIL;
      const token = jiraApiToken || JIRA_API_TOKEN;

      if (!url || !email || !token) {
        throw new Error('Jira credentials not configured');
      }

      const attachmentUrl = `${url}/rest/api/3/issue/${ticketKey}/attachments`;
      
      // Create form data with CSV file
      const formData = new FormData();
      const buffer = Buffer.from(csvContent, 'utf-8');
      formData.append('file', buffer, {
        filename: filename,
        contentType: 'text/csv',
      });

      const authHeader = 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64');

      const response = await fetch(attachmentUrl, {
        method: 'POST',
        headers: {
          'Authorization': authHeader,
          'X-Atlassian-Token': 'no-check',
          ...formData.getHeaders(),
        },
        body: formData,
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Jira API error: ${response.status} - ${errorText}`);
      }

      const result = await response.json();

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              success: true,
              message: `Successfully attached ${filename} to ${ticketKey}`,
              attachments: result,
            }, null, 2),
          },
        ],
      };
    } catch (error) {
      throw new Error(`Failed to attach CSV to Jira: ${error.message}`);
    }
  }

  async pushTestCasesToJira(ticketKey, testCases, jiraUrl, jiraEmail, jiraApiToken) {
    try {
      // Step 1: Convert test cases to CSV
      const csvResult = await this.convertTestCasesToCSV(testCases);
      const csvContent = csvResult.content[0].text;

      // Step 2: Generate filename with timestamp
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      const filename = `test-cases-${timestamp}.csv`;

      // Step 3: Attach to Jira with credentials
      const attachResult = await this.attachCSVToJiraTicket(
        ticketKey, 
        csvContent, 
        filename,
        jiraUrl,
        jiraEmail,
        jiraApiToken
      );

      return attachResult;
    } catch (error) {
      throw new Error(`Failed to push test cases to Jira: ${error.message}`);
    }
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('Jira Push MCP server running on stdio');
  }
}

const server = new JiraPushMCPServer();
server.run().catch(console.error);
