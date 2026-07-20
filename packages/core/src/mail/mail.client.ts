import { Injectable, Logger } from "@nestjs/common";
import { Resend } from "resend";

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
}

/** Thin wrapper around Resend. Callers own their own templates/copy — this just sends. */
@Injectable()
export class MailClient {
  private readonly logger = new Logger(MailClient.name);
  private readonly resend: Resend | null;
  private readonly from = process.env.EMAIL_FROM ?? "onboarding@resend.dev";

  constructor() {
    const apiKey = process.env.RESEND_API_KEY;
    this.resend = apiKey ? new Resend(apiKey) : null;
  }

  async send(opts: SendEmailOptions): Promise<void> {
    if (!this.resend) {
      this.logger.warn(`RESEND_API_KEY not set — logging instead of sending. To: ${opts.to} | Subject: ${opts.subject}\n${opts.html}`);
      return;
    }

    const { error } = await this.resend.emails.send({
      from: this.from,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
    });

    if (error) {
      this.logger.error(`Failed to send email to ${opts.to}: ${error.message}`);
      throw new Error(`Failed to send email: ${error.message}`);
    }
  }
}
