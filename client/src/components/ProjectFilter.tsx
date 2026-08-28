import type { ProjectInput } from "../../../server/src/scheduler/types.js";

export interface ProjectFilterProps {
  projects: ProjectInput[];
  selected: string | "all";
  onSelect: (projectId: string | "all") => void;
}

function pillClasses(active: boolean): string {
  return [
    "rounded-full border px-3 py-1 text-sm font-medium transition-colors",
    active
      ? "border-blue-900 bg-blue-900 text-white"
      : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50",
  ].join(" ");
}

export function ProjectFilter({
  projects,
  selected,
  onSelect,
}: ProjectFilterProps) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Project filter">
      <button
        type="button"
        className={pillClasses(selected === "all")}
        aria-pressed={selected === "all"}
        onClick={() => onSelect("all")}
      >
        All projects
      </button>
      {projects.map((p) => (
        <button
          key={p.projectId}
          type="button"
          className={pillClasses(selected === p.projectId)}
          aria-pressed={selected === p.projectId}
          onClick={() => onSelect(p.projectId)}
        >
          {p.projectName}
        </button>
      ))}
    </div>
  );
}
