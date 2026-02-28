import { useState } from "react";
import { trpc } from "../utils/trpc";
import logo from "../logo-dark-blue.png";

const TRADE_COLORS: Record<string, string> = {
  plumber: "bg-blue-100 text-blue-800",
  electrician: "bg-yellow-100 text-yellow-800",
  painter: "bg-green-100 text-green-800",
};

function formatCurrency(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

interface SchedulePageProps {
  email: string;
  onLogout: () => void;
}

export function SchedulePage({ email, onLogout }: SchedulePageProps) {
  const [triggered, setTriggered] = useState(false);

  const { data, isFetching, error } = trpc.schedule.run.useQuery(undefined, {
    enabled: triggered,
    gcTime: 0,
  });

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <img src={logo} alt="Trayd" className="h-6" />
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">{email}</span>
          <button
            onClick={onLogout}
            className="text-sm text-gray-500 hover:text-gray-900 transition-colors"
          >
            Log out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-10">
        {/* Page title + action */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">Weekly Schedule</h1>
            <p className="text-sm text-gray-500 mt-1">Assign workers to projects for the week.</p>
          </div>
          <button
            onClick={() => setTriggered(true)}
            disabled={isFetching}
            className="bg-blue-900 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            {isFetching ? "Scheduling…" : "Auto Schedule"}
          </button>
        </div>

        {/* Error state */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700 mb-6">
            Failed to generate schedule. Please try again.
          </div>
        )}

        {/* Unmet requirements */}
        {data && data.unmet.length > 0 && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
            <p className="text-sm font-medium text-yellow-800 mb-1">Unmet requirements</p>
            <ul className="text-sm text-yellow-700 space-y-0.5">
              {data.unmet.map((u, i) => (
                <li key={i}>
                  {u.projectName} — {u.trade}: {u.hoursShort} hrs short
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Project cards */}
        {data && (
          <div className="space-y-4">
            {data.projects.map((project) => (
              <div
                key={project.projectId}
                className="bg-white border border-gray-200 rounded-xl p-6"
              >
                {/* Project header */}
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="font-semibold text-gray-900">{project.projectName}</h2>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {project.workers.length} worker{project.workers.length !== 1 ? "s" : ""}
                    </p>
                  </div>
                  {project.workers.length > 0 && (
                    <div className="text-right">
                      <p className="text-sm font-semibold text-gray-900">{formatCurrency(project.totalCost)}</p>
                      <p className="text-xs text-gray-400">total / week</p>
                    </div>
                  )}
                </div>

                {project.workers.length === 0 ? (
                  <p className="text-sm text-gray-400">No workers assigned.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs font-medium text-gray-400 uppercase tracking-wide border-b border-gray-100">
                        <th className="pb-2">Name</th>
                        <th className="pb-2">Trade</th>
                        <th className="pb-2">Classification</th>
                        <th className="pb-2 text-right">Hrs</th>
                        <th className="pb-2 text-right">Labor</th>
                        <th className="pb-2 text-right">Travel</th>
                        <th className="pb-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {project.workers.map((worker) => (
                        <tr key={worker.workerId}>
                          <td className="py-2.5 text-gray-900">{worker.workerName}</td>
                          <td className="py-2.5">
                            <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium capitalize ${TRADE_COLORS[worker.trade] ?? "bg-gray-100 text-gray-700"}`}>
                              {worker.trade}
                            </span>
                          </td>
                          <td className="py-2.5 text-gray-600">{worker.classification}</td>
                          <td className="py-2.5 text-right text-gray-700">{worker.hoursPerWeek}</td>
                          <td className="py-2.5 text-right text-gray-700">{formatCurrency(worker.laborCost)}</td>
                          <td className="py-2.5 text-right text-gray-700">{formatCurrency(worker.travelCost)}</td>
                          <td className="py-2.5 text-right font-medium text-gray-900">{formatCurrency(worker.totalCost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Empty state before first run */}
        {!triggered && !data && (
          <div className="text-center py-20 text-gray-400 text-sm">
            Click <span className="font-medium text-gray-600">Auto Schedule</span> to generate this week's assignments.
          </div>
        )}
      </main>
    </div>
  );
}
