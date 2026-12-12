import { router, studentProcedure } from "../_core/trpc";
import { getAccountDataExport } from "../db/account";

export const accountRouter = router({
  exportData: studentProcedure.query(({ ctx }) =>
    getAccountDataExport(ctx.user.id)
  ),
});

export type AccountRouter = typeof accountRouter;
