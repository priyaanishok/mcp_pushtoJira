import { useState } from 'react'
import { generateTests, fetchJiraTicket, listJiraTickets, pushTestCasesToJira } from './api'
import { GenerateRequest, GenerateResponse, TestCase } from './types'

function App() {
  const [formData, setFormData] = useState<GenerateRequest>({
    storyTitle: '',
    acceptanceCriteria: '',
    description: '',
    additionalInfo: ''
  })
  const [results, setResults] = useState<GenerateResponse | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [expandedTestCases, setExpandedTestCases] = useState<Set<string>>(new Set())
  const [isPushingToJira, setIsPushingToJira] = useState<boolean>(false)
  const [jiraSuccess, setJiraSuccess] = useState<string | null>(null)
  const [jiraTicketKey, setJiraTicketKey] = useState<string>('')
  const [isFetchingTicket, setIsFetchingTicket] = useState<boolean>(false)
  const [availableTickets, setAvailableTickets] = useState<string[]>([])
  const [showTicketDropdown, setShowTicketDropdown] = useState<boolean>(false)

  const toggleTestCaseExpansion = (testCaseId: string) => {
    const newExpanded = new Set(expandedTestCases)
    if (newExpanded.has(testCaseId)) {
      newExpanded.delete(testCaseId)
    } else {
      newExpanded.add(testCaseId)
    }
    setExpandedTestCases(newExpanded)
  }

  const handleInputChange = (field: keyof GenerateRequest, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!formData.storyTitle.trim() || !formData.acceptanceCriteria.trim()) {
      setError('Story Title and Acceptance Criteria are required')
      return
    }

    setIsLoading(true)
    setError(null)
    setJiraSuccess(null)
    
    try {
      const response = await generateTests(formData)
      setResults(response)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate tests')
    } finally {
      setIsLoading(false)
    }
  }

  const handlePushToJira = async () => {
    if (!results) {
      setError('No test cases to push')
      return
    }

    if (!jiraTicketKey.trim()) {
      setError('Please enter or fetch a Jira ticket key first')
      return
    }

    setIsPushingToJira(true)
    setError(null)
    setJiraSuccess(null)

    try {
      // Convert test cases to the format expected by MCP server
      const testCasesForMCP = results.cases.map(tc => ({
        category: tc.category,
        number: tc.number,
        description: tc.description,
        expectedResult: tc.expectedResult
      }))

      // Call the backend to push via MCP
      const response = await pushTestCasesToJira(jiraTicketKey.trim(), testCasesForMCP)
      
      setJiraSuccess(response.message || `Successfully pushed ${results.cases.length} test case(s) as CSV to ${jiraTicketKey}!`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to push to Jira')
    } finally {
      setIsPushingToJira(false)
    }
  }

  const handleFetchJiraTicket = async () => {
    if (!jiraTicketKey.trim()) {
      setError('Please enter a Jira ticket key')
      return
    }

    setIsFetchingTicket(true)
    setError(null)
    setJiraSuccess(null)

    try {
      const response = await fetchJiraTicket(jiraTicketKey.trim())
      const ticket = response.ticket

      // Populate the form fields with ticket data
      setFormData({
        storyTitle: ticket.summary || '',
        acceptanceCriteria: ticket.acceptanceCriteria || ticket.description || '',
        description: ticket.description || '',
        additionalInfo: `Jira Ticket: ${ticket.key}\nStatus: ${ticket.status}\nType: ${ticket.type}`
      })

      setJiraSuccess(`Successfully loaded ticket ${ticket.key}`)
      setShowTicketDropdown(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch Jira ticket')
    } finally {
      setIsFetchingTicket(false)
    }
  }

  const handleListJiraTickets = async () => {
    setError(null)

    try {
      const response = await listJiraTickets()
      setAvailableTickets(response.tickets)
      setShowTicketDropdown(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to list Jira tickets')
    }
  }

  const handleSelectTicket = (ticketKey: string) => {
    setJiraTicketKey(ticketKey)
    setShowTicketDropdown(false)
  }

  return (
    <div>
      <style>{`
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }
        
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;
          background-color: #f5f5f5;
          color: #333;
          line-height: 1.6;
        }
        
        .container {
          max-width: 95%;
          width: 100%;
          margin: 0 auto;
          padding: 20px;
          min-height: 100vh;
        }
        
        @media (min-width: 768px) {
          .container {
            max-width: 90%;
            padding: 30px;
          }
        }
        
        @media (min-width: 1024px) {
          .container {
            max-width: 85%;
            padding: 40px;
          }
        }
        
        @media (min-width: 1440px) {
          .container {
            max-width: 1800px;
            padding: 50px;
          }
        }
        
        .header {
          text-align: center;
          margin-bottom: 40px;
        }
        
        .title {
          font-size: 2.5rem;
          color: #2c3e50;
          margin-bottom: 10px;
        }
        
        .subtitle {
          color: #666;
          font-size: 1.1rem;
        }
        
        .form-container {
          background: white;
          border-radius: 8px;
          padding: 30px;
          box-shadow: 0 2px 10px rgba(0,0,0,0.1);
          margin-bottom: 30px;
        }
        
        .form-group {
          margin-bottom: 20px;
        }
        
        .form-label {
          display: block;
          font-weight: 600;
          margin-bottom: 8px;
          color: #2c3e50;
        }
        
        .form-input, .form-textarea {
          width: 100%;
          padding: 12px;
          border: 2px solid #e1e8ed;
          border-radius: 6px;
          font-size: 14px;
          transition: border-color 0.2s;
        }
        
        .form-input:focus, .form-textarea:focus {
          outline: none;
          border-color: #3498db;
        }
        
        .form-textarea {
          resize: vertical;
          min-height: 100px;
        }
        
        .submit-btn {
          background: #3498db;
          color: white;
          border: none;
          padding: 12px 24px;
          border-radius: 6px;
          font-size: 16px;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.2s;
        }
        
        .submit-btn:hover:not(:disabled) {
          background: #2980b9;
        }
        
        .submit-btn:disabled {
          background: #bdc3c7;
          cursor: not-allowed;
        }

        .jira-btn {
          background: #0052cc;
          color: white;
          border: none;
          padding: 14px 28px;
          border-radius: 6px;
          font-size: 16px;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.2s;
          margin-top: 20px;
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }

        .jira-btn:hover:not(:disabled) {
          background: #0747a6;
        }

        .jira-btn:disabled {
          background: #bdc3c7;
          cursor: not-allowed;
        }

        .success-banner {
          background: #27ae60;
          color: white;
          padding: 15px;
          border-radius: 6px;
          margin-top: 20px;
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .jira-fetch-section {
          background: #f0f7ff;
          border: 2px solid #0052cc;
          border-radius: 8px;
          padding: 20px;
          margin-bottom: 30px;
        }

        .jira-fetch-header {
          font-size: 1.2rem;
          font-weight: 600;
          color: #0052cc;
          margin-bottom: 15px;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .jira-input-group {
          display: flex;
          gap: 10px;
          margin-bottom: 10px;
        }

        .jira-input {
          flex: 1;
          padding: 12px;
          border: 2px solid #0052cc;
          border-radius: 6px;
          font-size: 14px;
          transition: border-color 0.2s;
        }

        .jira-input:focus {
          outline: none;
          border-color: #0747a6;
        }

        .jira-fetch-btn {
          background: #0052cc;
          color: white;
          border: none;
          padding: 12px 24px;
          border-radius: 6px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.2s;
          white-space: nowrap;
        }

        .jira-fetch-btn:hover:not(:disabled) {
          background: #0747a6;
        }

        .jira-fetch-btn:disabled {
          background: #bdc3c7;
          cursor: not-allowed;
        }

        .jira-list-btn {
          background: white;
          color: #0052cc;
          border: 2px solid #0052cc;
          padding: 12px 24px;
          border-radius: 6px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
          white-space: nowrap;
        }

        .jira-list-btn:hover {
          background: #f0f7ff;
        }

        .ticket-dropdown {
          background: white;
          border: 2px solid #0052cc;
          border-radius: 6px;
          margin-top: 10px;
          max-height: 200px;
          overflow-y: auto;
          box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }

        .ticket-item {
          padding: 12px;
          cursor: pointer;
          border-bottom: 1px solid #e1e8ed;
          transition: background-color 0.2s;
        }

        .ticket-item:last-child {
          border-bottom: none;
        }

        .ticket-item:hover {
          background: #f0f7ff;
        }

        .ticket-item-key {
          font-weight: 600;
          color: #0052cc;
        }
        
        .error-banner {
          background: #e74c3c;
          color: white;
          padding: 15px;
          border-radius: 6px;
          margin-bottom: 20px;
        }
        
        .loading {
          text-align: center;
          padding: 40px;
          color: #666;
          font-size: 18px;
        }
        
        .results-container {
          background: white;
          border-radius: 8px;
          padding: 30px;
          box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }
        
        .results-header {
          margin-bottom: 20px;
          padding-bottom: 15px;
          border-bottom: 2px solid #e1e8ed;
        }
        
        .results-title {
          font-size: 1.8rem;
          color: #2c3e50;
          margin-bottom: 10px;
        }
        
        .results-meta {
          color: #666;
          font-size: 14px;
        }
        
        .table-container {
          overflow-x: auto;
        }
        
        .results-table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 20px;
        }
        
        .results-table th,
        .results-table td {
          padding: 12px;
          text-align: left;
          border-bottom: 1px solid #e1e8ed;
        }
        
        .results-table th {
          background: #f8f9fa;
          font-weight: 600;
          color: #2c3e50;
        }
        
        .results-table tr:hover {
          background: #f8f9fa;
        }
        
        .category-positive { color: #27ae60; font-weight: 600; }
        .category-negative { color: #e74c3c; font-weight: 600; }
        .category-edge { color: #f39c12; font-weight: 600; }
        .category-authorization { color: #9b59b6; font-weight: 600; }
        .category-non-functional { color: #34495e; font-weight: 600; }
        
        .test-case-id {
          cursor: pointer;
          color: #3498db;
          font-weight: 600;
          padding: 8px 12px;
          border-radius: 4px;
          transition: background-color 0.2s;
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }
        
        .test-case-id:hover {
          background: #f8f9fa;
        }
        
        .test-case-id.expanded {
          background: #e3f2fd;
          color: #1976d2;
        }
        
        .expand-icon {
          font-size: 10px;
          transition: transform 0.2s;
        }
        
        .expand-icon.expanded {
          transform: rotate(90deg);
        }
        
        .expanded-details {
          margin-top: 15px;
          background: #fafbfc;
          border: 1px solid #e1e8ed;
          border-radius: 8px;
          padding: 20px;
        }
        
        .step-item {
          background: white;
          border: 1px solid #e1e8ed;
          border-radius: 6px;
          padding: 15px;
          margin-bottom: 12px;
          box-shadow: 0 1px 3px rgba(0,0,0,0.05);
        }
        
        .step-header {
          display: grid;
          grid-template-columns: 80px 1fr 1fr 1fr;
          gap: 15px;
          align-items: start;
        }
        
        .step-id {
          font-weight: 600;
          color: #2c3e50;
          background: #f8f9fa;
          padding: 4px 8px;
          border-radius: 4px;
          text-align: center;
          font-size: 12px;
        }
        
        .step-description {
          color: #2c3e50;
          line-height: 1.5;
        }
        
        .step-test-data {
          color: #666;
          font-style: italic;
          font-size: 14px;
        }
        
        .step-expected {
          color: #27ae60;
          font-weight: 500;
          font-size: 14px;
        }
        
        .step-labels {
          display: grid;
          grid-template-columns: 80px 1fr 1fr 1fr;
          gap: 15px;
          margin-bottom: 10px;
          font-weight: 600;
          color: #666;
          font-size: 12px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
      `}</style>
      
      <div className="container">
        <div className="header">
          <h1 className="title">User Story to Tests</h1>
          <p className="subtitle">Generate comprehensive test cases from your user stories</p>
        </div>

        {/* Jira Ticket Fetch Section */}
        <div className="jira-fetch-section">
          <div className="jira-fetch-header">
            📋 Load from Jira Ticket
          </div>
          <div className="jira-input-group">
            <input
              type="text"
              className="jira-input"
              value={jiraTicketKey}
              onChange={(e) => setJiraTicketKey(e.target.value.toUpperCase())}
              placeholder="Enter Jira ticket key (e.g., PROJ-123)"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleFetchJiraTicket()
                }
              }}
            />
            <button
              onClick={handleFetchJiraTicket}
              className="jira-fetch-btn"
              disabled={isFetchingTicket || !jiraTicketKey.trim()}
            >
              {isFetchingTicket ? 'Fetching...' : 'Fetch Ticket'}
            </button>
            <button
              onClick={handleListJiraTickets}
              className="jira-list-btn"
            >
              📜 List Tickets
            </button>
          </div>

          {showTicketDropdown && availableTickets.length > 0 && (
            <div className="ticket-dropdown">
              {availableTickets.map((ticket) => (
                <div
                  key={ticket}
                  className="ticket-item"
                  onClick={() => handleSelectTicket(ticket)}
                >
                  <span className="ticket-item-key">{ticket}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        
        <form onSubmit={handleSubmit} className="form-container">
          <div className="form-group">
            <label htmlFor="storyTitle" className="form-label">
              Story Title *
            </label>
            <input
              type="text"
              id="storyTitle"
              className="form-input"
              value={formData.storyTitle}
              onChange={(e) => handleInputChange('storyTitle', e.target.value)}
              placeholder="Enter the user story title..."
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="description" className="form-label">
              Description
            </label>
            <textarea
              id="description"
              className="form-textarea"
              value={formData.description}
              onChange={(e) => handleInputChange('description', e.target.value)}
              placeholder="Additional description (optional)..."
            />
          </div>
          
          <div className="form-group">
            <label htmlFor="acceptanceCriteria" className="form-label">
              Acceptance Criteria *
            </label>
            <textarea
              id="acceptanceCriteria"
              className="form-textarea"
              value={formData.acceptanceCriteria}
              onChange={(e) => handleInputChange('acceptanceCriteria', e.target.value)}
              placeholder="Enter the acceptance criteria..."
              required
            />
          </div>
          
          <div className="form-group">
            <label htmlFor="additionalInfo" className="form-label">
              Additional Info
            </label>
            <textarea
              id="additionalInfo"
              className="form-textarea"
              value={formData.additionalInfo}
              onChange={(e) => handleInputChange('additionalInfo', e.target.value)}
              placeholder="Any additional information (optional)..."
            />
          </div>
          
          <button
            type="submit"
            className="submit-btn"
            disabled={isLoading}
          >
            {isLoading ? 'Generating...' : 'Generate'}
          </button>
        </form>

        {error && (
          <div className="error-banner">
            {error}
          </div>
        )}

        {isLoading && (
          <div className="loading">
            Generating test cases...
          </div>
        )}

        {results && (
          <div className="results-container">
            <div className="results-header">
              <h2 className="results-title">Generated Test Cases</h2>
              <div className="results-meta">
                {results.cases.length} test case(s) generated
                {results.model && ` • Model: ${results.model}`}
                {results.promptTokens > 0 && ` • Tokens: ${results.promptTokens + results.completionTokens}`}
              </div>
            </div>
            
            <div className="table-container">
              <table className="results-table">
                <thead>
                  <tr>
                    <th>Test Case ID</th>
                    <th>Title</th>
                    <th>Category</th>
                    <th>Expected Result</th>
                  </tr>
                </thead>
                <tbody>
                  {results.cases.map((testCase: TestCase) => (
                    <>
                      <tr key={testCase.id}>
                        <td>
                          <div 
                            className={`test-case-id ${expandedTestCases.has(testCase.id) ? 'expanded' : ''}`}
                            onClick={() => toggleTestCaseExpansion(testCase.id)}
                          >
                            <span className={`expand-icon ${expandedTestCases.has(testCase.id) ? 'expanded' : ''}`}>
                              ▶
                            </span>
                            {testCase.id}
                          </div>
                        </td>
                        <td>{testCase.title}</td>
                        <td>
                          <span className={`category-${testCase.category.toLowerCase()}`}>
                            {testCase.category}
                          </span>
                        </td>
                        <td>{testCase.expectedResult}</td>
                      </tr>
                      {expandedTestCases.has(testCase.id) && (
                        <tr key={`${testCase.id}-details`}>
                          <td colSpan={4}>
                            <div className="expanded-details">
                              <h4 style={{marginBottom: '15px', color: '#2c3e50'}}>Test Steps for {testCase.id}</h4>
                              <div className="step-labels">
                                <div>Step ID</div>
                                <div>Step Description</div>
                                <div>Test Data</div>
                                <div>Expected Result</div>
                              </div>
                              {testCase.steps.map((step, index) => (
                                <div key={index} className="step-item">
                                  <div className="step-header">
                                    <div className="step-id">S{String(index + 1).padStart(2, '0')}</div>
                                    <div className="step-description">{step}</div>
                                    <div className="step-test-data">{testCase.testData || 'N/A'}</div>
                                    <div className="step-expected">
                                      {index === testCase.steps.length - 1 ? testCase.expectedResult : 'Step completed successfully'}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  ))}
                </tbody>
              </table>
            </div>

            {jiraSuccess && (
              <div className="success-banner">
                <span>✓</span>
                {jiraSuccess}
              </div>
            )}

            <button
              onClick={handlePushToJira}
              className="jira-btn"
              disabled={isPushingToJira}
            >
              {isPushingToJira ? (
                <>
                  <span>⏳</span>
                  Pushing to Jira...
                </>
              ) : (
                <>
                  <span>📤</span>
                  Push to Jira
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default App