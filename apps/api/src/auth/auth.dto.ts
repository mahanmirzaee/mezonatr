import { IsBoolean, IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  /** «مرا به خاطر بسپار»: a 30-day session instead of a short one. */
  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  /** «مرا به خاطر بسپار»: a 30-day session instead of a short one. */
  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}

export class RequestOtpDto {
  // Iranian mobile, e.g. 09123456789
  @Matches(/^09\d{9}$/, { message: 'شماره موبایل معتبر نیست' })
  phone!: string;
}

export class VerifyOtpDto {
  @Matches(/^09\d{9}$/, { message: 'شماره موبایل معتبر نیست' })
  phone!: string;

  @Matches(/^\d{4,6}$/, { message: 'کد تأیید معتبر نیست' })
  code!: string;
}

export class ForgotPasswordDto {
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @IsEmail()
  email!: string;

  @Matches(/^\d{6}$/, { message: 'کد بازیابی معتبر نیست' })
  code!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword!: string;
}
