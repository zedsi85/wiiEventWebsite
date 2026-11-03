import { createChecklist, listChecklists } from "@/server/modules/events/routes";
export const GET = listChecklists;
export const POST = createChecklist;
