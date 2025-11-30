export interface GenerateRequest {
  storyTitle: string
  acceptanceCriteria: string
  description?: string
  additionalInfo?: string
}

export interface TestCase {
  id: string
  title: string
  steps: string[]
  testData?: string
  expectedResult: string
  category: string
}

export interface GenerateResponse {
  cases: TestCase[]
  model?: string
  promptTokens: number
  completionTokens: number
}

export interface JiraTicket {
  key: string
  summary: string
  description: string
  acceptanceCriteria?: string
  status: string
  type: string
}

export interface JiraTicketResponse {
  success: boolean
  ticket: JiraTicket
}

export interface JiraTicketsListResponse {
  success: boolean
  tickets: string[]
}
