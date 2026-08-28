import type {
  AssignmentOutput,
  Day,
  ProjectInput,
  WorkerInput,
} from "../../../server/src/scheduler/types.js";
import { dayCost } from "../lib/derive";
import { dayLabel, money } from "../lib/format";
import { AssignmentCard } from "./AssignmentCard";

export interface DayColumnProps {
  day: Day;
  assignments: AssignmentOutput[];
  workersById: Record<string, WorkerInput>;
  projectsById: Record<string, ProjectInput>;
  showProject?: boolean;
}

export function DayColumn({
  day,
  assignments,
  workersById,
  projectsById,
  showProject = false,
}: DayColumnProps) {
  const total = dayCost(assignments);
  const headcount = new Set(assignments.map((a) => a.workerId)).size;

  return (
    <div
      data-testid={`day-column-${day}`}
      className="flex min-w-0 flex-col rounded-xl border border-gray-200 bg-gray-50/60 p-3"
    >
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-gray-900">{dayLabel(day)}</h3>
        <span className="text-xs text-gray-500">
          {headcount} {headcount === 1 ? "worker" : "workers"}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2">
        {assignments.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-200 p-3 text-center text-xs text-gray-400">
            No crew
          </div>
        ) : (
          assignments.map((a, i) => (
            <AssignmentCard
              key={`${a.workerId}-${a.projectId}-${i}`}
              assignment={a}
              workerName={workersById[a.workerId]?.name ?? a.workerId}
              projectName={
                projectsById[a.projectId]?.projectName ?? a.projectId
              }
              showProject={showProject}
            />
          ))
        )}
      </div>
      <div className="mt-3 border-t border-gray-200 pt-2 text-right text-xs font-semibold text-gray-700">
        {money(total)}
      </div>
    </div>
  );
}
