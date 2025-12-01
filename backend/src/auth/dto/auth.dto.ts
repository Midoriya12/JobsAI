export class SignupDto {
    email: string;
    password: string;
    name?: string;
}

export class LoginDto {
    email: string;
    password: string;
}

export class VerifyEmailDto {
    token: string;
}

export class ForgotPasswordDto {
    email: string;
}

export class ResetPasswordDto {
    token: string;
    newPassword: string;
}

export class ResendVerificationDto {
    email: string;
}
