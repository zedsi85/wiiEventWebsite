import { createProjectContact, listProjectContacts } from "@/server/modules/events/routes";
export const GET = listProjectContacts;
export const POST = createProjectContact;
