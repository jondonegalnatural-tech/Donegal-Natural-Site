import { defineSchedule } from "@grok/agent-sdk/schedules";

// 13:00 UTC is 8:00 AM Eastern Standard Time and 9:00 AM Eastern Daylight Time.
export default defineSchedule({
  cron: "0 13 * * 1-5",
  run: async ({ callTool }) => {
    await callTool("compare_jonathan_orders", { send: true, dedupe: true, days: 21 });
  },
});
