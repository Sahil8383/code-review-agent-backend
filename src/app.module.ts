import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GithubService } from './github/github.service';
import { CodeReviewAgent } from './agent/code-review.agent';
import { ReviewController } from './review/review.controller';
import { ReviewService } from './review/review.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
  ],
  controllers: [ReviewController],
  providers: [GithubService, CodeReviewAgent, ReviewService],
})
export class AppModule {}
