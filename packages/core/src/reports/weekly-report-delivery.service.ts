import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { MailClient } from "../mail/mail.client";
import { WeeklyReportService } from "./weekly-report.service";
import { renderWeeklyReportEmailHtml, weeklyReportEmailSubject } from "./weekly-report-email";

/** Sends the push (email) side of the weekly report — the pull side is ReportsController/WeeklyReportService. */
@Injectable()
export class WeeklyReportDeliveryService {
  private readonly logger = new Logger(WeeklyReportDeliveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly weeklyReportService: WeeklyReportService,
    private readonly mail: MailClient,
  ) {}

  /** No-op when the workspace hasn't opted in — callers (the cron job) don't need to check first. */
  async sendIfEnabled(workspaceId: string): Promise<void> {
    const config = await this.prisma.reportDeliveryConfig.findUnique({ where: { workspaceId } });
    if (!config?.enabled) return;

    const report = await this.weeklyReportService.build(workspaceId);
    const html = renderWeeklyReportEmailHtml(report);

    await this.mail.send({ to: config.email, subject: weeklyReportEmailSubject(report), html });

    await this.prisma.reportDeliveryConfig.update({
      where: { workspaceId },
      data: { lastSentAt: new Date() },
    });
    this.logger.log(`Sent weekly report to ${config.email} for workspace ${workspaceId}`);
  }
}
