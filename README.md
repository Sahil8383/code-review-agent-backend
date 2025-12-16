# Code Review Agent Backend

An intelligent AI-powered code review agent that automatically analyzes GitHub pull requests for security vulnerabilities, performance issues, and code quality improvements. Built with NestJS and powered by LangGraph and Anthropic's Claude AI.

## 🎯 What Does This Agent Do?

The Code Review Agent is an autonomous AI system that performs comprehensive code reviews on GitHub pull requests. It:

- **Automatically fetches PR changes** from GitHub repositories
- **Analyzes code** across multiple dimensions:
  - 🔒 **Security**: Detects vulnerabilities like XSS, SQL injection, hardcoded credentials, and unsafe patterns
  - ⚡ **Performance**: Identifies bottlenecks, inefficient patterns, and optimization opportunities
  - 📝 **Code Quality**: Evaluates code structure, complexity, naming conventions, and best practices
- **Generates comprehensive reports** with actionable recommendations
- **Streams results in real-time** for better user experience (similar to Cursor platform)
- **Provides prioritized feedback** with severity levels (CRITICAL, HIGH, MEDIUM, LOW)

### Review Process

1. **Fetch PR Changes**: Retrieves all modified files and code diffs from the GitHub PR
2. **Multi-Tool Analysis**: Each file is analyzed using specialized tools:
   - Security Checker: Scans for security vulnerabilities
   - Code Analyzer: Evaluates code quality and structure
   - Performance Analyzer: Identifies performance issues
3. **Report Generation**: Compiles all findings into a structured report with scores and recommendations
4. **AI Summary**: Provides a final AI-generated summary with actionable insights

## 🏗️ Architecture

The application follows a **layered architecture** pattern using NestJS:

```
┌─────────────────────────────────────────────────┐
│           Review Controller (API Layer)         │
│  - Handles HTTP requests                        │
│  - Supports both standard and streaming endpoints│
└─────────────────┬───────────────────────────────┘
                  │
┌─────────────────▼───────────────────────────────┐
│          Review Service (Business Logic)        │
│  - Orchestrates review process                 │
│  - Formats and transforms data                  │
│  - Handles streaming event formatting          │
└─────────────────┬───────────────────────────────┘
                  │
┌─────────────────▼───────────────────────────────┐
│       Code Review Agent (AI Agent Layer)        │
│  - LangGraph ReAct Agent                       │
│  - Manages tool orchestration                  │
│  - Handles streaming with streamEvents         │
└─────────────────┬───────────────────────────────┘
                  │
      ┌───────────┼───────────┐
      │           │           │
┌─────▼───┐  ┌───▼────┐  ┌───▼──────────┐
│  Tools  │  │  LLM   │  │ GitHub Service│
│         │  │ Claude │  │              │
│ - fetch │  │ 3.5    │  │ - PR Data    │
│ - sec   │  │ Haiku  │  │ - File Diffs │
│ - code  │  │        │  │              │
│ - perf  │  │        │  │              │
│ - report│  │        │  │              │
└─────────┘  └────────┘  └──────────────┘
```

### Key Components

#### 1. **Review Controller** (`review.controller.ts`)

- RESTful API endpoints
- Handles request/response formatting
- Implements Server-Sent Events (SSE) for streaming

#### 2. **Review Service** (`review.service.ts`)

- Business logic for review orchestration
- Data transformation and extraction
- Streaming event formatting
- Parses LangChain messages into structured data

#### 3. **Code Review Agent** (`code-review.agent.ts`)

- LangGraph ReAct agent implementation
- Tool orchestration and execution
- Streaming support with `streamEvents`
- System prompt and agent configuration

#### 4. **Specialized Tools** (`agent/tools/`)

- **fetch-pr-changes.tool.ts**: Fetches PR data from GitHub
- **security-checker.tool.ts**: Analyzes code for security vulnerabilities
- **code-analyzer.tool.ts**: Evaluates code quality metrics
- **performance-analyzer.tool.ts**: Identifies performance issues
- **generate-report.tool.ts**: Compiles findings into structured reports

#### 5. **GitHub Service** (`github/github.service.ts`)

- GitHub API integration using Octokit
- PR data fetching
- File filtering and code snippet extraction

## 🛠️ Tech Stack

### Core Framework

- **[NestJS](https://nestjs.com/)** (v11.0.1) - Progressive Node.js framework
  - Modular architecture
  - Dependency injection
  - Built-in TypeScript support

### AI & Agent Framework

- **[LangGraph](https://langchain-ai.github.io/langgraph/)** (v1.0.5) - Agent orchestration
  - ReAct agent pattern
  - Tool calling and execution
  - Streaming support with `streamEvents`
- **[LangChain Core](https://js.langchain.com/)** (v1.1.5) - LLM framework
  - Tool definitions and schemas
  - Message handling
- **[@langchain/anthropic](https://js.langchain.com/docs/integrations/chat/anthropic)** (v1.3.0) - Anthropic integration
  - Claude 3.5 Haiku model
  - Streaming capabilities

### External APIs

- **[Octokit](https://octokit.github.io/)** (v22.0.1) - GitHub REST API client
  - PR data fetching
  - File diff retrieval

### Validation & Schema

- **[Zod](https://zod.dev/)** (v4.2.0) - Schema validation for tool inputs
- **[class-validator](https://github.com/typestack/class-validator)** (v0.14.3) - DTO validation

### Development Tools

- **TypeScript** (v5.7.3) - Type-safe development
- **ESLint** - Code linting
- **Prettier** - Code formatting
- **Jest** - Testing framework

## 🚀 Features

### ✨ Core Features

- **Automated Code Review**: Comprehensive analysis of PR changes
- **Multi-Dimensional Analysis**: Security, performance, and code quality
- **Real-Time Streaming**: Server-Sent Events (SSE) for live updates
- **Structured Reports**: JSON-formatted reports with scores and recommendations
- **Prioritized Findings**: Issues categorized by severity
- **File Filtering**: Automatically skips non-reviewable files (node_modules, dist, etc.)

### 📡 Streaming Support

The agent supports real-time streaming similar to Cursor platform:

- **Tool Call Events**: Notifies when tools start executing
- **Tool Result Events**: Streams tool results as they complete
- **AI Token Streaming**: Real-time streaming of AI-generated text
- **Status Updates**: Progress updates throughout the review process

## 📡 API Endpoints

### Standard Review (Non-Streaming)

```http
POST /api/review/github
Content-Type: application/json

{
  "owner": "owner-name",
  "repo": "repository-name",
  "prNumber": 123
}
```

**Response:**

```json
{
  "success": true,
  "review": {
    "prInfo": {
      "title": "PR Title",
      "author": "username",
      "filesCount": 5,
      "totalChanges": 150,
      "files": [...]
    },
    "report": {
      "status": "completed",
      "overallScore": 85,
      "summary": {
        "totalIssuesFound": 12,
        "securityIssues": 2,
        "performanceIssues": 3,
        "codeQualityIssues": 7
      },
      "detailedFindings": {...},
      "recommendations": [...]
    },
    "summary": "AI-generated summary..."
  }
}
```

### Streaming Review

```http
POST /api/review/github/stream
Content-Type: application/json

{
  "owner": "owner-name",
  "repo": "repository-name",
  "prNumber": 123
}
```

**Response:** Server-Sent Events (SSE) stream

**Event Types:**

- `tool_call`: Tool execution started
- `tool_result`: Tool execution completed
- `ai_token`: Streaming AI response tokens
- `status`: Status updates
- `done`: Review completed
- `error`: Error occurred

**Example Event:**

```
data: {"type":"tool_call","data":{"tool":"fetch_pr_changes","toolDisplayName":"Fetching PR Changes","status":"started","message":"Calling Fetching PR Changes..."}}

data: {"type":"ai_token","data":{"content":"Based on my analysis"}}

data: {"type":"done","data":null}
```

## 🏃 Getting Started

### Prerequisites

- Node.js (v18 or higher)
- pnpm (or npm/yarn)
- GitHub Personal Access Token
- Anthropic API Key

### Installation

1. **Clone the repository**

```bash
git clone <repository-url>
cd code-review-agent-backend
```

2. **Install dependencies**

```bash
pnpm install
```

3. **Configure environment variables**

Create a `.env` file in the root directory:

```env
# Required
ANTHROPIC_API_KEY=your_anthropic_api_key_here
GITHUB_TOKEN=your_github_personal_access_token_here

# Optional
PORT=3000
```

4. **Run the application**

```bash
# Development mode (with hot reload)
pnpm run start:dev

# Production mode
pnpm run build
pnpm run start:prod
```

The server will start on `http://localhost:3000` (or the next available port).

### Environment Variables

| Variable            | Required | Description                                    |
| ------------------- | -------- | ---------------------------------------------- |
| `ANTHROPIC_API_KEY` | Yes      | Your Anthropic API key for Claude AI           |
| `GITHUB_TOKEN`      | Yes      | GitHub Personal Access Token with `repo` scope |
| `PORT`              | No       | Server port (default: 3000)                    |

## 📁 Project Structure

```
src/
├── agent/
│   ├── code-review.agent.ts      # Main agent implementation
│   └── tools/
│       ├── fetch-pr-changes.tool.ts
│       ├── security-checker.tool.ts
│       ├── code-analyzer.tool.ts
│       ├── performance-analyzer.tool.ts
│       └── generate-report.tool.ts
├── github/
│   └── github.service.ts          # GitHub API integration
├── review/
│   ├── review.controller.ts       # API endpoints
│   ├── review.service.ts          # Business logic
│   └── review.dto.ts              # Data transfer objects
├── app.module.ts                  # Application module
└── main.ts                        # Application entry point
```

## 🧪 Testing

```bash
# Unit tests
pnpm run test

# E2E tests
pnpm run test:e2e

# Test coverage
pnpm run test:cov
```

## 🔧 Development

```bash
# Format code
pnpm run format

# Lint code
pnpm run lint

# Build for production
pnpm run build
```

## 📝 License

UNLICENSED - Private project

## 🤝 Contributing

This is a private project. For questions or issues, please contact the maintainers.
