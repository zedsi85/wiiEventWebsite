import { EventSchemas, Inngest } from "inngest";

/** Typed event catalog for background jobs. */
export type JobEvents = {
  "notification/email.requested": { data: { emailLogId: string } };
  "document/generate.requested": { data: { kind: "QUOTATION" | "PROPOSAL" | "INVOICE" | "CREDIT_NOTE" | "PICK_LIST" | "DELIVERY_NOTE" | "PURCHASE_ORDER"; entityId: string; actorId?: string } };
  "rental/request.received": { data: { requestId: string } };
  "event/brief.received": { data: { briefId: string } };
};

export const inngest = new Inngest({
  id: "wiievent-admin",
  schemas: new EventSchemas().fromRecord<JobEvents>(),
  eventKey: process.env.INNGEST_EVENT_KEY,
});
