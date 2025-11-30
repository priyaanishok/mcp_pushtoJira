# Jira MCP Server

This is the Model Context Protocol (MCP) server for Jira integration.

## Setup

1. **Configure Jira Credentials**

   Edit the `.env` file in this directory:
   ```
   JIRA_URL=https://your-domain.atlassian.net
   JIRA_EMAIL=your-email@example.com
   JIRA_API_TOKEN=your-api-token
   ```

2. **Get Jira API Token**

   - Go to https://id.atlassian.com/manage-profile/security/api-tokens
   - Click "Create API token"
   - Give it a name (e.g., "MCP Server")
   - Copy the token and paste it in `.env`

3. **Test the Server**

   ```bash
   npm start
   ```

## Features

- **fetch_jira_ticket**: Fetches details of a specific Jira ticket by key
- **list_jira_tickets**: Lists Jira tickets using JQL queries

## Usage with User Story to Tests Application

The server is automatically used by the main application when you:
1. Enter a Jira ticket key in the UI
2. Click "Fetch Ticket" or "List Tickets"
3. The MCP server communicates with Jira API and returns ticket details

## Troubleshooting

- Ensure your Jira credentials are correct
- Make sure your Jira user has permission to access the tickets
- Check that the JIRA_URL matches your Atlassian domain
