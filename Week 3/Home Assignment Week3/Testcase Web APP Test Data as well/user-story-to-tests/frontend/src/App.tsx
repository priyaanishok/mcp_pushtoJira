  // Export test data to Jira as JSON attachment
  // Export test data to Jira as JSON attachment
  // Export test data to Jira as JSON attachment
import React, { useState } from 'react';
import { generateTests, uploadCsvToJira, fetchJiraIssueByIdOrKey } from './api';
import { TestCase, GenerateRequest, GenerateResponse, TestCategory } from './types';

function App() {
  // Export test data to Jira as JSON attachment

  // Tabs
  const [activeTab, setActiveTab] = useState<'testcase' | 'datamachine'>('testcase');

  // Data Machine state
  const [dataSetCount, setDataSetCount] = useState<number>(3);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [testData, setTestData] = useState<any[]>([]);

  // Generate realistic, scenario-based test data for each test case
  // Export test data to Jira as JSON attachment
  const handleExportTestDataToJira = async () => {
    if (!jiraIssue?.key || !testData.length) {
      setNotification({ type: 'error', message: 'No Jira ticket or test data to export.' });
      return;
    }
    try {
      const date = new Date().toISOString().slice(0, 10);
      const filename = `${jiraIssue.key}_TestData_${date}.json`;
      const blob = new Blob([JSON.stringify(testData, null, 2)], { type: 'application/json' });
      await uploadCsvToJira(jiraIssue.key, blob, filename); // Reuse uploadCsvToJira for JSON
      setNotification({ type: 'success', message: 'Test data exported to Jira successfully!' });
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message || 'Failed to export test data to Jira' });
    }
  };
  const handleGenerateTestData = () => {
    if (!results?.cases?.length) return;
    setIsDataLoading(true);
    setTimeout(() => {
      const generated = results.cases.map((tc: any) => {
        // Helper to generate login data
        function getLoginData(isNegative: boolean) {
          if (isNegative) {
            return {
              username: '010_23@@$',
              password: ''
            };
          } else {
            return {
              username: 'valid_user',
              password: 'ValidPass123!'
            };
          }
        }
        // Add more scenario helpers as needed
        function getDefaultData() {
          return { input: `Sample input for ${tc.title}` };
        }
        // Determine scenario
  let isLogin = /login|sign ?in/i.test(tc.title);
  let isNegative = /negative/i.test(tc.category || '') || /invalid|fail|error|incorrect/i.test(tc.title);
        // Choose data generator
        let dataGen;
        if (isLogin) {
          dataGen = () => getLoginData(isNegative);
        } else {
          dataGen = getDefaultData;
        }
        return {
          testCaseId: tc.id,
          dataSets: Array.from({ length: dataSetCount }, () => ({
            data: dataGen()
          }))
        };
      });
      setTestData(generated);
      setIsDataLoading(false);
    }, 700);
  };

  // Download test data as CSV or JSON
  const handleDownloadTestData = (format: 'csv' | 'json') => {
    if (!testData.length) return;
    const date = new Date().toISOString().slice(0, 10);
    const jiraId = jiraIssue?.key || 'TestData';
    let filename = `${jiraId}_TestData_${date}.${format}`;
    let blob: Blob;
    if (format === 'json') {
      blob = new Blob([JSON.stringify(testData, null, 2)], { type: 'application/json' });
    } else {
      // CSV
      let header = 'Test Case ID,Data Set #,Data\n';
      let rows: string[] = [];
      testData.forEach(tc => {
        tc.dataSets.forEach((ds: any, idx: number) => {
          // Serialize object as JSON for CSV cell
          let dataStr = typeof ds.data === 'object' ? JSON.stringify(ds.data).replace(/"/g, '""') : String(ds.data).replace(/"/g, '""');
          rows.push(`${tc.testCaseId},${idx + 1},"${dataStr}"`);
        });
      });
      blob = new Blob([header + rows.join('\n')], { type: 'text/csv' });
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  };

  // Form state
  const TEST_CATEGORIES: TestCategory[] = [
    'Positive', 'Negative', 'Functional', 'Non functional', 'Edge', 'Smoke'
  ];
  const [formData, setFormData] = useState<GenerateRequest>({
    storyTitle: '',
    acceptanceCriteria: '',
    description: '',
    additionalInfo: '',
    categories: [],
    numTestCases: 1,
  });
  const [results, setResults] = useState<GenerateResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [jiraFetchError, setJiraFetchError] = useState<string | null>(null);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [showDataDownloadMenu, setShowDataDownloadMenu] = useState(false);
  const [expandedTestCases, setExpandedTestCases] = useState<Set<string>>(new Set());
  // Jira fetch state
  const [jiraIdInput, setJiraIdInput] = useState('');
  const [jiraIssue, setJiraIssue] = useState<any>(null);

  // Fetch from Jira and fill form
  const handleFetchJira = async () => {
    if (!jiraIdInput.trim()) {
      setJiraFetchError('Please enter a Jira ID.');
      setNotification(null);
      return;
    }
    setIsLoading(true);
    setNotification(null);
    setJiraFetchError(null);
    try {
      const issue = await fetchJiraIssueByIdOrKey(jiraIdInput.trim());
      setJiraIssue(issue);
      // Parse Jira description and acceptance criteria
      let description = '';
      let acceptanceCriteria = '';
      // Try direct field first (custom field or mapped field)
      if (issue.fields?.acceptanceCriteria) {
        acceptanceCriteria = issue.fields.acceptanceCriteria;
      }
      const descField = issue.fields?.description;
      // Helper to recursively extract text from Jira rich text content
      function extractText(content: any): string {
        if (!content) return '';
        if (Array.isArray(content)) return content.map(extractText).join('\n');
        if (typeof content === 'string') return content;
        if (content.text) return content.text;
        if (content.content) return extractText(content.content);
        return '';
      }
      if (descField && typeof descField === 'object' && descField.content) {
        // Jira Cloud rich text format
        let foundAC = false;
        let acLines: string[] = [];
        let descLines: string[] = [];
        for (const block of descField.content) {
          const text = extractText(block);
          if (/acceptance criteria/i.test(text)) {
            foundAC = true;
            continue;
          }
          if (foundAC) {
            // Stop if we hit another heading or empty line
            if (/^\s*$/.test(text) || /^(h[1-6]|heading|summary)/i.test(block.type || '')) break;
            acLines.push(text);
          } else {
            descLines.push(text);
          }
        }
        if (acLines.length > 0) {
          acceptanceCriteria = acLines.join('\n').trim();
        }
        description = descLines.join('\n').trim();
      } else if (typeof descField === 'string') {
        // Plain string, try to split
        const acMatch = descField.match(/Acceptance Criteria:?([\s\S]*)/i);
        if (acMatch) {
          acceptanceCriteria = acMatch[1].trim();
          description = descField.replace(/Acceptance Criteria:?([\s\S]*)/i, '').trim();
        } else {
          description = descField;
        }
      }
      setFormData(prev => ({
        ...prev,
        storyTitle: issue.fields?.summary || '',
        description,
        acceptanceCriteria,
        additionalInfo: '',
      }));
      setResults(null);
      setTestData([]);
      setNotification({ type: 'success', message: 'Fetched Jira issue successfully!' });
    } catch (err: any) {
      setJiraIssue(null);
      setFormData(prev => ({
        ...prev,
        storyTitle: '',
        description: '',
        acceptanceCriteria: '',
        additionalInfo: '',
      }));
      setResults(null);
      setTestData([]);
      setJiraFetchError(err.message || 'Failed to fetch Jira issue');
    } finally {
      setIsLoading(false);
    }
  };

  // Handlers
  const handleInputChange = (field: keyof GenerateRequest, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };
  const handleCategoryChange = (category: TestCategory) => {
    setFormData(prev => ({
      ...prev,
      categories: prev.categories.includes(category)
        ? prev.categories.filter(c => c !== category)
        : [...prev.categories, category],
    }));
  };
  const handleNumTestCasesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = parseInt(e.target.value, 10);
    if (isNaN(val)) val = 1;
    if (val < 1) val = 1;
    if (val > 20) val = 20;
    setFormData(prev => ({ ...prev, numTestCases: val }));
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    setResults(null);
    setShowDownloadMenu(false);
    try {
      const req: GenerateRequest = { ...formData, categories: formData.categories, numTestCases: formData.numTestCases };
      const res = await generateTests(req);
      setResults(res);
      setNotification({ type: 'success', message: 'Test cases generated successfully!' });
    } catch (err: any) {
      setError(err.message || 'Failed to generate test cases');
      setNotification({ type: 'error', message: err.message || 'Failed to generate test cases' });
    } finally {
      setIsLoading(false);
    }
  };
  const toggleTestCaseExpansion = (id: string) => {
    setExpandedTestCases(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  // Download logic
  const handleDownload = (format: 'csv' | 'json') => {
    if (!results) return;
    const date = new Date().toISOString().slice(0, 10);
    const jiraId = jiraIssue?.key || 'TestCases';
    let filename = `${jiraId}_Testcases_${date}.${format}`;
    let blob: Blob;
    if (format === 'json') {
      blob = new Blob([JSON.stringify(results, null, 2)], { type: 'application/json' });
    } else {
      // CSV
      const header = 'ID,Title,Category,Expected Result,Steps,Test Data\n';
      const rows = results.cases.map(tc => [
        tc.id,
        '"' + tc.title.replace(/"/g, '""') + '"',
        tc.category,
        '"' + tc.expectedResult.replace(/"/g, '""') + '"',
        '"' + (tc.steps || []).join(' | ').replace(/"/g, '""') + '"',
        '"' + (tc.testData || '').replace(/"/g, '""') + '"',
      ].join(','));
      blob = new Blob([header + rows.join('\n')], { type: 'text/csv' });
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
    setShowDownloadMenu(false);
  };
  // Export to Jira
  const handleExportToJira = async () => {
    if (!jiraIssue?.key || !results) return;
    try {
      const date = new Date().toISOString().slice(0, 10);
      const filename = `${jiraIssue.key}_Testcases_${date}.csv`;
      // Prepare CSV
      const header = 'ID,Title,Category,Expected Result,Steps,Test Data\n';
      const rows = results.cases.map(tc => [
        tc.id,
        '"' + tc.title.replace(/"/g, '""') + '"',
        tc.category,
        '"' + tc.expectedResult.replace(/"/g, '""') + '"',
        '"' + (tc.steps || []).join(' | ').replace(/"/g, '""') + '"',
        '"' + (tc.testData || '').replace(/"/g, '""') + '"',
      ].join(','));
      const csv = header + rows.join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      await uploadCsvToJira(jiraIssue.key, blob, filename);
      setNotification({ type: 'success', message: 'Test cases exported to Jira successfully!' });
    } catch (err: any) {
      setNotification({ type: 'error', message: err.message || 'Failed to export to Jira' });
    }
  };

  // Jira fetch logic (for demo, not shown in UI here)
  // You can add a fetchJiraIssue handler and UI as needed


  // Place all handler logic and state here, then:
  return (
    <React.Fragment>
      <style>{`
        .container { max-width: 900px; margin: 0 auto; padding: 32px 12px 60px 12px; min-height: 100vh; background: #f7f9fc; }
        .header { margin-bottom: 2.5rem; }
        .tab-bar { display: flex; gap: 0; margin-bottom: 2.5rem; border-bottom: 2px solid #e3eafc; }
        .tab-btn { background: none; border: none; outline: none; font-size: 1.15rem; font-weight: 700; color: #1976d2; padding: 1rem 2.5rem 0.8rem 2.5rem; cursor: pointer; border-radius: 12px 12px 0 0; border-bottom: 2.5px solid transparent; transition: background 0.15s, color 0.15s, border-bottom 0.15s; }
        .tab-btn.active { background: #fff; color: #1a237e; border-bottom: 2.5px solid #1976d2; box-shadow: 0 -2px 8px rgba(60,72,100,0.04); }
        .form-container { background: #fff; border-radius: 12px; box-shadow: 0 4px 24px rgba(60,72,100,0.08); padding: 36px 32px 28px 32px; margin-bottom: 2.5rem; }
        .form-group { margin-bottom: 1.5rem; }
        .form-label { font-weight: 700; color: #1a237e; display: block; margin-bottom: 0.5rem; }
        .form-input, .form-textarea, .number-input { width: 100%; border: 2px solid #e3eafc; border-radius: 8px; font-size: 1rem; padding: 12px 16px; background: #f7f9fc; margin-bottom: 0.2rem; }
        .form-textarea { min-height: 70px; resize: vertical; }
        .checkbox-group { display: flex; flex-wrap: wrap; gap: 1.2rem; margin-top: 0.5rem; }
        .chic-checkbox { display: flex; align-items: center; gap: 0.5rem; font-weight: 500; }
        .submit-btn { border-radius: 2rem; background: #1976d2; color: white; border: none; padding: 0.7rem 2.1rem; font-weight: 700; font-size: 1.08rem; letter-spacing: 0.5px; cursor: pointer; box-shadow: 0 2px 8px rgba(25,118,210,0.10); transition: background 0.2s, box-shadow 0.2s; margin-top: 1.2rem; }
        .submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }
        .error-banner { background: #ffebee; color: #c62828; border-radius: 8px; padding: 12px 18px; margin-bottom: 1.2rem; font-weight: 600; }
        .loading { color: #1976d2; font-weight: 700; margin: 1.5rem 0; }
        .results-container { background: #fff; border-radius: 12px; box-shadow: 0 4px 24px rgba(60,72,100,0.08); padding: 32px 24px; margin-top: 2.5rem; }
        .results-header { margin-bottom: 1.5rem; }
        .results-title { font-size: 1.4rem; font-weight: 700; color: #1a237e; margin-bottom: 0.2rem; }
        .results-meta { color: #607d8b; font-size: 1rem; margin-bottom: 0.5rem; }
        .table-container { overflow-x: auto; margin-top: 1.5rem; }
        .results-table { width: 100%; border-collapse: collapse; }
        .results-table th, .results-table td { border: 1px solid #e3eafc; padding: 10px 12px; text-align: left; }
        .results-table th { background: #f7f9fc; color: #1a237e; font-weight: 700; }
        .test-case-id { cursor: pointer; font-weight: 700; color: #1976d2; display: flex; align-items: center; gap: 0.5rem; }
        .expand-icon { font-size: 1.1rem; transition: transform 0.2s; }
        .expand-icon.expanded { transform: rotate(90deg); }
        .expanded-details { background: #f7f9fc; border-radius: 8px; padding: 18px 18px 10px 18px; margin-top: 0.5rem; }
        .step-labels { display: flex; gap: 2rem; font-weight: 700; color: #607d8b; margin-bottom: 0.5rem; }
        .step-item { display: flex; gap: 2rem; align-items: flex-start; margin-bottom: 0.5rem; }
        .step-header { display: flex; gap: 2rem; align-items: flex-start; }
        .step-id { font-weight: 700; color: #1976d2; }
        .step-description { flex: 1; }
        .step-test-data, .step-expected { min-width: 120px; }
        .test-case-count { margin-top: 1.5rem; font-size: 1.1rem; color: #1a237e; font-weight: 700; }
        .notification-banner { position: fixed; bottom: 24px; right: 24px; background: #ffebee; color: #c62828; border: 1.5px solid #e3eafc; border-radius: 8px; padding: 18px 32px; font-weight: 700; font-size: 1.08rem; box-shadow: 0 2px 8px rgba(60,72,100,0.10); z-index: 1000; min-width: 220px; display: flex; align-items: center; gap: 16px; }
        .notification-success { background: #e8f5e9; color: #388e3c; }
      `}</style>
      <div className="container">
        <div className="header" style={{ marginBottom: 32 }}>
          <h1 className="title" style={{ fontWeight: 800, fontSize: '2.7rem', color: '#1a237e', letterSpacing: '1px' }}>User Story to Tests</h1>
          <p className="subtitle" style={{ color: '#607d8b', fontSize: '1.15rem', marginTop: 8 }}>Generate comprehensive test cases from your user stories or Jira tickets</p>
        </div>
        {/* Jira fetch input and button */}
        {activeTab === 'testcase' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24, position: 'relative' }}>
            <input
              type="text"
              placeholder="Enter Jira ID (e.g. SCRUM-1)"
              value={jiraIdInput}
              onChange={e => setJiraIdInput(e.target.value)}
              style={{ padding: '10px 16px', borderRadius: 8, border: '2px solid #e3eafc', fontSize: '1rem', width: 220 }}
              disabled={isLoading}
            />
            <button
              type="button"
              onClick={handleFetchJira}
              style={{ borderRadius: '2rem', background: '#1976d2', color: 'white', border: 'none', padding: '0.7rem 2.1rem', fontWeight: 700, fontSize: '1.08rem', letterSpacing: '0.5px', cursor: 'pointer', boxShadow: '0 2px 8px rgba(25,118,210,0.10)' }}
              disabled={isLoading || !jiraIdInput.trim()}
            >
              {isLoading ? 'Fetching...' : 'Fetch'}
            </button>
            {jiraFetchError && (
              <span style={{ color: '#c62828', fontWeight: 600, position: 'absolute', left: 0, top: '110%', fontSize: '0.98em', background: '#fff8f8', border: '1px solid #ffcdd2', borderRadius: 6, padding: '6px 14px', marginTop: 2, zIndex: 2 }}>{jiraFetchError}</span>
            )}
            {jiraIssue?.key && !jiraFetchError && (
              <span style={{ color: '#388e3c', fontWeight: 700 }}>Fetched: {jiraIssue.key}</span>
            )}
          </div>
        )}
        <div className="tab-bar">
          <button
            className={`tab-btn${activeTab === 'testcase' ? ' active' : ''}`}
            onClick={() => setActiveTab('testcase')}
            type="button"
            aria-selected={activeTab === 'testcase'}
          >
            Test case Generator
          </button>
          <button
            className={`tab-btn${activeTab === 'datamachine' ? ' active' : ''}`}
            onClick={() => setActiveTab('datamachine')}
            type="button"
            aria-selected={activeTab === 'datamachine'}
          >
            Data Machine
          </button>
        </div>
        {/* Tab Content */}
        <div>
          {activeTab === 'testcase' && (
            <div className="form-container">
              <form onSubmit={handleSubmit}>
                <div className="form-group">
                  <label htmlFor="storyTitle" className="form-label">User Story Title *</label>
                  <input type="text" id="storyTitle" className="form-input" value={formData.storyTitle} onChange={(e) => handleInputChange('storyTitle', e.target.value)} placeholder="Enter the user story title..." required />
                </div>
                <div className="form-group">
                  <label htmlFor="description" className="form-label">Description</label>
                  <textarea id="description" className="form-textarea" value={formData.description} onChange={(e) => handleInputChange('description', e.target.value)} placeholder="Additional description (optional)..." />
                </div>
                <div className="form-group">
                  <label htmlFor="acceptanceCriteria" className="form-label">Acceptance Criteria *</label>
                  <textarea id="acceptanceCriteria" className="form-textarea" value={formData.acceptanceCriteria} onChange={(e) => handleInputChange('acceptanceCriteria', e.target.value)} placeholder="Enter the acceptance criteria..." required />
                </div>
                <div className="form-group">
                  <label htmlFor="additionalInfo" className="form-label">Additional Info</label>
                  <textarea id="additionalInfo" className="form-textarea" value={formData.additionalInfo} onChange={(e) => handleInputChange('additionalInfo', e.target.value)} placeholder="Any additional information (optional)..." />
                </div>
                <div className="form-group">
                  <label className="form-label">Test Categories *</label>
                  <div className="checkbox-group">
                    {TEST_CATEGORIES.map((category) => (
                      <label key={category} className="chic-checkbox">
                        <input type="checkbox" checked={formData.categories.includes(category)} onChange={() => handleCategoryChange(category)} />
                        <span className="checkmark"></span>
                        {category}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="form-group">
                  <label htmlFor="num-testcases" className="form-label">Number of Testcases Required:</label>
                  <input id="num-testcases" type="number" min={1} max={20} value={formData.numTestCases} onChange={handleNumTestCasesChange} className="form-input number-input" style={{ width: '100px', marginRight: '1rem' }} />
                  <div className="helper-text" style={{ fontSize: '0.85rem', fontStyle: 'italic' }}>Please enter a value between 1 and 20.</div>
                </div>
                <button type="submit" className="submit-btn" disabled={isLoading}>{isLoading ? 'Generating...' : 'Generate'}</button>
              </form>
              {error && (<div className="error-banner">{error}</div>)}
              {isLoading && (<div className="loading">Generating test cases...</div>)}
              {results && (
                <div className="results-container">
                  <div className="results-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <h2 className="results-title">Generated Test Cases</h2>
                      <div className="results-meta">{results.count} test cases generated</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16, position: 'relative' }}>
                      <button title="Download" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }} onClick={() => setShowDownloadMenu(v => !v)}>
                        <svg width="22" height="22" fill="#1976d2" viewBox="0 0 24 24"><path d="M5 20h14v-2H5v2zm7-18C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13h2v6h3l-4 4-4-4h3V7z"/></svg>
                      </button>
                      {showDownloadMenu && (
                        <div style={{ position: 'absolute', top: 32, right: 0, background: '#fff', border: '1px solid #e3eafc', borderRadius: 8, boxShadow: '0 2px 8px rgba(60,72,100,0.10)', zIndex: 10, minWidth: 120 }}>
                          <button style={{ width: '100%', padding: '10px 16px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer' }} onClick={() => handleDownload('csv')}>Download as CSV</button>
                          <button style={{ width: '100%', padding: '10px 16px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer' }} onClick={() => handleDownload('json')}>Download as JSON</button>
                        </div>
                      )}
                      <button title="Export to Jira (CSV attachment)" style={{ background: 'none', border: 'none', cursor: jiraIssue?.key && results?.cases ? 'pointer' : 'not-allowed', padding: 0, opacity: jiraIssue?.key && results?.cases ? 1 : 0.5 }} onClick={handleExportToJira} disabled={!jiraIssue?.key || !results?.cases}>
                        <svg width="22" height="22" fill="#388e3c" viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
                      </button>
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
                          <React.Fragment key={testCase.id}>
                            <tr>
                              <td>
                                <div className={`test-case-id ${expandedTestCases.has(testCase.id) ? 'expanded' : ''}`} onClick={() => toggleTestCaseExpansion(testCase.id)}>
                                  <span className={`expand-icon ${expandedTestCases.has(testCase.id) ? 'expanded' : ''}`}>▶</span>
                                  {testCase.id}
                                </div>
                              </td>
                              <td style={{ whiteSpace: 'pre-line', wordBreak: 'break-word' }}>{testCase.title}</td>
                              <td>
                                <span className={`category-${testCase.category.toLowerCase().replace(/ /g, '-')}`}>{testCase.category}</span>
                              </td>
                              <td style={{ whiteSpace: 'pre-line', wordBreak: 'break-word' }}>{testCase.expectedResult}</td>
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
                                          <div className="step-expected">{index === testCase.steps.length - 1 ? testCase.expectedResult : 'Step completed successfully'}</div>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="test-case-count">Total Test Cases: <strong>{results.count}</strong></div>
                </div>
              )}
            </div>

          )}
          {activeTab === 'datamachine' && (
            <div className="form-container">
              <h2 style={{ fontWeight: 700, color: '#1a237e', marginBottom: 16 }}>Data Machine</h2>
              <div className="form-group">
                <label htmlFor="data-set-count" className="form-label">Number of Data Sets per Test Case:</label>
                <input id="data-set-count" type="number" min={1} max={10} value={dataSetCount} onChange={e => setDataSetCount(Math.max(1, Math.min(10, parseInt(e.target.value) || 1)))} className="form-input number-input" style={{ width: '100px', marginRight: '1rem' }} />
                <button type="button" className="submit-btn" onClick={handleGenerateTestData} disabled={isDataLoading || !results?.cases?.length}>{isDataLoading ? 'Generating...' : 'Generate Test Data'}</button>
              </div>
              {testData.length > 0 && (
                <div className="results-container">
                  <div className="results-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <h3 className="results-title">Generated Test Data</h3>
                      <div className="results-meta">{testData.length} test cases × {dataSetCount} data sets</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16, position: 'relative' }}>
                      <button title="Download" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }} onClick={() => setShowDataDownloadMenu(v => !v)}>
                        <svg width="22" height="22" fill="#1976d2" viewBox="0 0 24 24"><path d="M5 20h14v-2H5v2zm7-18C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13h2v6h3l-4 4-4-4h3V7z"/></svg>
                      </button>
                      {showDataDownloadMenu && (
                        <div style={{ position: 'absolute', top: 32, right: 0, background: '#fff', border: '1px solid #e3eafc', borderRadius: 8, boxShadow: '0 2px 8px rgba(60,72,100,0.10)', zIndex: 10, minWidth: 120 }}>
                          <button style={{ width: '100%', padding: '10px 16px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer' }} onClick={() => { handleDownloadTestData('csv'); setShowDataDownloadMenu(false); }}>Download as CSV</button>
                          <button style={{ width: '100%', padding: '10px 16px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer' }} onClick={() => { handleDownloadTestData('json'); setShowDataDownloadMenu(false); }}>Download as JSON</button>
                        </div>
                      )}
                      <button title="Export Test Data to Jira (JSON attachment)" style={{ background: 'none', border: 'none', cursor: jiraIssue?.key && testData.length ? 'pointer' : 'not-allowed', padding: 0, opacity: jiraIssue?.key && testData.length ? 1 : 0.5 }} onClick={handleExportTestDataToJira} disabled={!jiraIssue?.key || !testData.length}>
                        {/* Small green paper arrow icon */}
                        <svg width="22" height="22" fill="#388e3c" viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
                      </button>
                    </div>
                  </div>
                  <div className="table-container">
                    <table className="results-table">
                      <thead>
                        <tr>
                          <th>Test Case ID</th>
                          <th>Data Set</th>
                        </tr>
                      </thead>
                      <tbody>
                        {testData.map(tc => tc.dataSets.map((ds: any, idx: number) => (
                          <tr key={tc.testCaseId + '-' + idx}>
                            <td>{tc.testCaseId}</td>
                            <td>
                              <pre style={{margin:0, fontSize:'0.98em'}}>{typeof ds.data === 'object' ? JSON.stringify(ds.data, null, 2) : ds.data}</pre>
                            </td>
                          </tr>
                        )))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        {notification && (
          <div className={`notification-banner notification-${notification.type}`} style={{ position: 'fixed', bottom: 24, right: 24, background: notification.type === 'success' ? '#e8f5e9' : '#ffebee', color: notification.type === 'success' ? '#388e3c' : '#c62828', border: '1.5px solid #e3eafc', borderRadius: 8, padding: '18px 32px', fontWeight: 700, fontSize: '1.08rem', boxShadow: '0 2px 8px rgba(60,72,100,0.10)', zIndex: 1000, minWidth: 220, display: 'flex', alignItems: 'center', gap: 16 }}>
            <span>{notification.message}</span>
            <button onClick={() => setNotification(null)} style={{ background: 'none', border: 'none', color: 'inherit', fontWeight: 900, fontSize: 18, marginLeft: 16, cursor: 'pointer' }}>&times;</button>
          </div>
        )}
      </div>
  </div>
  </React.Fragment>
  );
}

export default App;