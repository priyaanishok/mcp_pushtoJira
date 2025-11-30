import { GenerateRequest, GenerateResponse, JiraTicketResponse, JiraTicketsListResponse } from './types'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8090/api'

export async function generateTests(request: GenerateRequest): Promise<GenerateResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/generate-tests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`)
    }

    const data: GenerateResponse = await response.json()
    return data
  } catch (error) {
    console.error('Error generating tests:', error)
    throw error instanceof Error ? error : new Error('Unknown error occurred')
  }
}

export async function fetchJiraTicket(ticketKey: string): Promise<JiraTicketResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/jira/ticket/${encodeURIComponent(ticketKey)}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`)
    }

    const data: JiraTicketsListResponse = await response.json()
    return data
  } catch (error) {
    console.error('Error listing Jira tickets:', error)
    throw error instanceof Error ? error : new Error('Failed to list Jira tickets')
  }
}

export async function pushTestCasesToJira(ticketKey: string, testCases: any[]): Promise<any> {
  try {
    const response = await fetch(`${API_BASE_URL}/jira/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ticketKey, testCases }),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`)
    }

    const data = await response.json()
    return data
  } catch (error) {
    console.error('Error pushing test cases to Jira:', error)
    throw error instanceof Error ? error : new Error('Failed to push test cases to Jira')
  }
}

export async function listJiraTickets(jql?: string): Promise<JiraTicketsListResponse> {
  try {
    const url = new URL(`${API_BASE_URL}/jira/tickets`)
    if (jql) {
      url.searchParams.append('jql', jql)
    }

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`)
    }

    const data: JiraTicketsListResponse = await response.json()
    return data
  } catch (error) {
    console.error('Error listing Jira tickets:', error)
    throw error instanceof Error ? error : new Error('Failed to list Jira tickets')
  }
}