import { tool } from '@langchain/core/tools';
import { z } from 'zod';

const codeAnalyzerSchema = z.object({
  code: z.string().describe('Code snippet to analyze'),
  language: z.string().optional().describe('Programming language'),
});

const CODE_QUALITY_CHECKS = {
  functionLength: (code: string) => {
    const functionMatches = code.match(
      /function\s+\w+|const\s+\w+\s*=\s*\(|async\s+\(/g,
    );
    const lines = code.split('\n').length;
    return {
      avgFunctionSize: functionMatches ? lines / functionMatches.length : 0,
      recommendation:
        lines > 100 ? 'Consider breaking into smaller functions' : 'Good',
    };
  },
  complexity: (code: string) => {
    const nestedLevels = (code.match(/{/g) || []).length;
    return {
      nesting: nestedLevels,
      isComplex: nestedLevels > 5,
      recommendation:
        nestedLevels > 5
          ? 'High nesting complexity - refactor to reduce'
          : 'Acceptable',
    };
  },
  naming: (code: string) => {
    const issues: string[] = [];
    if (code.match(/let\s+[a-z]\s*=/))
      issues.push('Single letter variables found');
    if (code.match(/var\s+/))
      issues.push('Use of "var" - prefer "const" or "let"');
    return { issues, count: issues.length };
  },
  comments: (code: string) => {
    const comments = (code.match(/\/\/|\/\*/g) || []).length;
    const lines = code.split('\n').length;
    const ratio = comments / lines;
    return {
      commentCount: comments,
      ratio: ratio.toFixed(2),
      recommendation: ratio < 0.05 ? 'Add more comments/documentation' : 'Good',
    };
  },
};

export function createCodeAnalyzerTool() {
  return tool(
    (input) => {
      const { code } = input;

      return JSON.stringify({
        codeLength: code.length,
        lineCount: code.split('\n').length,
        checks: {
          functionLength: CODE_QUALITY_CHECKS.functionLength(code),
          complexity: CODE_QUALITY_CHECKS.complexity(code),
          naming: CODE_QUALITY_CHECKS.naming(code),
          comments: CODE_QUALITY_CHECKS.comments(code),
        },
        suggestions: [
          'Follow consistent naming conventions',
          'Keep functions focused and single-purpose',
          'Reduce cognitive complexity in complex sections',
          'Add JSDoc comments for public functions',
        ],
      });
    },
    {
      name: 'code_analyzer',
      description:
        'Analyze code quality including naming conventions, function size, complexity, and documentation.',
      schema: codeAnalyzerSchema,
    },
  );
}
