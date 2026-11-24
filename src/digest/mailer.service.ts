import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';
import type { Email } from './digest.logic.js';

/**
 * Outgoing email over SMTP_URL (any provider). Without it `enabled` is false
 * and nothing is sent. The SMTP host is our own configured provider, not a
 * URL from a feed, so this does not go through egress.ts.
 */
@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  private readonly transport: Transporter | null;
  private readonly from: string;

  constructor(config: ConfigService) {
    const url = config.get<string>('SMTP_URL');
    this.from = config.getOrThrow<string>('MAIL_FROM');
    this.transport = url ? nodemailer.createTransport(url, { from: this.from }) : null;
    if (!url) this.logger.warn('SMTP_URL is not set: no email will be sent');
  }

  get enabled(): boolean {
    return this.transport !== null;
  }

  /** Throws on a refused send, so the caller can decide what that means. */
  async send(to: string, email: Email, headers: Record<string, string> = {}): Promise<void> {
    if (!this.transport) throw new Error('Email is not configured (SMTP_URL)');
    await this.transport.sendMail({ from: this.from, to, subject: email.subject, html: email.html, text: email.text, headers });
  }
}
