import { createTimelineEntry, listTimeline } from "@/server/modules/events/routes";
export const GET = listTimeline;
export const POST = createTimelineEntry;
