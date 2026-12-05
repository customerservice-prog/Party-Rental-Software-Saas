import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { acceptConnectEvent } from "@/lib/paymentsWebhook";

export const dynamic = "force-dynamic";

// Party Rental CRM Payments: events on merchant (connected) accounts. Separate
// endpoint and signing secret from platform subscription billing.
export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET, signature = request.headers.get("stripe-signature");
  if (!secret) return NextResponse.json({ error: "Payments webhook is not configured." }, { status: 503 });
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  let event: Stripe.Event;
  try { event = stripe.webhooks.constructEvent(await request.text(), signature, secret); } catch { return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 }); }
  try { return NextResponse.json({ received: true, ...(await acceptConnectEvent(event)) }); }
  catch { console.error("Payments event processing failed; receipt kept for retry."); return NextResponse.json({ error: "Processing did not complete. Retry this event." }, { status: 503 }); }
}
