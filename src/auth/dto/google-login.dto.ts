import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GoogleLoginDto {
  @ApiPropertyOptional({ example: '109283091823901823', description: 'Google User ID' })
  @IsOptional()
  @IsString()
  googleId?: string;

  @ApiProperty({ example: 'user@gmail.com', description: 'Google Email address' })
  @IsEmail({}, { message: 'Invalid email address' })
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @ApiPropertyOptional({ example: 'John Doe', description: 'Full name from Google profile' })
  @IsOptional()
  @IsString()
  fullName?: string;

  @ApiPropertyOptional({ example: 'https://lh3.googleusercontent.com/...', description: 'Google avatar URL' })
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @ApiPropertyOptional({ description: 'Google ID token or credential JWT' })
  @IsOptional()
  @IsString()
  credential?: string;
}
