import { router, publicProcedure } from "../trpc.js";
import { schedule } from "../scheduling/index.js";

export const scheduleRouter = router({
  run: publicProcedure.query(async ({ ctx }) => {
    const [workers, projects] = await Promise.all([
      ctx.prisma.worker.findMany({ include: { travelTimes: true } }),
      ctx.prisma.project.findMany({ include: { travelTimes: true } }),
    ]);
    return schedule(workers, projects);
  }),
});
