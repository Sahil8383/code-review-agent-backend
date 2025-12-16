import { tool } from '@langchain/core/tools';
import { z } from 'zod';

const generateReportSchema = z.object({
  findings: z.string().describe('JSON string of all findings from analysis'),
  prTitle: z.string().describe('PR title'),
  authorName: z.string().describe('PR author name'),
});

export function createGenerateReportTool() {
  return tool(
    (input) => {
      try {
        const findings = JSON.parse(input.findings) as {
          security?: {
            riskLevel?: string;
            issues?: any[];
            issuesFound?: number;
            recommendations?: string[];
          };
          codeQuality?: {
            lineCount?: number;
            complexity?: string;
            suggestions?: string[];
          };
          performance?: {
            rating?: string;
            overallRating?: string;
            issues?: any[];
            issuesFound?: number;
            recommendations?: string[];
          };
        };

        // Extract issues from each category (handle both 'issues' array and 'issuesFound' number)
        const securityIssues =
          findings.security?.issues ||
          (findings.security?.issuesFound
            ? Array(findings.security.issuesFound).fill({})
            : []);
        const performanceIssues =
          findings.performance?.issues ||
          (findings.performance?.issuesFound
            ? Array(findings.performance.issuesFound).fill({})
            : []);
        const codeQualityIssues = findings.codeQuality?.suggestions || [];

        // Calculate scores based on risk levels and issues
        const baseScore = 100;

        // Security penalties based on risk level
        const securityRiskLevel =
          findings.security?.riskLevel?.toLowerCase() || 'low';
        const securityPenalty =
          securityRiskLevel === 'critical'
            ? 30
            : securityRiskLevel === 'high'
              ? 20
              : securityRiskLevel === 'medium'
                ? 10
                : securityIssues.length * 5;

        // Performance penalties (handle both 'rating' and 'overallRating')
        const performanceRating =
          (
            findings.performance?.rating || findings.performance?.overallRating
          )?.toLowerCase() || 'excellent';
        const performancePenalty =
          performanceRating === 'poor'
            ? 15
            : performanceRating === 'needs improvement'
              ? 10
              : performanceIssues.length * 3;

        // Code quality penalties
        const qualityPenalty = codeQualityIssues.length * 2;

        const overallScore = Math.max(
          0,
          baseScore - securityPenalty - performancePenalty - qualityPenalty,
        );

        const totalIssuesFound =
          securityIssues.length +
          performanceIssues.length +
          codeQualityIssues.length;

        return JSON.stringify({
          status: 'completed',
          prTitle: input.prTitle,
          author: input.authorName,
          overallScore,
          scoreBand:
            overallScore >= 80
              ? 'Excellent'
              : overallScore >= 60
                ? 'Good'
                : overallScore >= 40
                  ? 'Needs Improvement'
                  : 'Critical Issues',
          summary: {
            totalIssuesFound,
            securityIssues: securityIssues.length,
            securityRiskLevel: findings.security?.riskLevel || 'unknown',
            performanceIssues: performanceIssues.length,
            performanceRating:
              findings.performance?.rating ||
              findings.performance?.overallRating ||
              'unknown',
            codeQualityIssues: codeQualityIssues.length,
            codeComplexity: findings.codeQuality?.complexity || 'unknown',
          },
          detailedFindings: {
            security: findings.security,
            codeQuality: findings.codeQuality,
            performance: findings.performance,
          },
          recommendations: [
            securityIssues.length > 0 &&
              'Address security vulnerabilities with priority',
            performanceIssues.length > 0 &&
              'Optimize identified performance bottlenecks',
            codeQualityIssues.length > 0 &&
              'Refactor for improved maintainability',
            totalIssuesFound === 0 && 'Add unit tests for new functionality',
          ].filter(Boolean),
          finalizationMessage: `Code review complete. ${overallScore >= 80 ? '✅ Approved with minor suggestions' : '⚠️ Changes requested before merge'}`,
        });
      } catch (error) {
        console.error('Error generating report:', error);
        return JSON.stringify({
          status: 'error',
          error: `Failed to generate report: ${error instanceof Error ? error.message : 'Unknown error'}`,
        });
      }
    },
    {
      name: 'generate_report',
      description:
        'Compile all analysis findings into a structured code review report with scoring and recommendations.',
      schema: generateReportSchema,
    },
  );
}
