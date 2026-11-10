import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class VerifyAccountDto {
  @ApiPropertyOptional({ example: 'user@example.com', description: 'User email address' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty({ example: '123456', description: '6-digit OTP verification code or token' })
  @IsString()
  @IsNotEmpty({ message: 'Verification code or token is required' })
  code: string;
}
