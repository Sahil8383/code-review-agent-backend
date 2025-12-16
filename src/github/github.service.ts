import { Injectable } from '@nestjs/common';
import { Octokit } from '@octokit/rest';

interface PRDiff {
  filename: string;
  patch: string;
  additions: number;
  deletions: number;
  status: string;
}

interface PRData {
  title: string;
  description: string;
  author: string;
  files: PRDiff[];
  totalChanges: number;
}

@Injectable()
export class GithubService {
  private octokit: Octokit;

  constructor() {
    const token = process.env.GITHUB_TOKEN;
    if (!token) {
      throw new Error('GITHUB_TOKEN environment variable is required');
    }
    this.octokit = new Octokit({ auth: token });
  }

  async getPRData(
    owner: string,
    repo: string,
    prNumber: number,
  ): Promise<PRData> {
    try {
      // Fetch PR details
      const { data: pr } = await this.octokit.pulls.get({
        owner,
        repo,
        pull_number: prNumber,
      });

      // Fetch files changed in PR
      const { data: files } = await this.octokit.pulls.listFiles({
        owner,
        repo,
        pull_number: prNumber,
      });

      const prDiffs: PRDiff[] = files.map((file) => ({
        filename: file.filename,
        patch: file.patch || '',
        additions: file.additions,
        deletions: file.deletions,
        status: file.status,
      }));

      return {
        title: pr.title,
        description: pr.body || '',
        author: pr.user?.login || 'unknown',
        files: prDiffs,
        totalChanges: prDiffs.reduce(
          (sum, f) => sum + f.additions + f.deletions,
          0,
        ),
      };
    } catch (error) {
      throw new Error(
        `Failed to fetch PR data: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    }
  }

  // Helper to validate if a file should be reviewed
  shouldReviewFile(filename: string): boolean {
    const ignoredPatterns = [
      /node_modules\//,
      /\.git\//,
      /dist\//,
      /build\//,
      /\.lock$/,
      /\.min\.(js|css)$/,
      /package-lock\.json$/,
      /yarn\.lock$/,
    ];

    return !ignoredPatterns.some((pattern) => pattern.test(filename));
  }

  // Helper to extract code snippets from diff
  extractCodeSnippets(patch: string, maxLines: number = 50): string {
    if (!patch) return '';

    const lines = patch.split('\n');
    const relevantLines = lines
      .slice(0, maxLines)
      .filter((line) => line.startsWith('+') || line.startsWith('-'))
      .map((line) => line.substring(1))
      .join('\n');

    return relevantLines;
  }
}
