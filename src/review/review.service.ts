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
    try {
      const stream = this.codeReviewAgent.streamReviewPullRequest(
        owner,
        repo,
        prNumber,
      );

      for await (const event of stream) {
        // Format event for frontend consumption (similar to Cursor)
        const formattedEvent = this.formatStreamEvent(event);
        if (formattedEvent) {
          yield formattedEvent;
        }
      }

      // Send completion event
      yield {
        type: 'done',
        data: null,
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

    // Tool call start
    if (eventType === 'on_tool_start' && eventName) {
      const toolDisplayName = this.getToolDisplayName(eventName);
      return {
        type: 'tool_call',
        data: {
          tool: eventName,
          toolDisplayName: toolDisplayName,
          status: 'started',
          input: event.data?.input ?? null,
          message: `Calling ${toolDisplayName}...`,
        },
      };
    }

    // Tool call end (with result)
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
      return {
        type: 'tool_result',
        data: {
          tool: eventName,
          toolDisplayName: toolDisplayName,
          status: 'completed',
          result: toolResult,
          message: `${toolDisplayName} completed`,
        },
      };
    }

    // AI message chunk (streaming text)
    if (eventType === 'on_chain_stream' && eventName === '__end__') {
      const content = event.data?.chunk?.content;
      if (content) {
        return {
          type: 'ai_message',
          data: {
            content:
              typeof content === 'string' ? content : JSON.stringify(content),
            delta: typeof content === 'string' ? content : '',
          },
        };
      }
    }

    // AI message token (for streaming tokens)
    if (eventType === 'on_chain_stream') {
      const content = event.data?.chunk?.content;
      if (content && typeof content === 'string') {
        return {
          type: 'ai_token',
          data: {
            content: content,
          },
        };
      }
    }

    // Agent step (status updates)
    if (eventType === 'on_chain_start' && eventName) {
      return {
        type: 'status',
        data: {
          status: eventName,
          message: this.getStatusMessage(eventName),
        },
      };
    }

    // LLM start (when AI is thinking)
    if (eventType === 'on_llm_start') {
      return {
        type: 'status',
        data: {
          status: 'thinking',
          message: 'AI is analyzing...',
        },
      };
    }

    // LLM token (streaming AI response)
    if (eventType === 'on_llm_stream') {
      const content = event.data?.chunk?.content;
      if (content && typeof content === 'string') {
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
          status: 'ai_complete',
          message: 'AI analysis complete',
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

  private getStatusMessage(status: string): string {
    const messages: Record<string, string> = {
      agent: 'Agent is processing...',
      llm: 'AI is analyzing...',
      tool: 'Executing tool...',
    };
    return messages[status] || `Processing: ${status}`;
  }
}
