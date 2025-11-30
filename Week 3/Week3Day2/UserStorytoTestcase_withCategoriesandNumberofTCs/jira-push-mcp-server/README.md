# Jira Push MCP Server

This MCP server handles pushing test cases to Jira tickets as CSV attachments.

## Features

- **convertTestCasesToCSV**: Converts test cases JSON to CSV format
- **attachCSVToJiraTicket**: Uploads CSV file to Jira ticket as attachment
- **pushTestCasesToJira**: Complete workflow that converts and attaches in one call

## Setup

1. Install dependencies:
```bash
npm install
```

2. Configure environment variables in `.env`:
```
JIRA_URL=https://your-domain.atlassian.net
JIRA_EMAIL=your-email@example.com
JIRA_API_TOKEN=your-api-token
```

3. Run the server:
```bash
npm start
```

## Usage

The MCP server exposes three tools:

### 1. convertTestCasesToCSV
Converts test cases array to CSV format string.

### 2. attachCSVToJiraTicket
Uploads a CSV file to a Jira ticket.

### 3. pushTestCasesToJira (Recommended)
Complete workflow that handles both conversion and upload.

## Integration

This server is designed to be called from the main application backend via MCP client.
