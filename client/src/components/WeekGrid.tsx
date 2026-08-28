import type {
  AssignmentOutput,
  Day,
  ProjectInput,
  WorkerInput,
} from "../../../server/src/scheduler/types.js";
import { groupByDay } from "../lib/derive";
import { DayColumn } from "./DayColumn";

const WEEK: Day[] = [0, 1, 2, 3, 4];

export interface WeekGridProps {
  /** already filtered by project when a filter is active */
  assignments: AssignmentOutput[];
  workersById: Record<string, WorkerInput>;
  projectsById: Record<string, ProjectInput>;
  showProject?: boolean;
}

export function WeekGrid({
  assignments,
  workersById,
  projectsById,
  showProject = false,
}: WeekGridProps) {
  const byDay = groupByDay(assignments);

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {WEEK.map((day) => (
        <DayColumn
          key={day}
          day={day}
          assignments={byDay.get(day) ?? []}
          workersById={workersById}
          projectsById={projectsById}
          showProject={showProject}
        />
      ))}
    </div>
  );
}
