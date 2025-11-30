#!/bin/bash

# Test script for Push to Jira via MCP

echo "Testing Push to Jira via MCP Server"
echo "===================================="
echo ""

# Sample test cases
TEST_CASES='[
  {
    "category": "Login Functionality",
    "number": 1,
    "description": "Verify user can login with valid credentials",
    "expectedResult": "User successfully logs in and is redirected to dashboard"
  },
  {
    "category": "Login Functionality",
    "number": 2,
    "description": "Verify error message appears with invalid credentials",
    "expectedResult": "Error message displayed: Invalid username or password"
  },
  {
    "category": "Dashboard",
    "number": 3,
    "description": "Verify dashboard loads all widgets",
    "expectedResult": "All dashboard widgets are visible and functional"
  }
]'

# Jira ticket key
TICKET_KEY="SCRUM-1"

echo "Pushing test cases to ticket: $TICKET_KEY"
echo ""

# Make API call
RESPONSE=$(curl -s -X POST "http://localhost:8090/api/jira/push" \
  -H "Content-Type: application/json" \
  -d "{\"ticketKey\": \"$TICKET_KEY\", \"testCases\": $TEST_CASES}")

echo "Response:"
echo "$RESPONSE" | jq .

echo ""
echo "Test completed!"
