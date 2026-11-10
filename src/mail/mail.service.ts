import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private readonly mailFrom: string;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST');
    const port = this.configService.get<number>('SMTP_PORT', 587);
    const user = this.configService.get<string>('SMTP_USER');
    const pass =
      this.configService.get<string>('SMTP_PASSWORD') ||
      this.configService.get<string>('SMTP_PASS');
    const secure = this.configService.get<boolean>('SMTP_SECURE', false);

    this.mailFrom =
      this.configService.get<string>('MAIL_FROM') ||
      '"Simple Storage" <no-reply@simplestorage.local>';

    if (host && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(port),
        secure: Boolean(secure),
        auth: { user, pass },
      });
      this.logger.log(`SMTP Mail transport initialized for host: ${host}`);
    } else {
      this.logger.log('SMTP configuration not provided. MailService running in mock/console mode.');
    }
  }

  async sendMail(options: { to: string; subject: string; text: string; html: string }): Promise<boolean> {
    if (this.transporter) {
      try {
        await this.transporter.sendMail({
          from: this.mailFrom,
          to: options.to,
          subject: options.subject,
          text: options.text,
          html: options.html,
        });
        this.logger.log(`Email successfully sent to ${options.to} [Subject: ${options.subject}]`);
        return true;
      } catch (error) {
        this.logger.error(`Failed to send email to ${options.to}: ${(error as Error).message}`, (error as Error).stack);
      }
    }

    // Console fallback (for local development, CI/CD, and testing)
    this.logger.log(
      `\n==================== [SIMULATED EMAIL] ====================\n` +
        `To: ${options.to}\n` +
        `From: ${this.mailFrom}\n` +
        `Subject: ${options.subject}\n` +
        `Content:\n${options.text}\n` +
        `===========================================================`,
    );
    return true;
  }

  async sendVerificationEmail(to: string, code: string): Promise<boolean> {
    const subject = 'Xác thực tài khoản của bạn - Simple Storage';
    const text = `Xin chào,\n\nMã xác thực tài khoản Simple Storage của bạn là: ${code}\n\nMã xác thực này có hiệu lực trong vòng 24 giờ. Vui lòng không chia sẻ mã này cho bất kỳ ai.\n\nTrân trọng,\nĐội ngũ Simple Storage`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background-color: #ffffff;">
        <h2 style="color: #1e293b; text-align: center;">Xác thực tài khoản Simple Storage</h2>
        <p style="color: #475569; font-size: 15px;">Xin chào,</p>
        <p style="color: #475569; font-size: 15px;">Cảm ơn bạn đã đăng ký tài khoản tại <strong>Simple Storage</strong>. Để kích hoạt tài khoản và bắt đầu sử dụng, vui lòng nhập mã xác thực bên dưới:</p>
        <div style="text-align: center; margin: 30px 0;">
          <span style="display: inline-block; padding: 14px 32px; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #2563eb; background-color: #eff6ff; border: 2px dashed #93c5fd; border-radius: 8px;">
            ${code}
          </span>
        </div>
        <p style="color: #64748b; font-size: 13px; text-align: center;">Mã xác thực có hiệu lực trong vòng <strong>24 giờ</strong>. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="color: #94a3b8; font-size: 12px; text-align: center;">Simple Storage API &copy; ${new Date().getFullYear()}</p>
      </div>
    `;

    return this.sendMail({ to, subject, text, html });
  }

  async sendPreRegistrationOtp(to: string, code: string): Promise<boolean> {
    const subject = 'Mã xác thực đăng ký tài khoản - Simple Storage';
    const text = `Xin chào,\n\nMã OTP xác thực email trước khi đăng ký tài khoản của bạn là: ${code}\n\nMã này có hiệu lực trong vòng 15 phút.\n\nTrân trọng,\nSimple Storage`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background-color: #ffffff;">
        <h2 style="color: #1e293b; text-align: center;">Xác thực Email đăng ký</h2>
        <p style="color: #475569; font-size: 15px;">Xin chào,</p>
        <p style="color: #475569; font-size: 15px;">Bạn đang thực hiện xác thực địa chỉ email để đăng ký tài khoản mới trên hệ thống <strong>Simple Storage</strong>. Mã OTP của bạn là:</p>
        <div style="text-align: center; margin: 30px 0;">
          <span style="display: inline-block; padding: 14px 32px; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #059669; background-color: #ecfdf5; border: 2px dashed #6ee7b7; border-radius: 8px;">
            ${code}
          </span>
        </div>
        <p style="color: #64748b; font-size: 13px; text-align: center;">Mã xác thực có hiệu lực trong vòng <strong>15 phút</strong>. Vui lòng nhập mã này vào form đăng ký để hoàn tất xác thực tài khoản.</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="color: #94a3b8; font-size: 12px; text-align: center;">Simple Storage API &copy; ${new Date().getFullYear()}</p>
      </div>
    `;

    return this.sendMail({ to, subject, text, html });
  }

  async sendPasswordResetEmail(to: string, token: string): Promise<boolean> {
    const subject = 'Yêu cầu đặt lại mật khẩu - Simple Storage';
    const text = `Xin chào,\n\nBạn hoặc ai đó đã yêu cầu đặt lại mật khẩu cho tài khoản Simple Storage của bạn.\n\nMã xác nhận đặt lại mật khẩu của bạn là: ${token}\n\nMã này có hiệu lực trong 15 phút. Nếu bạn không gửi yêu cầu này, vui lòng bỏ qua email và mật khẩu của bạn sẽ không thay đổi.\n\nTrân trọng,\nSimple Storage`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background-color: #ffffff;">
        <h2 style="color: #dc2626; text-align: center;">Yêu cầu đặt lại mật khẩu</h2>
        <p style="color: #475569; font-size: 15px;">Xin chào,</p>
        <p style="color: #475569; font-size: 15px;">Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản liên kết với địa chỉ email này. Sử dụng mã sau để đặt lại mật khẩu:</p>
        <div style="text-align: center; margin: 30px 0;">
          <span style="display: inline-block; padding: 14px 32px; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #dc2626; background-color: #fef2f2; border: 2px dashed #fca5a5; border-radius: 8px;">
            ${token}
          </span>
        </div>
        <p style="color: #64748b; font-size: 13px; text-align: center;">Mã đặt lại mật khẩu có hiệu lực trong <strong>15 phút</strong>. Nếu bạn không gửi yêu cầu này, tài khoản của bạn vẫn an toàn và không có hành động nào khác cần thực hiện.</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
        <p style="color: #94a3b8; font-size: 12px; text-align: center;">Simple Storage API &copy; ${new Date().getFullYear()}</p>
      </div>
    `;

    return this.sendMail({ to, subject, text, html });
  }
}
