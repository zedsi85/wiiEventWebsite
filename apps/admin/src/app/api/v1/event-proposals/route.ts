import { createProposal, listProposals } from "@/server/modules/events/routes";
export const GET = listProposals;
export const POST = createProposal;
