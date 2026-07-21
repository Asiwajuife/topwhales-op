import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { MailClient } from "../mail/mail.client";
import { OpportunityScoreResult } from "../agents/scoring.agent";

export interface ScoreAlertOpportunity {
  id: string;
  problemSummary: string;
}

function escapeHtml(input: string): string {
  const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return input.replace(/[&<>"']/g, (c) => map[c]);
}

/** Fires webhook/email alerts when an opportunity's score crosses the workspace's configured threshold. Never throws — a failed alert must never interrupt the research pipeline that triggers it. */
@Injectable()
export class ScoreAlertService {
  private readonly logger = new Logger(ScoreAlertService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailClient,
  ) {}

  async notifyIfThresholdCrossed(
    workspaceId: string,
    opportunity: ScoreAlertOpportunity,
    score: OpportunityScoreResult,
  ): Promise<void> {
    try {
      const config = await this.prisma.scoreAlertConfig.findUnique({ where: { workspaceId } });
      if (!config || score.totalScore < config.scoreThreshold) return;

      const tasks: Promise<void>[] = [];
      if (config.webhookEnabled && config.webhookUrl) {
        tasks.push(
          this.sendWebhook(config.webhookUrl, opportunity, score).catch((err) =>
            this.logger.warn(`Score alert webhook failed for workspace ${workspaceId}: ${(err as Error).message}`),
          ),
        );
      }
      if (config.emailEnabled && config.email) {
        tasks.push(
          this.sendEmail(config.email, opportunity, score).catch((err) =>
            this.logger.warn(`Score alert email failed for workspace ${workspaceId}: ${(err as Error).message}`),
          ),
        );
      }
      await Promise.all(tasks);
    } catch (err) {
      this.logger.warn(`Score alert dispatch failed for workspace ${workspaceId}: ${(err as Error).message}`);
    }
  }

  private async sendWebhook(url: string, opportunity: ScoreAlertOpportunity, score: OpportunityScoreResult): Promise<void> {
    const message = `New opportunity scored ${score.totalScore}/100 (threshold crossed): ${opportunity.problemSummary}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Slack incoming webhooks read "text"; Discord incoming webhooks read "content".
      // Sending both lets one pasted-in webhook URL work for either without asking
      // the user which service it points to.
      body: JSON.stringify({ text: message, content: message }),
    });
    if (!res.ok) {
      throw new Error(`Webhook returned HTTP ${res.status}`);
    }
  }

  private async sendEmail(to: string, opportunity: ScoreAlertOpportunity, score: OpportunityScoreResult): Promise<void> {
    const subject = `Opportunity scored ${score.totalScore}/100: ${opportunity.problemSummary}`;
    const html = `
      <h1>New high-scoring opportunity</h1>
      <p><strong>${escapeHtml(opportunity.problemSummary)}</strong></p>
      <p>Score: ${score.totalScore}/100</p>
    `.trim();
    await this.mail.send({ to, subject, html });
  }
}
