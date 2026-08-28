#!/usr/bin/env bash
# Trayd onsite - environment and dataset setup.
#
#   bash trayd-onsite-setup.sh [directory]
#
# Clones the starter repo (or reuses a checkout you already have), installs
# dependencies, applies the scheduling schema, and loads the dataset.
# Safe to re-run - reseeding resets the dataset and nothing else.

set -euo pipefail

REPO_URL="https://github.com/Trayd-Inc/trpc-react-starter.git"

info() { printf '\n==> %s\n' "$1"; }
die() { printf '\nerror: %s\n' "$1" >&2; exit 1; }

command -v git >/dev/null 2>&1 || die "git is not installed"
command -v node >/dev/null 2>&1 || die "node is not installed - Node 20+ required"
command -v npm >/dev/null 2>&1 || die "npm is not installed"

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 18 ] || die "Node 20+ required, found $(node -v)"

# Use an explicit directory, the checkout we are standing in, a sibling
# clone, or clone fresh - in that order.
TARGET="${1:-}"
if [ -z "$TARGET" ]; then
  if [ -f "server/prisma/schema.prisma" ]; then
    TARGET="."
  else
    TARGET="trpc-react-starter"
  fi
fi

if [ -f "$TARGET/server/prisma/schema.prisma" ]; then
  info "Using the checkout at $TARGET"
else
  info "Cloning the starter repo into $TARGET"
  git clone --quiet "$REPO_URL" "$TARGET"
fi

TARGET="$(cd "$TARGET" && pwd)"
mkdir -p "$TARGET/server/prisma/data"

info "Writing the scheduling schema and dataset"
cat > "$TARGET/server/prisma/schema.prisma" <<'TRAYD_SCHEMA_EOF'
generator client {
    provider = "prisma-client-js"
}

datasource db {
    provider = "sqlite"
    url      = "file:./dev.db"
}

model User {
    id    Int     @id @default(autoincrement())
    email String  @unique
    name  String?
}

// ---------------------------------------------------------------------------
// Provided dataset, loaded as-is.
//
// These tables are a direct transcription of the dataset JSON — same field
// names, same units, nothing derived, no relations declared. They are input,
// not a domain model. Design your own schema on top of them however you like.
//
// Units are the dataset's own: labour is HOURS PER WEEK, travel is MINUTES.
// ---------------------------------------------------------------------------

model RawWorker {
    workerId       String @id @map("worker_id")
    name           String
    trade          String
    classification String
    hourlyRate     Float  @map("hourly_rate")

    @@map("raw_worker")
}

model RawProject {
    projectId                      String @id @map("project_id")
    projectName                    String @map("project_name")
    requiredJourneymanHoursPerWeek Int    @map("required_journeyman_hours_per_week")

    @@map("raw_project")
}

// One row per entry of a project's total_weekly_hours_needed object.
model RawProjectTradeHours {
    projectId   String @map("project_id")
    trade       String
    weeklyHours Int    @map("weekly_hours")

    @@id([projectId, trade])
    @@map("raw_project_trade_hours")
}

// One row per entry of a project's travel_times_min object: how long this
// worker takes to reach this project.
model RawTravelTime {
    projectId String @map("project_id")
    workerId  String @map("worker_id")
    minutes   Int

    @@id([projectId, workerId])
    @@map("raw_travel_time")
}

// The dataset's metadata block, flattened to key/value.
model RawMetadata {
    key   String @id
    value String

    @@map("raw_metadata")
}
TRAYD_SCHEMA_EOF
cat > "$TARGET/server/prisma/seed.ts" <<'TRAYD_SEED_EOF'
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
TRAYD_SEED_EOF
cat > "$TARGET/server/prisma/data/n20.json" <<'TRAYD_DATA_EOF'
{
  "metadata": {
    "worker_count": 20,
    "project_count": 5,
    "journeyman_count": 7,
    "weekly_capacity_journeyman_hours": 280,
    "total_weekly_required_journeyman_hours": 80,
    "time_unit_labor": "hours/week",
    "time_unit_travel": "minutes",
    "hierarchy": "Journeyman > Apprentice"
  },
  "workers": [
    { "worker_id": "W001", "name": "Worker 1", "trade": "Plumber", "classification": "Apprentice", "hourly_rate": 22.45 },
    { "worker_id": "W002", "name": "Worker 2", "trade": "Electrician", "classification": "Journeyman", "hourly_rate": 88.5 },
    { "worker_id": "W003", "name": "Worker 3", "trade": "Painter", "classification": "Journeyman", "hourly_rate": 54.2 },
    { "worker_id": "W004", "name": "Worker 4", "trade": "Plumber", "classification": "Apprentice", "hourly_rate": 28.75 },
    { "worker_id": "W005", "name": "Worker 5", "trade": "Electrician", "classification": "Journeyman", "hourly_rate": 79.3 },
    { "worker_id": "W006", "name": "Worker 6", "trade": "Painter", "classification": "Apprentice", "hourly_rate": 20.3 },
    { "worker_id": "W007", "name": "Worker 7", "trade": "Plumber", "classification": "Apprentice", "hourly_rate": 33.95 },
    { "worker_id": "W008", "name": "Worker 8", "trade": "Electrician", "classification": "Journeyman", "hourly_rate": 46.8 },
    { "worker_id": "W009", "name": "Worker 9", "trade": "Painter", "classification": "Apprentice", "hourly_rate": 25.15 },
    { "worker_id": "W010", "name": "Worker 10", "trade": "Plumber", "classification": "Apprentice", "hourly_rate": 29.4 },
    { "worker_id": "W011", "name": "Worker 11", "trade": "Electrician", "classification": "Journeyman", "hourly_rate": 62.15 },
    { "worker_id": "W012", "name": "Worker 12", "trade": "Painter", "classification": "Apprentice", "hourly_rate": 21.6 },
    { "worker_id": "W013", "name": "Worker 13", "trade": "Plumber", "classification": "Apprentice", "hourly_rate": 27.85 },
    { "worker_id": "W014", "name": "Worker 14", "trade": "Electrician", "classification": "Apprentice", "hourly_rate": 30.2 },
    { "worker_id": "W015", "name": "Worker 15", "trade": "Painter", "classification": "Journeyman", "hourly_rate": 92.1 },
    { "worker_id": "W016", "name": "Worker 16", "trade": "Plumber", "classification": "Apprentice", "hourly_rate": 23.45 },
    { "worker_id": "W017", "name": "Worker 17", "trade": "Electrician", "classification": "Journeyman", "hourly_rate": 58.9 },
    { "worker_id": "W018", "name": "Worker 18", "trade": "Painter", "classification": "Apprentice", "hourly_rate": 26.7 },
    { "worker_id": "W019", "name": "Worker 19", "trade": "Plumber", "classification": "Apprentice", "hourly_rate": 32.5 },
    { "worker_id": "W020", "name": "Worker 20", "trade": "Electrician", "classification": "Apprentice", "hourly_rate": 24.1 }
  ],
  "projects": [
    {
      "project_id": "P001",
      "project_name": "Riverside Complex",
      "required_journeyman_hours_per_week": 16,
      "total_weekly_hours_needed": { "plumber": 32, "electrician": 32, "painter": 16 },
      "travel_times_min": { "W001": 12, "W002": 44, "W003": 84, "W004": 20, "W005": 96, "W006": 4, "W007": 72, "W008": 52, "W009": 16, "W010": 100, "W011": 28, "W012": 60, "W013": 36, "W014": 48, "W015": 8, "W016": 64, "W017": 40, "W018": 80, "W019": 56, "W020": 32 }
    },
    {
      "project_id": "P002",
      "project_name": "Liberty Tower",
      "required_journeyman_hours_per_week": 32,
      "total_weekly_hours_needed": { "plumber": 48, "electrician": 48, "painter": 16 },
      "travel_times_min": { "W001": 88, "W002": 16, "W003": 4, "W004": 68, "W005": 32, "W006": 52, "W007": 12, "W008": 92, "W009": 44, "W010": 80, "W011": 60, "W012": 24, "W013": 100, "W014": 8, "W015": 36, "W016": 72, "W017": 28, "W018": 20, "W019": 48, "W020": 100 }
    },
    {
      "project_id": "P003",
      "project_name": "Industrial Hub",
      "required_journeyman_hours_per_week": 16,
      "total_weekly_hours_needed": { "plumber": 32, "electrician": 32, "painter": 0 },
      "travel_times_min": { "W001": 24, "W002": 72, "W003": 56, "W004": 8, "W005": 44, "W006": 92, "W007": 28, "W008": 16, "W009": 60, "W010": 4, "W011": 36, "W012": 80, "W013": 12, "W014": 88, "W015": 64, "W016": 48, "W017": 100, "W018": 32, "W019": 20, "W020": 52 }
    },
    {
      "project_id": "P004",
      "project_name": "Southside Renovation",
      "required_journeyman_hours_per_week": 0,
      "total_weekly_hours_needed": { "plumber": 16, "electrician": 16, "painter": 0 },
      "travel_times_min": { "W001": 52, "W002": 32, "W003": 12, "W004": 88, "W005": 60, "W006": 20, "W007": 100, "W008": 4, "W009": 76, "W010": 24, "W011": 84, "W012": 44, "W013": 56, "W014": 16, "W015": 92, "W016": 36, "W017": 8, "W018": 68, "W019": 40, "W020": 48 }
    },
    {
      "project_id": "P005",
      "project_name": "Downtown Refresh",
      "required_journeyman_hours_per_week": 16,
      "total_weekly_hours_needed": { "plumber": 16, "electrician": 16, "painter": 16 },
      "travel_times_min": { "W001": 40, "W002": 96, "W003": 64, "W004": 16, "W005": 20, "W006": 76, "W007": 44, "W008": 32, "W009": 8, "W010": 52, "W011": 12, "W012": 88, "W013": 28, "W014": 100, "W015": 4, "W016": 24, "W017": 72, "W018": 36, "W019": 84, "W020": 60 }
    }
  ]
}
TRAYD_DATA_EOF

info "Installing dependencies"
(cd "$TARGET" && npm install --no-fund --no-audit --loglevel=error)

info "Applying the schema to SQLite"
(cd "$TARGET/server" && npx --yes prisma db push --skip-generate >/dev/null && npx --yes prisma generate >/dev/null)

info "Loading the dataset"
(cd "$TARGET/server" && npx --yes tsx prisma/seed.ts)

WORKERS="$(cd "$TARGET/server" && node -e '
const {PrismaClient} = require("@prisma/client");
new PrismaClient().rawWorker.count().then((n) => { console.log(n); process.exit(0); });
' 2>/dev/null || echo 0)"

[ "$WORKERS" -gt 0 ] || die "the database came up empty - please tell your interviewer"

info "Done - $WORKERS workers in raw_worker at $TARGET"
