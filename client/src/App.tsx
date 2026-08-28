import { useMemo, useState } from "react";
import { trpc } from "./utils/trpc";
import logo from "./logo-dark-blue.png";
import type {
  ProjectInput,
  WorkerInput,
} from "../../server/src/scheduler/types.js";
import { filterByProject, indexBy } from "./lib/derive";
import { GenerateBar } from "./components/GenerateBar";
import { ProjectFilter } from "./components/ProjectFilter";
import { CoveragePanel } from "./components/CoveragePanel";
import { WeekGrid } from "./components/WeekGrid";
import { DropoutSimulator } from "./components/DropoutSimulator";

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      {message}
    </div>
  );
}

function App() {
  const utils = trpc.useUtils();
  const latest = trpc.schedule.latest.useQuery();
  const generate = trpc.schedule.generate.useMutation({
    onSuccess: (data) => {
      utils.schedule.latest.setData(undefined, data);
    },
  });
  const recalc = trpc.schedule.recalc.useMutation({
    onSuccess: (data) => {
      utils.schedule.latest.setData(undefined, data);
    },
  });

  const [projectFilter, setProjectFilter] = useState<string | "all">("all");

  const schedule = latest.data ?? null;

  const workersById = useMemo(
    () =>
      indexBy<WorkerInput>(schedule?.workers ?? [], (w) => w.workerId),
    [schedule]
  );
  const projectsById = useMemo(
    () =>
      indexBy<ProjectInput>(schedule?.projects ?? [], (p) => p.projectId),
    [schedule]
  );
  const visibleAssignments = useMemo(
    () => filterByProject(schedule?.assignments ?? [], projectFilter),
    [schedule, projectFilter]
  );

  const errorMessage =
    generate.error?.message ?? recalc.error?.message ?? latest.error?.message;

  // Empty state: no schedule yet (or query failed with nothing to show).
  if (!schedule) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <img src={logo} alt="Trayd logo" className="mx-auto h-8" />
          <h1 className="mt-6 text-xl font-bold text-gray-900">
            Weekly Schedule
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Generate the cheapest crew schedule for the week
          </p>
          {errorMessage && (
            <div className="mt-4 text-left">
              <ErrorBanner message={errorMessage} />
            </div>
          )}
          <button
            type="button"
            onClick={() => generate.mutate()}
            disabled={generate.isPending || latest.isLoading}
            className="mt-6 rounded-lg bg-blue-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {generate.isPending
              ? "Generating…"
              : latest.isLoading
                ? "Loading…"
                : "Generate schedule"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-4">
          <img src={logo} alt="Trayd logo" className="h-7" />
          <h1 className="text-lg font-bold text-gray-900">Weekly Schedule</h1>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-6">
        {errorMessage && <ErrorBanner message={errorMessage} />}

        <GenerateBar
          onGenerate={() => generate.mutate()}
          isPending={generate.isPending}
          totalCost={schedule.totalCost}
          feasible={schedule.feasible}
          createdAt={schedule.createdAt}
        />

        <ProjectFilter
          projects={schedule.projects}
          selected={projectFilter}
          onSelect={setProjectFilter}
        />

        <CoveragePanel
          projects={
            projectFilter === "all"
              ? schedule.projects
              : schedule.projects.filter(
                  (p) => p.projectId === projectFilter
                )
          }
          shortfalls={schedule.shortfalls}
        />

        <WeekGrid
          assignments={visibleAssignments}
          workersById={workersById}
          projectsById={projectsById}
          showProject={projectFilter === "all"}
        />

        <DropoutSimulator
          workers={schedule.workers}
          isPending={recalc.isPending}
          onRecalc={(fromDay, workerIds) =>
            recalc.mutate({
              scheduleId: schedule.id,
              fromDay,
              unavailableWorkerIds: workerIds,
            })
          }
        />
      </main>
    </div>
  );
}

export default App;
