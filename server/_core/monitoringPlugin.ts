import { definePlugin } from "nitro";
import { monitor as configuredMonitor } from "./monitoring";

export default definePlugin(app => {
  const monitor = configuredMonitor;
  if (!monitor) return;
  app.hooks.hook("response", (response, event) => {
    if (response.status < 500) return;
    const report = monitor.http(response.status, new URL(event.req.url).pathname);
    if (report && event.req.waitUntil) event.req.waitUntil(report);
    else return report;
  });
});
