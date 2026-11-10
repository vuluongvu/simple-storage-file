import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @ApiPropertyOptional({ example: 'user@example.com', description: 'Email address (optional)' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty({ example: '123456', description: 'Password reset token or OTP code' })
  @IsString()
  @IsNotEmpty({ message: 'Reset token is required' })
  token: string;

  @ApiProperty({ example: 'NewPassword123!', minLength: 6, description: 'New password' })
  @IsString()
  @IsNotEmpty({ message: 'New password is required' })
  @MinLength(6, { message: 'Password must be at least 6 characters long' })
  @MaxLength(100, { message: 'Password cannot exceed 100 characters' })
  newPassword: string;

  @ApiPropertyOptional({ example: 'NewPassword123!', description: 'Confirm new password' })
  @IsOptional()
  @IsString()
  confirmPassword?: string;
}
