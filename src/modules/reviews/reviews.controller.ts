import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { ResponseMessage } from '../../common/decorators/response-message.decorator.js';
import { type AuthenticatedUser } from '../../common/interfaces/jwt-payload.interface.js';
import { CreateReviewDto } from './dto/create-review.dto.js';
import { ReviewsService } from './reviews.service.js';

@ApiTags('Reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get('products/:productId/reviews')
  @ResponseMessage('Product reviews retrieved successfully')
  @ApiOperation({ summary: 'List reviews and rating summary for a product' })
  findByProduct(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.reviewsService.findByProduct(productId);
  }

  @Post('products/:productId/reviews')
  @ApiBearerAuth('access-token')
  @ResponseMessage('Review saved successfully')
  @ApiOperation({ summary: 'Create or update a review for a product' })
  upsertReview(
    @CurrentUser('id') userId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.upsertReview(userId, productId, dto);
  }

  @Delete('reviews/:id')
  @ApiBearerAuth('access-token')
  @ResponseMessage('Review deleted successfully')
  @ApiOperation({ summary: 'Delete a review (owner or ADMIN)' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.reviewsService.removeReview(id, user.id, user.role);
  }
}
