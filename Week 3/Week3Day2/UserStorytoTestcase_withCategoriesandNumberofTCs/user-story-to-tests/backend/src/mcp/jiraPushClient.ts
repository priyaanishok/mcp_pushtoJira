import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { resolve } from 'path';

export class JiraPushMCPClient {
  private client: Client | null = null;
  private transport: StdioClientTransport | null = null;

  async connect() {
    if (this.client) {
      return; // Already connected
    }

    try {
      // Path to the MCP server - go up from backend/src/mcp to user-story-to-tests, then to parent, then to jira-push-mcp-server
      const serverPath = resolve(process.cwd(), '../../jira-push-mcp-server/index.js');
      
      console.log('🔌 Connecting to Jira Push MCP server at:', serverPath);

      this.transport = new StdioClientTransport({
        command: 'node',
        args: [serverPath],
      });

      this.client = new Client(
        {
          name: 'jira-push-client',
          version: '1.0.0',
        },
        {
          capabilities: {},
        }
      );

      await this.client.connect(this.transport);
      console.log('✅ Connected to Jira Push MCP server');
    } catch (error) {
      console.error('❌ Failed to connect to Jira Push MCP server:', error);
      throw error;
    }
  }

  async pushTestCasesToJira(ticketKey: string, testCases: any[], jiraUrl: string, jiraEmail: string, jiraApiToken: string) {
    try {
      // Always reconnect for each request to ensure fresh connection
      if (this.client) {
        await this.disconnect();
      }
      
      await this.connect();

      console.log(`📤 Pushing ${testCases.length} test cases to ${ticketKey}`);

      const result: any = await this.client!.callTool({
        name: 'pushTestCasesToJira',
        arguments: {
          ticketKey,
          testCases,
          jiraUrl,
          jiraEmail,
          jiraApiToken,
        },
      });

      console.log('✅ Test cases pushed successfully');
      return result;
    } catch (error) {
      console.error('❌ Failed to push test cases:', error);
      throw error;
    }
  }

  async disconnect() {
    if (this.client) {
      await this.client.close();
      this.client = null;
      this.transport = null;
      console.log('🔌 Disconnected from Jira Push MCP server');
    }
  }
}

// Singleton instance
export const jiraPushMCPClient = new JiraPushMCPClient();
