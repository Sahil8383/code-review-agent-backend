import { Injectable } from '@nestjs/common';
import { CodeReviewAgent } from '../agent/code-review.agent';

export interface PRFile {
  filename: string;
  changes: number;
  type: string;
}

export interface PRInfo {
  title: string;
  author: string;
  filesCount: number;
  totalChanges: number;
  files: PRFile[];
}

export interface ReviewReport {
  status: string;
  prTitle: string;
  author: string;
  overallScore: number;
  scoreBand: string;
  summary: {
    totalIssuesFound: number;
    securityIssues: number;
    securityRiskLevel: string;
    performanceIssues: number;
    performanceRating: string;
    codeQualityIssues: number;
    codeComplexity: string;
  };
  detailedFindings: {
    security: Record<string, unknown>;
    codeQuality: Record<string, unknown>;
    performance: Record<string, unknown>;
  };
  recommendations: string[];
  finalizationMessage: string;
}

export interface CleanReview {
  prInfo: PRInfo | null;
  report: ReviewReport | null;
  summary: string | null;
}

interface LangChainMessage {
  type?: string;
  name?: string;
  status?: string;
  content?: string | Array<{ type?: string; text?: string }>;
}

interface ParsedPRData {
  title?: string;
  author?: string;
  filesCount?: number;
  totalChanges?: number;
  files?: PRFile[];
}

interface StreamEvent {
  event?: string;
  name?: string;
  data?: {
    input?: unknown;
    output?: unknown;
    chunk?: {
      content?: unknown;
    };
  };
}

interface FormattedStreamEvent {
  type: string;
  data: Record<string, unknown> | null;
}

@Injectable()
export class ReviewService {
  constructor(private codeReviewAgent: CodeReviewAgent) {}

  private extractCleanReview(messages: LangChainMessage[]): CleanReview {
    let prInfo: PRInfo | null = null;
    let report: ReviewReport | null = null;
    let summary: string | null = null;

    // Extract PR info from fetch_pr_changes tool result
    const prChangesMessage = messages.find(
      (
        msg,
      ): msg is LangChainMessage & {
        type: string;
        name: string;
        status: string;
        content: string;
      } =>
        msg.type === 'tool' &&
        msg.name === 'fetch_pr_changes' &&
        msg.status === 'success' &&
        typeof msg.content === 'string',
    );
    if (prChangesMessage?.content) {
      try {
        const prData = JSON.parse(prChangesMessage.content) as ParsedPRData;
        prInfo = {
          title: prData.title || '',
          author: prData.author || '',
          filesCount: prData.filesCount || 0,
          totalChanges: prData.totalChanges || 0,
          files: prData.files || [],
        };
      } catch {
        // Ignore parsing errors
      }
    }

    // Extract report from generate_report tool result
    const reportMessage = messages.find(
      (
        msg,
      ): msg is LangChainMessage & {
        type: string;
        name: string;
        status: string;
        content: string;
      } =>
        msg.type === 'tool' &&
        msg.name === 'generate_report' &&
        msg.status === 'success' &&
        typeof msg.content === 'string',
    );
    if (reportMessage?.content) {
      try {
        report = JSON.parse(reportMessage.content) as ReviewReport;
      } catch {
        // Ignore parsing errors
      }
    }

    // Extract final summary from last AI message
    const aiMessages = messages.filter(
      (msg): msg is LangChainMessage & { type: string } => msg.type === 'ai',
    );
    if (aiMessages.length > 0) {
      const lastAIMessage = aiMessages[aiMessages.length - 1];
      if (lastAIMessage.content) {
        // Handle both string and array content formats
        if (typeof lastAIMessage.content === 'string') {
          summary = lastAIMessage.content;
        } else if (Array.isArray(lastAIMessage.content)) {
          // Extract text from content array
          const textParts = lastAIMessage.content
            .filter(
              (part): part is { type: string; text: string } =>
                part.type === 'text' && typeof part.text === 'string',
            )
            .map((part) => part.text);
          summary = textParts.length > 0 ? textParts.join('\n') : null;
        }
      }
    }

    return {
      prInfo,
      report,
      summary,
    };
  }

  async reviewPullRequest(owner: string, repo: string, prNumber: number) {
    try {
      const result = await this.codeReviewAgent.reviewPullRequest(
        owner,
        repo,
        prNumber,
      );

      // Extract clean data from LangChain messages
      const messages = result?.messages || [];
      const cleanReview = this.extractCleanReview(messages);

      return {
        success: true,
        review: cleanReview,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async *streamReviewPullRequest(
    owner: string,
    repo: string,
    prNumber: number,
  ): AsyncGenerator<FormattedStreamEvent, void, unknown> {
    let finalReport: ReviewReport | null = null;
    let prInfo: PRInfo | null = null;
    const analysisResults: Record<string, unknown> = {};

    try {
      const stream = this.codeReviewAgent.streamReviewPullRequest(
        owner,
        repo,
        prNumber,
      );

      for await (const event of stream) {
        // Format event for frontend consumption
        const formattedEvent = this.formatStreamEvent(event);
        if (formattedEvent) {
          // Extract data for final report
          if (
            formattedEvent.type === 'status' &&
            formattedEvent.data?.status === 'tool_complete'
          ) {
            const toolName = formattedEvent.data?.tool as string | undefined;
            const result = formattedEvent.data?.result;

            if (toolName === 'fetch_pr_changes' && result) {
              try {
                const prData =
                  typeof result === 'string'
                    ? (JSON.parse(result) as ParsedPRData)
                    : (result as ParsedPRData);
                prInfo = {
                  title: prData.title || '',
                  author: prData.author || '',
                  filesCount: prData.filesCount || 0,
                  totalChanges: prData.totalChanges || 0,
                  files: prData.files || [],
                };
              } catch {
                // Ignore parsing errors
              }
            } else if (toolName === 'generate_report' && result) {
              try {
                const reportData =
                  typeof result === 'string'
                    ? (JSON.parse(result) as ReviewReport)
                    : (result as ReviewReport);
                finalReport = reportData;
              } catch {
                // Ignore parsing errors
              }
            } else if (result && toolName) {
              // Store analysis results
              analysisResults[toolName] = result;
            }
          }

          yield formattedEvent;
        }
      }

      // Send final report if available
      if (finalReport) {
        yield {
          type: 'final_report',
          data: {
            report: finalReport,
            prInfo: prInfo,
          },
        };
      }

      // Send completion event
      yield {
        type: 'done',
        data: {
          report: finalReport,
          prInfo: prInfo,
        },
      };
    } catch (error) {
      yield {
        type: 'error',
        data: {
          message:
            error instanceof Error ? error.message : 'Unknown error occurred',
        },
      };
    }
  }

  private formatStreamEvent(event: StreamEvent): FormattedStreamEvent | null {
    // Handle different event types from LangGraph streamEvents
    const eventType = event?.event;
    const eventName = event?.name;

    // Tool call start - provide clear one-liner message
    if (eventType === 'on_tool_start' && eventName) {
      const toolDisplayName = this.getToolDisplayName(eventName);
      const message = this.getToolStartMessage(eventName, event.data?.input);

      return {
        type: 'status',
        data: {
          status: 'tool_start',
          tool: eventName,
          toolDisplayName: toolDisplayName,
          message: message,
        },
      };
    }

    // Tool call end (with result) - provide summary of what was found
    if (eventType === 'on_tool_end' && eventName) {
      let toolResult: unknown = event.data?.output;

      // Try to parse JSON if it's a string
      if (typeof toolResult === 'string') {
        try {
          toolResult = JSON.parse(toolResult);
        } catch {
          // Keep as string if not valid JSON
        }
      }

      const toolDisplayName = this.getToolDisplayName(eventName);
      const message = this.getToolResultMessage(eventName, toolResult);

      return {
        type: 'status',
        data: {
          status: 'tool_complete',
          tool: eventName,
          toolDisplayName: toolDisplayName,
          message: message,
          result: toolResult,
        },
      };
    }

    // LLM start (when AI is thinking/planning)
    if (eventType === 'on_llm_start') {
      return {
        type: 'status',
        data: {
          status: 'thinking',
          message: '🤔 Analyzing PR and planning review strategy...',
        },
      };
    }

    // LLM token (streaming AI response) - only if it's meaningful content
    if (eventType === 'on_llm_stream') {
      const content = event.data?.chunk?.content;
      if (content && typeof content === 'string' && content.trim().length > 0) {
        return {
          type: 'ai_token',
          data: {
            content: content,
          },
        };
      }
    }

    // LLM end (AI finished generating)
    if (eventType === 'on_llm_end') {
      return {
        type: 'status',
        data: {
          status: 'thinking_complete',
          message: '✅ Analysis step completed',
        },
      };
    }

    // Agent step start - only for meaningful steps
    if (eventType === 'on_chain_start' && eventName === 'agent') {
      return {
        type: 'status',
        data: {
          status: 'agent_thinking',
          message: '🧠 Agent is processing and deciding next action...',
        },
      };
    }

    // Tools step start
    if (eventType === 'on_chain_start' && eventName === 'tools') {
      return {
        type: 'status',
        data: {
          status: 'tools_executing',
          message: '⚙️ Executing analysis tools...',
        },
      };
    }

    return null;
  }

  private getToolDisplayName(toolName: string): string {
    const displayNames: Record<string, string> = {
      fetch_pr_changes: 'Fetching PR Changes',
      security_checker: 'Security Analysis',
      code_analyzer: 'Code Quality Analysis',
      performance_analyzer: 'Performance Analysis',
      generate_report: 'Generating Report',
    };
    return displayNames[toolName] || toolName;
  }

  private getToolStartMessage(toolName: string, input?: unknown): string {
    const messages: Record<string, (input?: unknown) => string> = {
      fetch_pr_changes: () => '📥 Fetching pull request changes from GitHub...',
      security_checker: (input) => {
        const code =
          typeof input === 'object' && input !== null && 'code' in input
            ? String(input.code).substring(0, 50)
            : '';
        return `🔒 Analyzing code for security vulnerabilities${code ? ` (${code}...)` : ''}...`;
      },
      code_analyzer: (input) => {
        const code =
          typeof input === 'object' && input !== null && 'code' in input
            ? String(input.code).substring(0, 50)
            : '';
        return `📊 Analyzing code quality and best practices${code ? ` (${code}...)` : ''}...`;
      },
      performance_analyzer: (input) => {
        const code =
          typeof input === 'object' && input !== null && 'code' in input
            ? String(input.code).substring(0, 50)
            : '';
        return `⚡ Analyzing performance and optimization opportunities${code ? ` (${code}...)` : ''}...`;
      },
      generate_report: () =>
        '📝 Compiling all findings into comprehensive report...',
    };

    const getMessage = messages[toolName] || (() => `Executing ${toolName}...`);
    return getMessage(input);
  }

  private getToolResultMessage(toolName: string, result: unknown): string {
    try {
      const parsedResult =
        typeof result === 'string'
          ? (JSON.parse(result) as Record<string, unknown>)
          : (result as Record<string, unknown>);

      switch (toolName) {
        case 'fetch_pr_changes': {
          const filesCount = (parsedResult?.filesCount as number) || 0;
          const totalChanges = (parsedResult?.totalChanges as number) || 0;
          return `✅ Fetched PR: ${filesCount} file(s) changed, ${totalChanges} total changes`;
        }
        case 'security_checker': {
          const issuesFound = (parsedResult?.issuesFound as number) || 0;
          const riskLevel = (parsedResult?.riskLevel as string) || 'low';
          if (issuesFound === 0) {
            return `✅ Security check: No vulnerabilities found (${riskLevel} risk)`;
          }
          return `⚠️ Security check: Found ${issuesFound} issue(s) - ${String(riskLevel).toUpperCase()} risk level`;
        }
        case 'code_analyzer': {
          const lineCount = (parsedResult?.lineCount as number) || 0;
          const suggestions = parsedResult?.suggestions as unknown[];
          const suggestionsCount = Array.isArray(suggestions)
            ? suggestions.length
            : 0;
          return `✅ Code quality: Analyzed ${lineCount} lines, ${suggestionsCount} suggestion(s)`;
        }
        case 'performance_analyzer': {
          const issuesFound = (parsedResult?.issuesFound as number) || 0;
          const rating =
            (parsedResult?.rating as string) ||
            (parsedResult?.overallRating as string) ||
            'good';
          if (issuesFound === 0) {
            return `✅ Performance: No issues found (${rating} rating)`;
          }
          return `⚠️ Performance: Found ${issuesFound} issue(s) (${rating} rating)`;
        }
        case 'generate_report': {
          const overallScore = (parsedResult?.overallScore as number) || 0;
          const summary = parsedResult?.summary as
            | { totalIssuesFound?: number }
            | undefined;
          const totalIssues = summary?.totalIssuesFound || 0;
          return `✅ Report generated: Overall score ${overallScore}/100, ${totalIssues} total issue(s) found`;
        }
        default:
          return `✅ ${this.getToolDisplayName(toolName)} completed`;
      }
    } catch {
      return `✅ ${this.getToolDisplayName(toolName)} completed`;
    }
  }
}
