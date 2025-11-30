import express from 'express'
import fetch from 'node-fetch'
import { jiraPushMCPClient } from '../mcp/jiraPushClient.js'

export const jiraRouter = express.Router()

// Helper function to get Jira config
function getJiraConfig() {
  return {
    JIRA_URL: process.env.JIRA_URL || 'https://mpadhmapriyaa.atlassian.net',
    JIRA_EMAIL: process.env.JIRA_EMAIL,
    JIRA_API_TOKEN: process.env.JIRA_API_TOKEN
  }
}

// Helper function to extract text from ADF
function extractTextFromADF(adf: any): string {
  if (!adf || !adf.content) return '';
  
  let text = '';
  
  function traverse(node: any) {
    if (node.type === 'text') {
      text += node.text;
    } else if (node.type === 'hardBreak') {
      text += '\n';
    } else if (node.content) {
      node.content.forEach((child: any) => traverse(child));
      if (node.type === 'paragraph') {
        text += '\n';
      }
    }
  }
  
  adf.content.forEach((node: any) => traverse(node));
  return text.trim();
}

// Fetch a specific Jira ticket
jiraRouter.get('/ticket/:ticketKey', async (req: express.Request, res: express.Response): Promise<void> => {
  try {
    const { ticketKey } = req.params
    const { JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN } = getJiraConfig()

    if (!ticketKey) {
      res.status(400).json({
        error: 'Ticket key is required'
      })
      return
    }

    if (!JIRA_EMAIL || !JIRA_API_TOKEN) {
      res.status(500).json({
        error: 'Jira credentials not configured. Please set JIRA_EMAIL and JIRA_API_TOKEN in .env'
      })
      return
    }

    console.log(`📋 Fetching Jira ticket: ${ticketKey}`)

    const auth = Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64')
    const response = await fetch(`${JIRA_URL}/rest/api/3/issue/${ticketKey}`, {
      headers: {
        'Authorization': `Basic ${auth}`,
        'Accept': 'application/json',
      },
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error(`Jira API error: ${response.statusText}`, errorText)
      res.status(response.status).json({
        error: `Failed to fetch ticket: ${response.statusText}`
      })
      return
    }

    const data = await response.json() as any
    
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

    res.json({
      success: true,
      ticket: {
        key: data.key,
        summary: data.fields.summary,
        description: description,
        acceptanceCriteria: acceptanceCriteria,
        status: data.fields.status.name,
        type: data.fields.issuetype.name,
      }
    })
  } catch (error) {
    console.error('Error in Jira ticket route:', error)
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Internal server error'
    })
  }
})

// List Jira tickets
jiraRouter.get('/tickets', async (req: express.Request, res: express.Response): Promise<void> => {
  try {
    const { jql } = req.query
    const { JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN } = getJiraConfig()

    if (!JIRA_EMAIL || !JIRA_API_TOKEN) {
      res.status(500).json({
        error: 'Jira credentials not configured. Please set JIRA_EMAIL and JIRA_API_TOKEN in .env'
      })
      return
    }

    console.log(`📋 Listing Jira tickets with JQL: ${jql || 'default'}`)

    const auth = Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64')
    const jqlQuery = (jql as string) || 'project = SCRUM ORDER BY created DESC'
    const response = await fetch(
      `${JIRA_URL}/rest/api/3/search/jql?jql=${encodeURIComponent(jqlQuery)}&maxResults=50`,
      {
        headers: {
          'Authorization': `Basic ${auth}`,
          'Accept': 'application/json',
        },
      }
    )

    if (!response.ok) {
      const errorText = await response.text()
      console.error(`Jira API error: ${response.statusText}`, errorText)
      res.status(response.status).json({
        error: `Failed to list tickets: ${response.statusText}`
      })
      return
    }

    const data = await response.json() as any

    res.json({
      success: true,
      tickets: data.values?.map((issue: any) => issue.key) || []
    })
  } catch (error) {
    console.error('Error in Jira list route:', error)
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Internal server error'
    })
  }
})

// Push test cases to Jira ticket as CSV attachment via MCP
jiraRouter.post('/push', async (req: express.Request, res: express.Response): Promise<void> => {
  try {
    const { ticketKey, testCases } = req.body

    if (!ticketKey) {
      res.status(400).json({
        error: 'Ticket key is required'
      })
      return
    }

    if (!testCases || !Array.isArray(testCases) || testCases.length === 0) {
      res.status(400).json({
        error: 'Test cases array is required'
      })
      return
    }

    console.log(`📤 Pushing ${testCases.length} test cases to ${ticketKey} via MCP`)

    // Get Jira credentials from environment
    const { JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN } = getJiraConfig()

    if (!JIRA_URL || !JIRA_EMAIL || !JIRA_API_TOKEN) {
      res.status(500).json({
        error: 'Jira credentials not configured'
      })
      return
    }

    // Call the MCP server to push test cases with credentials
    const result: any = await jiraPushMCPClient.pushTestCasesToJira(
      ticketKey, 
      testCases,
      JIRA_URL,
      JIRA_EMAIL,
      JIRA_API_TOKEN
    )

    // Parse the MCP response
    const mcpResponse = result.content?.[0]?.text || ''
    let responseData
    try {
      responseData = JSON.parse(mcpResponse)
    } catch {
      responseData = { message: mcpResponse }
    }

    res.json({
      success: true,
      ...responseData
    })
  } catch (error) {
    console.error('Error in Jira push route:', error)
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to push test cases to Jira'
    })
  }
})
