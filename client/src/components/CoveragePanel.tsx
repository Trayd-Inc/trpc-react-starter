import type {
  ProjectInput,
  Shortfall,
  Trade,
} from "../../../server/src/scheduler/types.js";
import { projectCoverage } from "../lib/derive";
import { hours, tradeLabel } from "../lib/format";

export interface CoveragePanelProps {
  projects: ProjectInput[];
  shortfalls: Shortfall[];
}

function shortfallLabel(s: Shortfall): string {
  const what =
    s.kind === "journeyman" ? "Journeyman" : tradeLabel(s.trade ?? "trade");
  return `${what} short ${hours(s.missingMinutes)}`;
}

export function CoveragePanel({ projects, shortfalls }: CoveragePanelProps) {
  const coverage = projectCoverage(projects, shortfalls);
  const allMet = projects.every((p) => coverage[p.projectId]?.met);

  if (allMet) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-green-600 text-[11px] font-bold text-white">
          &#10003;
        </span>
        <span className="text-sm font-medium text-green-800">
          All project requirements met
        </span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {projects.map((p) => {
        const cov = coverage[p.projectId] ?? { met: true, missing: [] };
        const requiredTrades = (
          Object.entries(p.tradeHours) as [Trade, number][]
        ).filter(([, h]) => h > 0);
        return (
          <div
            key={p.projectId}
            className={`rounded-xl border bg-white p-4 shadow-sm ${
              cov.met ? "border-gray-200" : "border-red-200"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-gray-900">
                {p.projectName}
              </h4>
              {cov.met ? (
                <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                  Met
                </span>
              ) : (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                  Short
                </span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs text-gray-600">
              {requiredTrades.map(([trade, h]) => (
                <span
                  key={trade}
                  className="rounded bg-gray-100 px-1.5 py-0.5"
                >
                  {tradeLabel(trade)} {h}h
                </span>
              ))}
              <span className="rounded bg-gray-100 px-1.5 py-0.5">
                Journeyman {p.journeymanHoursPerWeek}h
              </span>
            </div>
            {!cov.met && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {cov.missing.map((s, i) => (
                  <span
                    key={`${s.kind}-${s.trade ?? ""}-${i}`}
                    className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700"
                  >
                    {shortfallLabel(s)}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
