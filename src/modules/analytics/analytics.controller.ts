import { Controller, Get, ParseIntPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ResponseMessage } from '../../common/decorators/response-message.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { AnalyticsService } from './analytics.service.js';

@ApiTags('Admin Analytics')
@ApiBearerAuth('access-token')
@Controller('admin/analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get()
  @Roles(Role.ADMIN)
  @ResponseMessage('Analytics retrieved successfully')
  @ApiOperation({
    summary: '[ADMIN] Business KPIs, revenue trend, order statuses & low-stock alerts',
  })
  @ApiQuery({ name: 'days', required: false, example: 30 })
  getDashboardStats(@Query('days', new ParseIntPipe({ optional: true })) days?: number) {
    return this.analyticsService.getDashboardStats(days ?? 30);
  }
}
