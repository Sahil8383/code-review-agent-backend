import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { GithubService } from '../../github/github.service';

const fetchPRChangeSchema = z.object({
  owner: z.string().describe('GitHub repository owner'),
  repo: z.string().describe('GitHub repository name'),
  prNumber: z.number().describe('Pull request number'),
});

export function createFetchPRChangesTool(githubService: GithubService) {
  return tool(
    async (input) => {
      const prData = await githubService.getPRData(
        input.owner,
        input.repo,
        input.prNumber,
      );

      // Filter out files that shouldn't be reviewed
      const reviewableFiles = prData.files.filter((file) =>
        githubService.shouldReviewFile(file.filename),
      );

      return JSON.stringify({
        title: prData.title,
        author: prData.author,
        filesCount: reviewableFiles.length,
        totalChanges: prData.totalChanges,
        files: reviewableFiles.map((f) => ({
          filename: f.filename,
          changes: f.additions + f.deletions,
          type: f.filename.split('.').pop(),
          snippet: githubService.extractCodeSnippets(f.patch, 30),
        })),
      });
    },
    {
      name: 'fetch_pr_changes',
      description:
        'Fetch the files and changes made in a GitHub pull request. Returns file list with code snippets.',
      schema: fetchPRChangeSchema,
    },
  );
}
