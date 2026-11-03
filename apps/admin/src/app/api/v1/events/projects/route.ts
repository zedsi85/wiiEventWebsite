import { createProject, listProjects } from "@/server/modules/events/routes";
export const GET = listProjects;
export const POST = createProject;
