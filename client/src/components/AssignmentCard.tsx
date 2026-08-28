import type { AssignmentOutput } from "../../../server/src/scheduler/types.js";
import { hours, money, tradeLabel } from "../lib/format";

export interface AssignmentCardProps {
  assignment: AssignmentOutput;
  workerName: string;
  projectName?: string;
  showProject?: boolean;
}

export function AssignmentCard({
  assignment,
  workerName,
  projectName,
  showProject = false,
}: AssignmentCardProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold text-gray-900">
          {workerName}
        </span>
        {assignment.isJourneyman && (
          <span
            title="Journeyman"
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-900 text-[10px] font-bold text-white"
          >
            J
          </span>
        )}
      </div>
      <div className="mt-0.5 text-xs font-medium text-gray-500">
        {tradeLabel(assignment.trade)}
      </div>
      {showProject && projectName && (
        <div className="mt-1">
          <span className="inline-block rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">
            {projectName}
          </span>
        </div>
      )}
      <div className="mt-2 flex items-center justify-between text-xs">
        <span className="text-gray-600">
          {hours(assignment.workMinutes)} on site &middot;{" "}
          {hours(assignment.paidMinutes)} paid
        </span>
        <span className="font-semibold text-gray-900">
          {money(assignment.cost)}
        </span>
      </div>
    </div>
  );
}
