import { Global, Module } from "@nestjs/common";
import { Queue } from "bullmq";

export const RESEARCH_QUEUE = "RESEARCH_QUEUE";

function buildConnection() {
  return {
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379"),
    password: process.env.REDIS_PASSWORD,
    tls: process.env.REDIS_TLS === "true" ? {} : undefined,
    maxRetriesPerRequest: null,
  };
}

@Global()
@Module({
  providers: [
    {
      provide: RESEARCH_QUEUE,
      useFactory: () => new Queue("research-queue", { connection: buildConnection() }),
    },
  ],
  exports: [RESEARCH_QUEUE],
})
export class ResearchQueueModule {}
