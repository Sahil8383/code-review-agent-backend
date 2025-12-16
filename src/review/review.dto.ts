import { IsString, IsInt, type ValidationOptions } from 'class-validator';

const IsStringDecorator = IsString as (
  validationOptions?: ValidationOptions,
) => PropertyDecorator;
const IsIntDecorator = IsInt as (
  validationOptions?: ValidationOptions,
) => PropertyDecorator;

export class CreateReviewDto {
  @IsStringDecorator()
  owner!: string;

  @IsStringDecorator()
  repo!: string;

  @IsIntDecorator()
  prNumber!: number;
}

export class ReviewResponseDto {
  success: boolean;
  review?: any;
  error?: string;
}
