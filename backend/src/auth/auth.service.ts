import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { LoginDto, SignupDto } from './dto/auth.dto';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

@Injectable()
export class AuthService {
    constructor(
        private prisma: PrismaService,
        private jwtService: JwtService,
        private emailService: EmailService,
    ) { }

    async signup(dto: SignupDto) {
        const hashedPassword = await bcrypt.hash(dto.password, 10);

        // Generate email verification token
        const verificationToken = crypto.randomBytes(32).toString('hex');
        const verificationExpiry = new Date();
        verificationExpiry.setHours(verificationExpiry.getHours() + 24); // 24 hour expiry

        const user = await this.prisma.user.create({
            data: {
                email: dto.email,
                password: hashedPassword,
                name: dto.name,
                emailVerificationToken: verificationToken,
                emailVerificationTokenExpiry: verificationExpiry,
            },
        });

        // Send verification email
        try {
            await this.emailService.sendVerificationEmail(
                user.email,
                user.name || 'there',
                verificationToken,
            );
        } catch (error) {
            console.error('Failed to send verification email:', error);
            // Don't fail signup if email fails
        }

        return this.signToken(user.id, user.email);
    }

    async login(dto: LoginDto) {
        const user = await this.prisma.user.findUnique({
            where: { email: dto.email },
        });

        if (!user) throw new UnauthorizedException('Credentials incorrect');

        const pwMatches = await bcrypt.compare(dto.password, user.password);
        if (!pwMatches) throw new UnauthorizedException('Credentials incorrect');

        return this.signToken(user.id, user.email);
    }

    async signToken(userId: string, email: string): Promise<{ access_token: string }> {
        const payload = {
            sub: userId,
            email,
        };
        const token = await this.jwtService.signAsync(payload, {
            expiresIn: '1d',
            secret: process.env.JWT_SECRET || 'super-secret-key',
        });

        return {
            access_token: token,
        };
    }

    async verifyEmail(token: string) {
        const user = await this.prisma.user.findFirst({
            where: {
                emailVerificationToken: token,
                emailVerificationTokenExpiry: {
                    gte: new Date(),
                },
            },
        });

        if (!user) {
            throw new BadRequestException('Invalid or expired verification token');
        }

        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                emailVerified: true,
                emailVerificationToken: null,
                emailVerificationTokenExpiry: null,
            },
        });

        // Send welcome email
        try {
            await this.emailService.sendWelcomeEmail(user.email, user.name || 'there');
        } catch (error) {
            console.error('Failed to send welcome email:', error);
        }

        return { message: 'Email verified successfully' };
    }

    async resendVerificationEmail(email: string) {
        const user = await this.prisma.user.findUnique({
            where: { email },
        });

        if (!user) {
            throw new BadRequestException('User not found');
        }

        if (user.emailVerified) {
            throw new BadRequestException('Email already verified');
        }

        // Generate new verification token
        const verificationToken = crypto.randomBytes(32).toString('hex');
        const verificationExpiry = new Date();
        verificationExpiry.setHours(verificationExpiry.getHours() + 24);

        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                emailVerificationToken: verificationToken,
                emailVerificationTokenExpiry: verificationExpiry,
            },
        });

        // Send verification email
        await this.emailService.sendVerificationEmail(
            user.email,
            user.name || 'there',
            verificationToken,
        );

        return { message: 'Verification email sent' };
    }

    async forgotPassword(email: string) {
        const user = await this.prisma.user.findUnique({
            where: { email },
        });

        if (!user) {
            // Don't reveal if user exists for security
            return { message: 'If the email exists, a password reset link has been sent' };
        }

        // Generate password reset token
        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetExpiry = new Date();
        resetExpiry.setHours(resetExpiry.getHours() + 1); // 1 hour expiry

        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                passwordResetToken: resetToken,
                passwordResetTokenExpiry: resetExpiry,
            },
        });

        // Send password reset email
        try {
            await this.emailService.sendPasswordResetEmail(
                user.email,
                user.name || 'there',
                resetToken,
            );
        } catch (error) {
            console.error('Failed to send password reset email:', error);
        }

        return { message: 'If the email exists, a password reset link has been sent' };
    }

    async resetPassword(token: string, newPassword: string) {
        const user = await this.prisma.user.findFirst({
            where: {
                passwordResetToken: token,
                passwordResetTokenExpiry: {
                    gte: new Date(),
                },
            },
        });

        if (!user) {
            throw new BadRequestException('Invalid or expired reset token');
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);

        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                password: hashedPassword,
                passwordResetToken: null,
                passwordResetTokenExpiry: null,
            },
        });

        return { message: 'Password reset successfully' };
    }
}
