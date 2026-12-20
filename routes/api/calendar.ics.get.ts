import { defineHandler } from "h3";
import { calendarResponse } from "../../server/_core/calendar";

export default defineHandler(event =>
  calendarResponse(event.req.headers.get("authorization") ?? undefined)
);
