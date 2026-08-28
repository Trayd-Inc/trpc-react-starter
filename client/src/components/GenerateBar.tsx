import { money } from "../lib/format";

export interface GenerateBarProps {
  onGenerate: () => void;
  isPending: boolean;
  totalCost: number;
  feasible: boolean;
  /** ISO string */
  createdAt: string;
}

export function GenerateBar({
  onGenerate,
  isPending,
  totalCost,
  feasible,
  createdAt,
}: GenerateBarProps) {
  const created = new Date(createdAt);
  const createdLabel = Number.isNaN(created.getTime())
    ? createdAt
    : created.toLocaleString();

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-4">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Week total
          </div>
          <div className="text-2xl font-bold text-gray-900">
            {money(totalCost)}
          </div>
        </div>
        {feasible ? (
          <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700">
            Feasible
          </span>
        ) : (
          <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-700">
            Infeasible
          </span>
        )}
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs text-gray-400">Generated {createdLabel}</span>
        <button
          type="button"
          onClick={onGenerate}
          disabled={isPending}
          className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Generating…" : "Generate schedule"}
        </button>
      </div>
    </div>
  );
}
