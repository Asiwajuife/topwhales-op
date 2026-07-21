import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

const OPPORTUNITY_WEBHOOK_INCLUDE = {
  score: true,
  servicePackage: true,
  signal: true,
  company: true,
} satisfies Prisma.OpportunityInclude;

export type OpportunityWebhookOpportunity = Prisma.OpportunityGetPayload<{ include: typeof OPPORTUNITY_WEBHOOK_INCLUDE }>;

export interface OpportunityWebhookPayload {
  event: "opportunity.interested";
  timestamp: string;
  opportunity: OpportunityWebhookOpportunity;
}

/**
 * Fires an outgoing webhook when an opportunity is marked Interested, so users can wire
 * Zapier/Make/Notion/Airtable/HubSpot etc. off a single generic hook instead of a bespoke
 * integration per tool. Never throws — a broken or unreachable webhook must never block the
 * status update that triggers it.
 */
@Injectable()
export class OpportunityWebhookService {
  private readonly logger = new Logger(OpportunityWebhookService.name);

  constructor(private readonly prisma: PrismaService) {}

  static readonly include = OPPORTUNITY_WEBHOOK_INCLUDE;

  async notifyInterested(workspaceId: string, opportunity: OpportunityWebhookOpportunity): Promise<void> {
    try {
      const workspace = await this.prisma.workspace.findUnique({ where: { id: workspaceId } });
      if (!workspace?.opportunityWebhookUrl) return;

      const payload: OpportunityWebhookPayload = {
        event: "opportunity.interested",
        timestamp: new Date().toISOString(),
        opportunity,
      };

      const res = await fetch(workspace.opportunityWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        this.logger.warn(`Opportunity webhook returned HTTP ${res.status} for workspace ${workspaceId}`);
      }
    } catch (err) {
      this.logger.warn(`Opportunity webhook failed for workspace ${workspaceId}: ${(err as Error).message}`);
    }
  }
}
