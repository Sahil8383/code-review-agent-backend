import { Injectable } from '@nestjs/common';
import { ChatAnthropic } from '@langchain/anthropic';
import { createReactAgent } from '@langchain/langgraph/prebuilt';
import type { StructuredToolInterface } from '@langchain/core/tools';
import { GithubService } from '../github/github.service';
import { createFetchPRChangesTool } from './tools/fetch-pr-changes.tool';
import { createSecurityCheckerTool } from './tools/security-checker.tool';
import { createCodeAnalyzerTool } from './tools/code-analyzer.tool';
import { createPerformanceAnalyzerTool } from './tools/performance-analyzer.tool';
import { createGenerateReportTool } from './tools/generate-report.tool';

@Injectable()
export class CodeReviewAgent {
  private model: ChatAnthropic;
  private tools: StructuredToolInterface[];

  constructor(private githubService: GithubService) {
    this.model = new ChatAnthropic({
      modelName: 'claude-3-5-haiku-20241022',
      apiKey: process.env.ANTHROPIC_API_KEY,
      temperature: 0.3,
    });

    this.tools = [
      createFetchPRChangesTool(this.githubService),
      createSecurityCheckerTool(),
      createCodeAnalyzerTool(),
      createPerformanceAnalyzerTool(),
      createGenerateReportTool(),
    ];
  }

  async reviewPullRequest(owner: string, repo: string, prNumber: number) {
    const systemPrompt = `You are an expert code reviewer with deep knowledge of security, performance, and code quality.

Your job is to review a GitHub pull request and provide comprehensive feedback.

IMPORTANT INSTRUCTIONS FOR TOOL CALLING:
1. First, ALWAYS use the fetch_pr_changes tool to get the PR data
2. Then analyze each file using security_checker, code_analyzer, and performance_analyzer tools
3. Finally, use generate_report to compile all findings

Be thorough but concise. Focus on:
- Security vulnerabilities (CRITICAL)
- Performance issues (HIGH)
- Code quality improvements (MEDIUM)
- Best practices (LOW)

Provide actionable feedback with code examples.`;

    const agent = createReactAgent({
      llm: this.model,
      tools: this.tools,
    });

    const input = {
      messages: [
        {
          role: 'system',
          content: systemPrompt,
        },
        {
          role: 'user',
          content: `Please review the GitHub PR: ${owner}/${repo}#${prNumber}. 
          
          Steps:
          1. Fetch the PR changes using fetch_pr_changes tool with owner="${owner}", repo="${repo}", prNumber=${prNumber}
          2. For each file, analyze security, code quality, and performance
          3. Generate a comprehensive report using generate_report tool
          
          Be thorough and provide actionable feedback.`,
        },
      ],
    };

    try {
      const result = await agent.invoke(input);
      return result;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Code review failed: ${errorMessage}`);
    }
  }

  async *streamReviewPullRequest(
    owner: string,
    repo: string,
    prNumber: number,
  ): AsyncGenerator<Record<string, unknown>, void, unknown> {
    const systemPrompt = `You are an expert code reviewer with deep knowledge of security, performance, and code quality.

Your job is to review a GitHub pull request and provide comprehensive feedback.

IMPORTANT INSTRUCTIONS FOR TOOL CALLING:
1. First, ALWAYS use the fetch_pr_changes tool to get the PR data
2. Then analyze each file using security_checker, code_analyzer, and performance_analyzer tools
3. Finally, use generate_report to compile all findings

Be thorough but concise. Focus on:
- Security vulnerabilities (CRITICAL)
- Performance issues (HIGH)
- Code quality improvements (MEDIUM)
- Best practices (LOW)

Provide actionable feedback with code examples.`;

    const agent = createReactAgent({
      llm: this.model,
      tools: this.tools,
    });

    const input = {
      messages: [
        {
          role: 'system',
          content: systemPrompt,
        },
        {
          role: 'user',
          content: `Please review the GitHub PR: ${owner}/${repo}#${prNumber}. 
          
          Steps:
          1. Fetch the PR changes using fetch_pr_changes tool with owner="${owner}", repo="${repo}", prNumber=${prNumber}
          2. For each file, analyze security, code quality, and performance
          3. Generate a comprehensive report using generate_report tool
          
          Be thorough and provide actionable feedback.`,
        },
      ],
    };

    try {
      // Use streamEvents to get all events, filtering will be done in service layer
      const stream = agent.streamEvents(input, {
        version: 'v2',
      });

      for await (const event of stream) {
        // Filter events here to only yield meaningful ones
        const eventType = (event as { event?: string }).event;
        const runType = (event as { name?: string }).name;

        // Include tool start/end events
        if (eventType === 'on_tool_start' || eventType === 'on_tool_end') {
          yield event as Record<string, unknown>;
          continue;
        }

        // Include LLM start/stream/end events for AI thinking
        if (
          eventType === 'on_llm_start' ||
          eventType === 'on_llm_stream' ||
          eventType === 'on_llm_end'
        ) {
          yield event as Record<string, unknown>;
          continue;
        }

        // Include chain start for agent steps (but filter out internal ones)
        if (eventType === 'on_chain_start' || eventType === 'on_chain_end') {
          // Only include meaningful chain events
          if (
            runType === 'agent' ||
            runType === 'tools' ||
            runType === '__end__'
          ) {
            yield event as Record<string, unknown>;
          }
        }
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Code review failed: ${errorMessage}`);
    }
  }
}
