import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../../common/decorators/response-message.decorator.js';
import { WishlistService } from './wishlist.service.js';

@ApiTags('Wishlist')
@ApiBearerAuth('access-token')
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get()
  @ResponseMessage('Wishlist retrieved successfully')
  @ApiOperation({ summary: 'List wishlisted products of current user' })
  list(@CurrentUser('id') userId: string) {
    return this.wishlistService.list(userId);
  }

  @Post(':productId/toggle')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Wishlist updated successfully')
  @ApiOperation({ summary: 'Add or remove a product from wishlist' })
  toggle(@CurrentUser('id') userId: string, @Param('productId', ParseUUIDPipe) productId: string) {
    return this.wishlistService.toggle(userId, productId);
  }
}
