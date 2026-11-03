import { listUsers, createUser } from "@/server/modules/identity/routes";
export const GET = listUsers;
export const POST = createUser;
