import { PrismaClient } from "@prisma/client";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const data = require("../../sample-data.json");

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding workers...");
  for (const w of data.workers) {
    await prisma.worker.upsert({
      where: { workerId: w.worker_id },
      update: {},
      create: {
        workerId: w.worker_id,
        name: w.name,
        trade: w.trade.toLowerCase(),
        classification: w.classification,
        hourlyRate: w.hourly_rate,
      },
    });
  }

  console.log("Seeding projects and travel times...");
  for (const p of data.projects) {
    await prisma.project.upsert({
      where: { projectId: p.project_id },
      update: {},
      create: {
        projectId: p.project_id,
        projectName: p.project_name,
        requiredJourneymanHoursPerWeek: p.required_journeyman_hours_per_week,
        plumberHoursNeeded: p.total_weekly_hours_needed.plumber,
        electricianHoursNeeded: p.total_weekly_hours_needed.electrician,
        painterHoursNeeded: p.total_weekly_hours_needed.painter,
      },
    });

    for (const [workerId, minutes] of Object.entries(p.travel_times_min)) {
      await prisma.travelTime.upsert({
        where: { workerId_projectId: { workerId, projectId: p.project_id } },
        update: { minutes: minutes as number },
        create: {
          workerId,
          projectId: p.project_id,
          minutes: minutes as number,
        },
      });
    }
  }

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
