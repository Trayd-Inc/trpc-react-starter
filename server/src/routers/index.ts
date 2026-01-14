import { z } from "zod";
import { router, publicProcedure } from "../trpc.js";

export const appRouter = router({
  hello: publicProcedure.query(() => {
    return {
      greeting: "Welcome to the Trayd repo starter kit",
    };
  }),
});

export type AppRouter = typeof appRouter;
