import { createRouter, publicQuery } from "./middleware";
import { memoryRouter } from "./routers/memory";
import { tableRouter } from "./routers/table";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  memory: memoryRouter,
  table: tableRouter,
});

export type AppRouter = typeof appRouter;
