import express from "express";
import cors from "cors";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "./routers/index.js";
import { createContext } from "./trpc.js";
import { prisma } from "./db.js";
import { schedule } from "./scheduling/index.js";

const app = express();

app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

app.get("/api/schedule", async (_req, res) => {
  const [workers, projects] = await Promise.all([
    prisma.worker.findMany({ include: { travelTimes: true } }),
    prisma.project.findMany({ include: { travelTimes: true } }),
  ]);
  res.json(schedule(workers, projects));
});

app.use(
  "/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext,
  })
);

const PORT = process.env.PORT || 8080;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
