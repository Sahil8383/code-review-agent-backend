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
}
