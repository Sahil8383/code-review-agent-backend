import { tool } from '@langchain/core/tools';
import { z } from 'zod';

const securityCheckSchema = z.object({
  code: z.string().describe('Code snippet to analyze for security issues'),
  language: z
    .string()
    .optional()
    .describe('Programming language (js, ts, py, etc)'),
});

const SECURITY_PATTERNS: Record<
  string,
  { regex: RegExp; issue: string; severity: string }[]
> = {
  js: [
    {
      regex: /eval\s*\(/,
      issue: 'Use of eval() - potential code injection vulnerability',
      severity: 'high',
    },
    {
      regex: /innerHTML\s*=|dangerouslySetInnerHTML/,
      issue: 'Direct HTML injection - XSS vulnerability risk',
      severity: 'high',
    },
    {
      regex: /document\.write/,
      issue: 'document.write is deprecated and can cause XSS',
      severity: 'medium',
    },
    {
      regex: /\/\/.*(password|secret|api[_-]?key)/i,
      issue: 'Hardcoded credentials found in comments',
      severity: 'critical',
    },
    {
      regex: /(password|secret|api[_-]?key|token)\s*=\s*['"][^'"]{5,}['"]/i,
      issue: 'Potential hardcoded secret/credential',
      severity: 'critical',
    },
  ],
  ts: [
    {
      regex: /any\s*[;,)}]/,
      issue: 'Use of "any" type disables TypeScript safety',
      severity: 'low',
    },
    {
      regex: /!(\w+)\s*\./,
      issue: 'Non-null assertion operator (!) - unsafe type bypass',
      severity: 'medium',
    },
  ],
  sql: [
    {
      regex: /WHERE\s+\w+\s*=\s*['"].*['"]/i,
      issue: 'Potential SQL injection - use parameterized queries',
      severity: 'critical',
    },
    {
      regex: /SELECT\s+\*/i,
      issue: 'SELECT * is inefficient, specify columns needed',
      severity: 'low',
    },
  ],
};

export function createSecurityCheckerTool() {
  return tool(
    (input) => {
      const { code, language = 'js' } = input;
      const patterns = SECURITY_PATTERNS[language] || SECURITY_PATTERNS.js;
      const issues: Array<{
        issue: string;
        severity: string;
        matchCount: number;
        example: RegExpMatchArray | null;
      }> = [];

      for (const pattern of patterns) {
        const matches = code.match(pattern.regex);
        if (matches) {
          issues.push({
            issue: pattern.issue,
            severity: pattern.severity,
            matchCount: matches.length,
            example: matches,
          });
        }
      }

      return JSON.stringify({
        codeLength: code.length,
        language,
        issuesFound: issues.length,
        issues,
        riskLevel:
          issues.length === 0
            ? 'low'
            : issues.some((i) => i.severity === 'critical')
              ? 'critical'
              : 'medium',
      });
    },
    {
      name: 'security_checker',
      description:
        'Analyze code for common security vulnerabilities like SQL injection, XSS, hardcoded credentials, etc.',
      schema: securityCheckSchema,
    },
  );
}
