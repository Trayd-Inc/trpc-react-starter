// Loads the dataset JSON into the raw_* tables, as-is.
//
//   npx tsx prisma/seed.ts
//   DATASET=n40 npx tsx prisma/seed.ts
//
// Transcription only: no defaults, no unit conversion, nothing derived.
// Re-running replaces the dataset and leaves everything else alone.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

type Dataset = {
  metadata?: Record<string, string | number>;
  workers: {
    worker_id: string;
    name: string;
    trade: string;
    classification: string;
    hourly_rate: number;
  }[];
  projects: {
    project_id: string;
    project_name: string;
    required_journeyman_hours_per_week?: number;
    total_weekly_hours_needed: Record<string, number>;
    travel_times_min: Record<string, number>;
  }[];
};

const datasetName = process.env.DATASET ?? "n20";
const datasetPath = join(dirname(fileURLToPath(import.meta.url)), "data", `${datasetName}.json`);
const data: Dataset = JSON.parse(readFileSync(datasetPath, "utf8"));

async function main() {
  await prisma.rawTravelTime.deleteMany();
  await prisma.rawProjectTradeHours.deleteMany();
  await prisma.rawProject.deleteMany();
  await prisma.rawWorker.deleteMany();
  await prisma.rawMetadata.deleteMany();

  await prisma.rawWorker.createMany({
    data: data.workers.map((w) => ({
      workerId: w.worker_id,
      name: w.name,
      trade: w.trade,
      classification: w.classification,
      hourlyRate: w.hourly_rate,
    })),
  });

  await prisma.rawProject.createMany({
    data: data.projects.map((p) => ({
      projectId: p.project_id,
      projectName: p.project_name,
      requiredJourneymanHoursPerWeek: p.required_journeyman_hours_per_week ?? 0,
    })),
  });

  await prisma.rawProjectTradeHours.createMany({
    data: data.projects.flatMap((p) =>
      Object.entries(p.total_weekly_hours_needed).map(([trade, weeklyHours]) => ({
        projectId: p.project_id,
        trade,
        weeklyHours,
      })),
    ),
  });

  await prisma.rawTravelTime.createMany({
    data: data.projects.flatMap((p) =>
      Object.entries(p.travel_times_min).map(([workerId, minutes]) => ({
        projectId: p.project_id,
        workerId,
        minutes,
      })),
    ),
  });

  await prisma.rawMetadata.createMany({
    data: Object.entries(data.metadata ?? {}).map(([key, value]) => ({
      key,
      value: String(value),
    })),
  });

  console.table({
    raw_worker: await prisma.rawWorker.count(),
    raw_project: await prisma.rawProject.count(),
    raw_project_trade_hours: await prisma.rawProjectTradeHours.count(),
    raw_travel_time: await prisma.rawTravelTime.count(),
    raw_metadata: await prisma.rawMetadata.count(),
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
