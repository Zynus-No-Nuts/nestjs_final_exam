import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma, Role } from '@prisma/client';
import { ResponseMessage } from '../../common/decorators/response-message.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CouponsService } from './coupons.service.js';
import { CreateCouponDto } from './dto/create-coupon.dto.js';
import { UpdateCouponDto } from './dto/update-coupon.dto.js';
import { ValidateCouponDto } from './dto/validate-coupon.dto.js';

@ApiTags('Coupons')
@ApiBearerAuth('access-token')
@Controller('coupons')
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Coupon is valid')
  @ApiOperation({ summary: 'Validate a coupon code and preview discount amount' })
  async validate(@Body() dto: ValidateCouponDto) {
    const result = await this.couponsService.validateAndCompute(
      dto.code,
      new Prisma.Decimal(dto.subtotal ?? 0),
    );
    return {
      code: result.code,
      discountType: result.discountType,
      discountValue: result.discountValue.toFixed(2),
      discountAmount: result.discountAmount.toFixed(2),
      finalTotal: result.finalTotal.toFixed(2),
    };
  }

  @Get()
  @Roles(Role.ADMIN)
  @ResponseMessage('Coupons retrieved successfully')
  @ApiOperation({ summary: '[ADMIN] List all coupons' })
  findAll() {
    return this.couponsService.findAll();
  }

  @Post()
  @Roles(Role.ADMIN)
  @ResponseMessage('Coupon created successfully')
  @ApiOperation({ summary: '[ADMIN] Create a new coupon' })
  create(@Body() dto: CreateCouponDto) {
    return this.couponsService.create(dto);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  @ResponseMessage('Coupon updated successfully')
  @ApiOperation({ summary: '[ADMIN] Update an existing coupon' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCouponDto) {
    return this.couponsService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @ResponseMessage('Coupon deleted successfully')
  @ApiOperation({ summary: '[ADMIN] Delete a coupon' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.couponsService.remove(id);
  }
}
