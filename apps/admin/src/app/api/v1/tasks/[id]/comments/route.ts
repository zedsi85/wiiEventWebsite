import { addTaskComment, listTaskComments } from "@/server/modules/events/routes";
export const GET = listTaskComments;
export const POST = addTaskComment;
