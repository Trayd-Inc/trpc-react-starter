import { useState } from "react";
import type { Day, WorkerInput } from "../../../server/src/scheduler/types.js";
import { dayLabel, tradeLabel } from "../lib/format";

export interface DropoutSimulatorProps {
  workers: WorkerInput[];
  onRecalc: (fromDay: number, workerIds: string[]) => void;
  isPending: boolean;
}

const WEEK: Day[] = [0, 1, 2, 3, 4];

/**
 * "What if these workers drop out?" — pure presentational component.
 * Not rendered anywhere yet; the integrator wires onRecalc to
 * trpc.schedule.recalc once the backend endpoint lands.
 */
export function DropoutSimulator({
  workers,
  onRecalc,
  isPending,
}: DropoutSimulatorProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [fromDay, setFromDay] = useState<number>(0);

  const toggle = (workerId: string) => {
    setSelected((prev) =>
      prev.includes(workerId)
        ? prev.filter((id) => id !== workerId)
        : [...prev, workerId]
    );
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-gray-900">
        Simulate dropouts
      </h3>
      <p className="mt-0.5 text-xs text-gray-500">
        Pick workers who become unavailable and recalculate the rest of the
        week.
      </p>
      <fieldset className="mt-3">
        <legend className="text-xs font-medium uppercase tracking-wide text-gray-500">
          Workers
        </legend>
        <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {workers.map((w) => (
            <label
              key={w.workerId}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm text-gray-800 hover:bg-gray-50"
            >
              <input
                type="checkbox"
                checked={selected.includes(w.workerId)}
                onChange={() => toggle(w.workerId)}
                className="h-4 w-4 rounded border-gray-300"
              />
              <span className="truncate">
                {w.name}
                <span className="ml-1 text-xs text-gray-400">
                  {tradeLabel(w.trade)}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <label className="block text-xs font-medium uppercase tracking-wide text-gray-500">
          From day
          <select
            value={fromDay}
            onChange={(e) => setFromDay(Number(e.target.value))}
            className="mt-1 block rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm font-normal normal-case tracking-normal text-gray-800"
          >
            {WEEK.map((d) => (
              <option key={d} value={d}>
                {dayLabel(d)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={isPending || selected.length === 0}
          onClick={() => onRecalc(fromDay, selected)}
          className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Recalculating…" : "Recalculate"}
        </button>
      </div>
    </div>
  );
}
