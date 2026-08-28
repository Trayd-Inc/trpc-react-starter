import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, publicProcedure } from "../trpc.js";
import type {
  AssignmentOutput,
  Day,
  ScheduleResult,
  SchedulerInput,
  ScheduleView,
  Shortfall,
  Trade,
} from "../scheduler/types.js";
import { DEFAULT_CONFIG, WEEK_DAYS } from "../scheduler/types.js";
import { computeSchedule } from "../scheduler/computeSchedule.js";
import { loadSchedulerInput } from "../scheduler/normalize.js";

/** DB Assignment row (plain shape; avoids importing Prisma model types). */
interface AssignmentRow {
  day: number;
  workerId: string;
  projectId: string;
  trade: string;
  isJourneyman: boolean;
  hoursWorked: number;
  hoursPaid: number;
  journeymanHours: number;
  cost: number;
}

interface ScheduleRow {
  id: string;
  createdAt: Date;
  totalCost: number;
  feasible: boolean;
  shortfallsJson: string;
  assignments: AssignmentRow[];
}

function roundCents(x: number): number {
  return Math.round(x * 100) / 100;
}

/** Rebuild an AssignmentOutput from a persisted row (hours -> integer minutes). */
function rowToAssignment(row: AssignmentRow): AssignmentOutput {
  const workMinutes = Math.round(row.hoursWorked * 60);
  const paidMinutes = Math.round(row.hoursPaid * 60);
  return {
    day: row.day as Day,
    workerId: row.workerId,
    projectId: row.projectId,
    trade: row.trade as Trade,
    isJourneyman: row.isJourneyman,
    workMinutes,
    commuteMinutes: paidMinutes - workMinutes,
    paidMinutes,
    journeymanMinutes: Math.round(row.journeymanHours * 60),
    cost: row.cost,
  };
}

function toView(schedule: ScheduleRow, input: SchedulerInput): ScheduleView {
  const assignments = schedule.assignments.map(rowToAssignment);
  assignments.sort((a, b) => {
    if (a.day !== b.day) return a.day - b.day;
    if (a.workerId !== b.workerId) return a.workerId < b.workerId ? -1 : 1;
    return a.projectId < b.projectId ? -1 : a.projectId > b.projectId ? 1 : 0;
  });
  return {
    id: schedule.id,
    createdAt: schedule.createdAt.toISOString(),
    totalCost: schedule.totalCost,
    feasible: schedule.feasible,
    assignments,
    shortfalls: JSON.parse(schedule.shortfallsJson) as Shortfall[],
    workers: input.workers,
    projects: input.projects,
  };
}

function assignmentCreateData(a: AssignmentOutput) {
  return {
    day: a.day,
    workerId: a.workerId,
    projectId: a.projectId,
    trade: a.trade,
    isJourneyman: a.isJourneyman,
    hoursWorked: a.workMinutes / 60,
    hoursPaid: a.paidMinutes / 60,
    journeymanHours: a.journeymanMinutes / 60,
    cost: a.cost,
  };
}

export const scheduleRouter = router({
  generate: publicProcedure.mutation(async ({ ctx }): Promise<ScheduleView> => {
    const input = await loadSchedulerInput(ctx.prisma, DEFAULT_CONFIG);
    const result: ScheduleResult = computeSchedule(input);
    const created = await ctx.prisma.schedule.create({
      data: {
        totalCost: result.totalCost,
        feasible: result.feasible,
        shortfallsJson: JSON.stringify(result.shortfalls),
        assignments: { create: result.assignments.map(assignmentCreateData) },
      },
      include: { assignments: true },
    });
    return toView(created, input);
  }),

  latest: publicProcedure.query(async ({ ctx }): Promise<ScheduleView | null> => {
    const schedule = await ctx.prisma.schedule.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { assignments: true },
    });
    if (!schedule) return null;
    const input = await loadSchedulerInput(ctx.prisma, DEFAULT_CONFIG);
    return toView(schedule, input);
  }),

  get: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }): Promise<ScheduleView> => {
      const schedule = await ctx.prisma.schedule.findUnique({
        where: { id: input.id },
        include: { assignments: true },
      });
      if (!schedule) {
        throw new TRPCError({ code: "NOT_FOUND", message: `no schedule ${input.id}` });
      }
      const loaded = await loadSchedulerInput(ctx.prisma, DEFAULT_CONFIG);
      return toView(schedule, loaded);
    }),

  recalc: publicProcedure
    .input(
      z.object({
        scheduleId: z.string(),
        fromDay: z.number().int().min(0).max(4),
        unavailableWorkerIds: z.array(z.string()),
      }),
    )
    .mutation(async ({ ctx, input }): Promise<ScheduleView> => {
      const base = await ctx.prisma.schedule.findUnique({
        where: { id: input.scheduleId },
        include: { assignments: true },
      });
      if (!base) {
        throw new TRPCError({ code: "NOT_FOUND", message: `no schedule ${input.scheduleId}` });
      }

      const fromDay = input.fromDay as Day;
      const locked = base.assignments.filter((a) => a.day < fromDay);

      // Productive/journeyman minutes already delivered by locked days.
      const deliveredTrade = new Map<string, number>(); // `${projectId}|${trade}`
      const deliveredJourneyman = new Map<string, number>(); // projectId
      for (const a of locked) {
        const tKey = `${a.projectId}|${a.trade}`;
        deliveredTrade.set(tKey, (deliveredTrade.get(tKey) ?? 0) + Math.round(a.hoursWorked * 60));
        deliveredJourneyman.set(
          a.projectId,
          (deliveredJourneyman.get(a.projectId) ?? 0) + Math.round(a.journeymanHours * 60),
        );
      }

      const full = await loadSchedulerInput(ctx.prisma, DEFAULT_CONFIG);
      const remainingDays = WEEK_DAYS.filter((d) => d >= fromDay);
      const adjusted: SchedulerInput = {
        workers: full.workers.filter((w) => !input.unavailableWorkerIds.includes(w.workerId)),
        projects: full.projects.map((p) => {
          const tradeHours: typeof p.tradeHours = {};
          for (const [t, hours] of Object.entries(p.tradeHours) as [Trade, number][]) {
            const deliveredMin = deliveredTrade.get(`${p.projectId}|${t}`) ?? 0;
            tradeHours[t] = Math.max(0, hours - deliveredMin / 60);
          }
          const jDeliveredMin = deliveredJourneyman.get(p.projectId) ?? 0;
          return {
            ...p,
            journeymanHoursPerWeek: Math.max(0, p.journeymanHoursPerWeek - jDeliveredMin / 60),
            tradeHours,
          };
        }),
        travelMinutes: full.travelMinutes,
        config: full.config,
        days: remainingDays,
      };

      const result = computeSchedule(adjusted);

      const lockedCost = locked.reduce((s, a) => s + a.cost, 0);
      const created = await ctx.prisma.schedule.create({
        data: {
          totalCost: roundCents(lockedCost + result.totalCost),
          feasible: result.feasible,
          shortfallsJson: JSON.stringify(result.shortfalls),
          parentId: input.scheduleId,
          fromDay: input.fromDay,
          assignments: {
            create: [
              ...locked.map((a) => ({
                day: a.day,
                workerId: a.workerId,
                projectId: a.projectId,
                trade: a.trade,
                isJourneyman: a.isJourneyman,
                hoursWorked: a.hoursWorked,
                hoursPaid: a.hoursPaid,
                journeymanHours: a.journeymanHours,
                cost: a.cost,
              })),
              ...result.assignments.map(assignmentCreateData),
            ],
          },
        },
        include: { assignments: true },
      });

      return toView(created, full);
    }),
});
