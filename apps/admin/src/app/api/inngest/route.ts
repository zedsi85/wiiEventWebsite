import { serve } from "inngest/next";
import { inngest } from "@/server/jobs/client";
import { functions } from "@/server/jobs/functions";

export const runtime = "nodejs";
export const maxDuration = 120;

export const { GET, POST, PUT } = serve({ client: inngest, functions, signingKey: process.env.INNGEST_SIGNING_KEY });
