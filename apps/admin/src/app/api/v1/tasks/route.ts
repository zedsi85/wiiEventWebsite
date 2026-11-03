import { createTask, listTasks } from "@/server/modules/events/routes";
export const GET = listTasks;
export const POST = createTask;
