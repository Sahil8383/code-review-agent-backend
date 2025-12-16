import { Controller, Post, Body } from '@nestjs/common';
import { ReviewService } from './review.service';
import { CreateReviewDto } from './review.dto';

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
}
