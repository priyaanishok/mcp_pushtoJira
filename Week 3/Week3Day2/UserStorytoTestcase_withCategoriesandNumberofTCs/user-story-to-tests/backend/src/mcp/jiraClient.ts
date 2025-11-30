import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

interface JiraTicket {
  key: string
  summary: string
  description: string
  acceptanceCriteria?: string
  status: string
  type: string
}

export class JiraMCPClient {
  private client: Client | null = null
  private transport: StdioClientTransport | null = null
  private mcpServerPath: string

  constructor() {
    this.mcpServerPath = process.env.JIRA_MCP_SERVER_PATH || ''
    
    if (!this.mcpServerPath) {
      console.warn('JIRA_MCP_SERVER_PATH not found in environment variables')
    } else {
      console.log(`Jira MCP Server path configured: ${this.mcpServerPath}`)
    }
  }

  async connect(): Promise<void> {
    if (this.client) {
      return // Already connected
    }

    try {
      this.transport = new StdioClientTransport({
        command: 'node',
        args: [this.mcpServerPath],
      })

      this.client = new Client(
        {
          name: 'user-story-to-tests-client',
          version: '1.0.0',
        },
        {
          capabilities: {},
        }
      )

      await this.client.connect(this.transport)
      console.log('✅ Connected to Jira MCP Server')
    } catch (error) {
      console.error('❌ Failed to connect to Jira MCP Server:', error)
      throw new Error('Failed to connect to Jira MCP Server')
    }
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.close()
      this.client = null
      this.transport = null
      console.log('Disconnected from Jira MCP Server')
    }
  }

  async fetchTicket(ticketKey: string): Promise<JiraTicket> {
    if (!this.client) {
      await this.connect()
    }

    try {
      // Call the MCP server's tool to fetch Jira ticket
      const response = await this.client!.callTool({
        name: 'fetch_jira_ticket',
        arguments: {
          ticketKey: ticketKey.trim().toUpperCase(),
        },
      })

      // Parse the response
      const ticketData = (response as any).content[0]
      
      if (ticketData.type === 'text') {
        const data = JSON.parse(ticketData.text)
        
        return {
          key: data.key || ticketKey,
          summary: data.summary || data.fields?.summary || '',
          description: data.description || data.fields?.description || '',
          acceptanceCriteria: data.acceptanceCriteria || data.fields?.customfield_acceptance_criteria || '',
          status: data.status || data.fields?.status?.name || '',
          type: data.type || data.fields?.issuetype?.name || '',
        }
      }

      throw new Error('Invalid response format from MCP server')
    } catch (error) {
      console.error('❌ Error fetching Jira ticket:', error)
      throw new Error(`Failed to fetch ticket ${ticketKey}: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  async listTickets(jql?: string): Promise<string[]> {
    if (!this.client) {
      await this.connect()
    }

    try {
      const response = await this.client!.callTool({
        name: 'list_jira_tickets',
        arguments: {
          jql: jql || 'project = DEMO ORDER BY created DESC',
          maxResults: 50,
        },
      })

      const listData = (response as any).content[0]
      
      if (listData.type === 'text') {
        const data = JSON.parse(listData.text)
        return data.issues?.map((issue: any) => issue.key) || []
      }

      return []
    } catch (error) {
      console.error('❌ Error listing Jira tickets:', error)
      throw new Error('Failed to list Jira tickets')
    }
  }
}
