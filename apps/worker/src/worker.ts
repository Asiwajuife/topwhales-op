import * as path from "path";
import * as dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { CoreModule, PrismaService, ResearchOrchestratorService, WeeklyReportDeliveryService } from "@topwhales-op/core";
import { RunTrigger, ScheduleCadence } from "@prisma/client";

const CRON_BY_CADENCE: Record<ScheduleCadence, string> = {
  DAILY: "0 6 * * *",
  WEEKLY: "0 6 * * 1",
  MONTHLY: "0 6 1 * *",
};

// Report delivery is always weekly (matching the report content itself, which covers the last 7
// days), independent of a workspace's own research cadence — Monday, an hour after the latest
// possible research cron, so that week's runs have had a chance to land first.
const WEEKLY_REPORT_CRON = "0 7 * * 1";

interface ResearchJobData {
  workspaceId: string;
  trigger: RunTrigger;
  targetCompany?: string;
}

interface ReportDeliveryJobData {
  workspaceId: string;
}

function buildConnection() {
  return new IORedis({
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379"),
    password: process.env.REDIS_PASSWORD,
    tls: process.env.REDIS_TLS === "true" ? {} : undefined,
    maxRetriesPerRequest: null,
  });
}

async function registerScheduledJobs(queue: Queue<ResearchJobData>, prisma: PrismaService) {
  const schedules = await prisma.researchSchedule.findMany({ where: { enabled: true } });
  for (const schedule of schedules) {
    await queue.add(
      "run-research",
      { workspaceId: schedule.workspaceId, trigger: "SCHEDULED" },
      {
        jobId: `scheduled:${schedule.workspaceId}`,
        repeat: { pattern: CRON_BY_CADENCE[schedule.cadence] },
      },
    );
  }
  console.log(`Registered ${schedules.length} scheduled research job(s)`);
}

async function registerScheduledReportJobs(queue: Queue<ReportDeliveryJobData>, prisma: PrismaService) {
  const configs = await prisma.reportDeliveryConfig.findMany({ where: { enabled: true } });
  for (const config of configs) {
    await queue.add(
      "send-weekly-report",
      { workspaceId: config.workspaceId },
      {
        jobId: `weekly-report:${config.workspaceId}`,
        repeat: { pattern: WEEKLY_REPORT_CRON },
      },
    );
  }
  console.log(`Registered ${configs.length} scheduled weekly report job(s)`);
}

async function main() {
  const appContext = await NestFactory.createApplicationContext(CoreModule, { logger: ["log", "warn", "error"] });
  const prisma = appContext.get(PrismaService);
  const orchestrator = appContext.get(ResearchOrchestratorService);
  const reportDelivery = appContext.get(WeeklyReportDeliveryService);

  const connection = buildConnection();
  const queue = new Queue<ResearchJobData>("research-queue", { connection });
  const reportQueue = new Queue<ReportDeliveryJobData>("report-delivery-queue", { connection });

  const worker = new Worker<ResearchJobData>(
    "research-queue",
    async (job) => {
      console.log(`Running research job ${job.id} — workspace ${job.data.workspaceId} (${job.data.trigger})`);
      await orchestrator.runResearch(job.data.workspaceId, job.data.trigger, job.data.targetCompany);
    },
    { connection, concurrency: 1 },
  );

  const reportWorker = new Worker<ReportDeliveryJobData>(
    "report-delivery-queue",
    async (job) => {
      console.log(`Sending weekly report ${job.id} — workspace ${job.data.workspaceId}`);
      await reportDelivery.sendIfEnabled(job.data.workspaceId);
    },
    { connection, concurrency: 1 },
  );

  worker.on("completed", (job) => console.log(`Research job ${job.id} completed`));
  worker.on("failed", (job, err) => console.error(`Research job ${job?.id} failed:`, err.message));
  reportWorker.on("completed", (job) => console.log(`Weekly report job ${job.id} completed`));
  reportWorker.on("failed", (job, err) => console.error(`Weekly report job ${job?.id} failed:`, err.message));

  await registerScheduledJobs(queue, prisma);
  await registerScheduledReportJobs(reportQueue, prisma);
  // Re-sync schedules hourly in case Settings changed cadence/enabled state.
  setInterval(() => {
    registerScheduledJobs(queue, prisma).catch((e) => console.error("Schedule sync failed:", e));
    registerScheduledReportJobs(reportQueue, prisma).catch((e) => console.error("Report schedule sync failed:", e));
  }, 60 * 60 * 1000);

  console.log("Topwhales OP worker started — listening for research and report-delivery jobs...");

  async function shutdown(signal: string) {
    console.log(`\n${signal} received — shutting down worker gracefully...`);
    await worker.close();
    await reportWorker.close();
    await queue.close();
    await reportQueue.close();
    await connection.quit();
    await appContext.close();
    process.exit(0);
  }
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("Worker failed to start:", err);
  process.exit(1);
});
