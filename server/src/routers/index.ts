import { router, publicProcedure } from "../trpc.js";
import { scheduleRouter } from "./schedule.js";

export const appRouter = router({
  hello: publicProcedure.query(() => {
    return {
      greeting: "Welcome to the Trayd repo starter kit",
    };
  }),
  schedule: scheduleRouter,
});

export type AppRouter = typeof appRouter;
