import { tool } from '@langchain/core/tools';
import { z } from 'zod';

const performanceSchema = z.object({
  code: z.string().describe('Code snippet to analyze for performance issues'),
  language: z.string().optional(),
});

type PerformancePattern = {
  pattern: RegExp;
  issue: string;
  severity: string;
};

const PERFORMANCE_PATTERNS: Record<string, PerformancePattern[]> = {
  js: [
    {
      pattern: /for\s*\(.*\)\s*{\s*.*\.includes\(|\.indexOf\(/,
      issue: 'O(n²) loop with array search - use Set for O(1) lookups',
      severity: 'medium',
    },
    {
      pattern: /document\.querySelector.*?loop|for.*document\./,
      issue: 'DOM queries inside loops - cache selector results',
      severity: 'high',
    },
    {
      pattern: /\.map\(.*\)\.filter\(|\.filter\(.*\)\.map\(/,
      issue: 'Multiple iterations on arrays - combine map/filter',
      severity: 'low',
    },
    {
      pattern: /async\s+\w+\s*\(\).*await.*await/,
      issue: 'Sequential awaits that could be parallel - use Promise.all()',
      severity: 'medium',
    },
    {
      pattern: /JSON\.parse.*JSON\.stringify/,
      issue: 'Deep cloning with JSON - consider faster alternatives',
      severity: 'low',
    },
  ],
  python: [
    {
      pattern: /for.*in.*for.*in/,
      issue: 'Nested loops - consider list comprehension or numpy',
      severity: 'medium',
    },
    {
      pattern: /append.*for|extend.*for/,
      issue: 'List building in loops - use list comprehension',
      severity: 'low',
    },
  ],
};

export function createPerformanceAnalyzerTool() {
  return tool(
    (input) => {
      const { code, language = 'js' } = input;
      const patterns: PerformancePattern[] =
        PERFORMANCE_PATTERNS[language] || PERFORMANCE_PATTERNS.js;
      const issues: {
        issue: string;
        severity: string;
      }[] = [];

      for (const p of patterns) {
        if (p.pattern.test(code)) {
          issues.push({
            issue: p.issue,
            severity: p.severity,
          });
        }
      }

      return JSON.stringify({
        language,
        performanceIssuesFound: issues.length,
        issues,
        overallRating:
          issues.length === 0
            ? 'Excellent'
            : issues.length < 3
              ? 'Good'
              : 'Needs Improvement',
        recommendations: [
          'Profile code before and after optimization',
          'Focus on algorithmic improvements over micro-optimizations',
          'Consider code readability vs performance tradeoffs',
        ],
      });
    },
    {
      name: 'performance_analyzer',
      description:
        'Identify performance bottlenecks like O(n²) loops, inefficient DOM access, sequential awaits, etc.',
      schema: performanceSchema,
    },
  );
}
