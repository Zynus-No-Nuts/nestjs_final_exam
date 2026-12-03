import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateUserStatusDto {
  @ApiProperty({ example: false, description: 'Set false to deactivate user and revoke sessions' })
  @IsBoolean()
  isActive: boolean;
}
