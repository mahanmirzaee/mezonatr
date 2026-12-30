import { IsInt, IsString, Length, Max, Min } from 'class-validator';

export class CreateReviewDto {
  @IsInt()
  @Min(1, { message: 'امتیاز باید بین ۱ تا ۵ باشد' })
  @Max(5, { message: 'امتیاز باید بین ۱ تا ۵ باشد' })
  rating!: number;

  @IsString()
  @Length(3, 1000, { message: 'متن نظر باید بین ۳ تا ۱۰۰۰ نویسه باشد' })
  body!: string;
}
