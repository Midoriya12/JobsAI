import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private resend: Resend;
  private fromEmail: string;

  constructor() {
    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey) {
      this.logger.warn(
        'RESEND_API_KEY not found. Email functionality will be disabled.',
      );
      return;
    }

    this.resend = new Resend(apiKey);
    this.fromEmail = process.env.FROM_EMAIL || 'noreply@jobsai.com';
    this.logger.log('Email service initialized with Resend');
  }

  async sendVerificationEmail(
    to: string,
    name: string,
    verificationToken: string,
  ): Promise<void> {
    if (!this.resend) {
      this.logger.warn('Email service not configured. Skipping email send.');
      return;
    }

    const verificationUrl = `${process.env.FRONTEND_URL}/auth/verify-email?token=${verificationToken}`;

    try {
      await this.resend.emails.send({
        from: this.fromEmail,
        to,
        subject: 'Verify your JobsAI account',
        html: `
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
                .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
                .button { display: inline-block; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 15px 30px; text-decoration: none; border-radius: 8px; margin: 20px 0; }
                .footer { text-align: center; margin-top: 30px; color: #999; font-size: 14px; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>Welcome to JobsAI! 🚀</h1>
                </div>
                <div class="content">
                  <p>Hi ${name},</p>
                  <p>Thanks for signing up! We're excited to help you land your dream job with AI-powered auto-apply.</p>
                  <p>Please verify your email address to get started:</p>
                  <div style="text-align: center;">
                    <a href="${verificationUrl}" class="button">Verify Email</a>
                  </div>
                  <p>Or copy and paste this link into your browser:</p>
                  <p style="background: #fff; padding: 10px; border-radius: 5px; word-break: break-all;">${verificationUrl}</p>
                  <p><strong>This link expires in 24 hours.</strong></p>
                  <p>If you didn't create an account, you can safely ignore this email.</p>
                </div>
                <div class="footer">
                  <p>JobsAI - Swipe. Submit. Celebrate.</p>
                </div>
              </div>
            </body>
          </html>
        `,
      });

      this.logger.log(`Verification email sent to ${to}`);
    } catch (error) {
      this.logger.error(`Failed to send verification email to ${to}:`, error);
      throw error;
    }
  }

  async sendPasswordResetEmail(
    to: string,
    name: string,
    resetToken: string,
  ): Promise<void> {
    if (!this.resend) {
      this.logger.warn('Email service not configured. Skipping email send.');
      return;
    }

    const resetUrl = `${process.env.FRONTEND_URL}/auth/reset-password?token=${resetToken}`;

    try {
      await this.resend.emails.send({
        from: this.fromEmail,
        to,
        subject: 'Reset your JobsAI password',
        html: `
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
                .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
                .button { display: inline-block; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 15px 30px; text-decoration: none; border-radius: 8px; margin: 20px 0; }
                .warning { background: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0; border-radius: 5px; }
                .footer { text-align: center; margin-top: 30px; color: #999; font-size: 14px; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>Reset Your Password</h1>
                </div>
                <div class="content">
                  <p>Hi ${name},</p>
                  <p>We received a request to reset your password for your JobsAI account.</p>
                  <p>Click the button below to reset your password:</p>
                  <div style="text-align: center;">
                    <a href="${resetUrl}" class="button">Reset Password</a>
                  </div>
                  <p>Or copy and paste this link into your browser:</p>
                  <p style="background: #fff; padding: 10px; border-radius: 5px; word-break: break-all;">${resetUrl}</p>
                  <p><strong>This link expires in 1 hour.</strong></p>
                  <div class="warning">
                    <strong>⚠️ Security Note:</strong> If you didn't request a password reset, please ignore this email. Your password will remain unchanged.
                  </div>
                </div>
                <div class="footer">
                  <p>JobsAI - Swipe. Submit. Celebrate.</p>
                </div>
              </div>
            </body>
          </html>
        `,
      });

      this.logger.log(`Password reset email sent to ${to}`);
    } catch (error) {
      this.logger.error(`Failed to send password reset email to ${to}:`, error);
      throw error;
    }
  }

  async sendWelcomeEmail(to: string, name: string): Promise<void> {
    if (!this.resend) {
      this.logger.warn('Email service not configured. Skipping email send.');
      return;
    }

    try {
      await this.resend.emails.send({
        from: this.fromEmail,
        to,
        subject: 'Welcome to JobsAI!',
        html: `
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
                .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
                .feature { background: white; padding: 15px; margin: 10px 0; border-radius: 8px; border-left: 4px solid #667eea; }
                .footer { text-align: center; margin-top: 30px; color: #999; font-size: 14px; }
              </style>
            </head>
            <body>
              <div class="container">
                <div class="header">
                  <h1>🎉 Welcome to JobsAI!</h1>
                </div>
                <div class="content">
                  <p>Hi ${name},</p>
                  <p>Your email is verified! You're all set to start applying to jobs with AI automation.</p>
                  <h2>What's next?</h2>
                  <div class="feature">
                    <strong>1. Complete your profile</strong><br>
                    Add your resume, skills, and preferences so our AI can tailor applications for you.
                  </div>
                  <div class="feature">
                    <strong>2. Start swiping</strong><br>
                    Browse curated tech jobs and swipe right to apply instantly.
                  </div>
                  <div class="feature">
                    <strong>3. Track applications</strong><br>
                    Monitor your progress with real-time status updates and AI-generated cover letters.
                  </div>
                  <p>Let's land you that dream job! 🚀</p>
                </div>
                <div class="footer">
                  <p>JobsAI - Swipe. Submit. Celebrate.</p>
                </div>
              </div>
            </body>
          </html>
        `,
      });

      this.logger.log(`Welcome email sent to ${to}`);
    } catch (error) {
      this.logger.error(`Failed to send welcome email to ${to}:`, error);
      // Don't throw - welcome email is not critical
    }
  }
}
