import { createMilestone, listMilestones } from "@/server/modules/events/routes";
export const GET = listMilestones;
export const POST = createMilestone;
