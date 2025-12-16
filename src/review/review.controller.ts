import { Controller, Post, Body, Res } from '@nestjs/common';
import { ReviewService } from './review.service';
import { CreateReviewDto } from './review.dto';
import type { Response } from 'express';

@Controller('api/review')
export class ReviewController {
  constructor(private reviewService: ReviewService) {}

  @Post('github')
  async reviewGithubPR(@Body() dto: CreateReviewDto) {
    return this.reviewService.reviewPullRequest(
      dto.owner,
      dto.repo,
      dto.prNumber,
    );
  }

  @Post('github/stream')
  async streamReviewGithubPR(
    @Body() dto: CreateReviewDto,
    @Res() res: Response,
  ) {
    // Set headers for SSE
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // Disable buffering in nginx

    try {
      const stream = this.reviewService.streamReviewPullRequest(
        dto.owner,
        dto.repo,
        dto.prNumber,
      );

      for await (const event of stream) {
        // Format as SSE
        const data = JSON.stringify(event);
        res.write(`data: ${data}\n\n`);

        // Flush the response to send immediately (if available)
        // Note: flush() is not in Express Response types but may be available
        if (
          'flush' in res &&
          typeof (res as { flush?: () => void }).flush === 'function'
        ) {
          (res as { flush: () => void }).flush();
        }
      }

      res.end();
    } catch (error) {
      const errorEvent = {
        type: 'error',
        data: {
          message:
            error instanceof Error ? error.message : 'Unknown error occurred',
        },
      };
      res.write(`data: ${JSON.stringify(errorEvent)}\n\n`);
      res.end();
    }
  }
}
