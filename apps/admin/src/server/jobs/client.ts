import { EventSchemas, Inngest } from "inngest";

/** Typed event catalog for background jobs. */
export type JobEvents = {
  "notification/email.requested": { data: { emailLogId: string } };
  "document/generate.requested": { data: { kind: "QUOTATION" | "PROPOSAL" | "INVOICE" | "CREDIT_NOTE" | "PICK_LIST" | "DELIVERY_NOTE" | "PURCHASE_ORDER"; entityId: string; actorId?: string } };
  "rental/request.received": { data: { requestId: string } };
  "event/brief.received": { data: { briefId: string } };
};

/** The training copy registers as its own Inngest app, so its schedules never run against production. */
export const inngest = new Inngest({
  id: process.env.NEXT_PUBLIC_ENVIRONMENT === "training" ? "wiievent-training" : "wiievent-admin",
  schemas: new EventSchemas().fromRecord<JobEvents>(),
  eventKey: process.env.INNGEST_EVENT_KEY,
});
