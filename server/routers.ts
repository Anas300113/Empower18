import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { profileRouter } from "./routers/profile";
import { opportunitiesRouter } from "./routers/opportunities";
import { adminRouter } from "./routers/admin";
import { intakeRouter } from "./routers/intake";
import { applicationsRouter } from "./routers/applications";
import { cvRouter } from "./routers/cv";
import { ucasRouter } from "./routers/ucas";
import { accountRouter } from "./routers/account";
import {
  mentoringRouter,
  notificationsRouter,
  resourcesRouter,
} from "./routers/resources";

export const appRouter = router({
  // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),
  profile: profileRouter,
  opportunities: opportunitiesRouter,
  applications: applicationsRouter,
  cv: cvRouter,
  ucas: ucasRouter,
  account: accountRouter,
  resources: resourcesRouter,
  notifications: notificationsRouter,
  mentoring: mentoringRouter,
  admin: adminRouter,
  intake: intakeRouter,
});

export type AppRouter = typeof appRouter;
