import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface Email {
  to: { email: string; name?: string };
  subject: string;
  html: string;
  text: string;
}

/**
 * Where email goes. Render's free plan blocks SMTP, so the HTTP APIs of Brevo
 * and Resend come first. Without any of them, emails are only logged.
 */
export type MailProvider = 'brevo' | 'resend' | 'smtp' | 'log' | 'memory';

const PROVIDER_LABELS: Record<MailProvider, string> = {
  brevo: 'Brevo',
  resend: 'Resend',
  smtp: 'SMTP',
  log: 'none (emails are only written to the server log)',
  memory: 'memory (tests)',
};

const TIMEOUT_MS = 15_000;

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  readonly provider: MailProvider;
  /** Emails kept by the `memory` provider, for tests. */
  readonly sent: Email[] = [];
  private smtp?: Promise<{ sendMail: (message: object) => Promise<unknown> }>;

  constructor(private readonly config: ConfigService) {
    const chosen = config.get<string>('MAIL_PROVIDER');
    this.provider =
      chosen && chosen in PROVIDER_LABELS
        ? (chosen as MailProvider)
        : config.get('BREVO_API_KEY')
          ? 'brevo'
          : config.get('RESEND_API_KEY')
            ? 'resend'
            : config.get('SMTP_HOST')
              ? 'smtp'
              : 'log';
  }

  get providerLabel() {
    return PROVIDER_LABELS[this.provider];
  }

  /** Whether emails actually leave the server. */
  get enabled() {
    return this.provider !== 'log';
  }

  /** The web app, for links in emails. */
  get appUrl(): string {
    const configured =
      this.config.get<string>('FRONTEND_URL') ??
      this.config.get<string>('CORS_ORIGIN')?.split(',')[0] ??
      'http://localhost:3001';
    return configured.trim().replace(/\/+$/, '');
  }

  private get from() {
    const from = this.config.get<string>('MAIL_FROM', 'PMK <no-reply@pmk.dev>');
    const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
    return match
      ? { name: match[1]!.replace(/^"|"$/g, ''), email: match[2]! }
      : { name: 'PMK', email: from.trim() };
  }

  /** True when the provider accepted the email. Never throws: a failed email must not undo the work that caused it. */
  async send(email: Email): Promise<boolean> {
    try {
      switch (this.provider) {
        case 'memory':
          this.sent.push(email);
          return true;
        case 'log':
          this.logger.warn(
            `Email isn't set up, so this wasn't sent: “${email.subject}” to ${email.to.email}`,
          );
          // Passwords are in some emails: only show them outside production
          if (this.config.get('NODE_ENV') !== 'production') {
            this.logger.log(email.text);
          }
          return false;
        case 'brevo':
          await this.post(
            'https://api.brevo.com/v3/smtp/email',
            { 'api-key': this.config.getOrThrow<string>('BREVO_API_KEY') },
            {
              sender: this.from,
              to: [email.to],
              subject: email.subject,
              htmlContent: email.html,
              textContent: email.text,
            },
          );
          return true;
        case 'resend': {
          const { name, email: address } = this.from;
          await this.post(
            'https://api.resend.com/emails',
            {
              Authorization: `Bearer ${this.config.getOrThrow<string>('RESEND_API_KEY')}`,
            },
            {
              from: `${name} <${address}>`,
              to: [email.to.email],
              subject: email.subject,
              html: email.html,
              text: email.text,
            },
          );
          return true;
        }
        case 'smtp': {
          const { name, email: address } = this.from;
          await (
            await this.smtpTransport()
          ).sendMail({
            from: { name, address },
            to: email.to.name
              ? { name: email.to.name, address: email.to.email }
              : email.to.email,
            subject: email.subject,
            html: email.html,
            text: email.text,
          });
          return true;
        }
      }
    } catch (error) {
      this.logger.error(
        `Couldn't send “${email.subject}” to ${email.to.email} with ${this.providerLabel}: ${(error as Error).message}`,
      );
      return false;
    }
  }

  private async post(
    url: string,
    headers: Record<string, string>,
    body: object,
  ) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
    }
  }

  private smtpTransport() {
    this.smtp ??= import('nodemailer').then(({ default: nodemailer }) => {
      const port = Number(this.config.get('SMTP_PORT', 587));
      const user = this.config.get<string>('SMTP_USER');
      return nodemailer.createTransport({
        host: this.config.getOrThrow<string>('SMTP_HOST'),
        port,
        secure: this.config.get('SMTP_SECURE', String(port === 465)) === 'true',
        auth: user
          ? { user, pass: this.config.get<string>('SMTP_PASS', '') }
          : undefined,
        connectionTimeout: TIMEOUT_MS,
        greetingTimeout: TIMEOUT_MS,
        socketTimeout: TIMEOUT_MS,
      });
    });
    return this.smtp;
  }
}
