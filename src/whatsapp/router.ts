import { Router } from "express";
import twilio from "twilio";
import { config } from "../config";
import { sessionStore } from "../session/sessionStore";
import { converse } from "../claude/converse";
import { sendWhatsAppMessage } from "./twilioClient";

export const whatsappRouter = Router();

const validateTwilioRequest =
  process.env.NODE_ENV === "production" || process.env.SKIP_TWILIO_VALIDATION !== "true"
    ? twilio.webhook(config.twilio.authToken)
    : (_req: unknown, _res: unknown, next: () => void) => next();

// Twilio WhatsApp inbound message webhook.
// Configure this URL as the "WHEN A MESSAGE COMES IN" webhook for your
// WhatsApp sender in the Twilio console.
whatsappRouter.post("/webhooks/whatsapp", validateTwilioRequest, (req, res) => {
  const from = String(req.body.From ?? ""); // "whatsapp:+15551234567"
  const body = String(req.body.Body ?? "");

  // Acknowledge immediately; Twilio has a short webhook timeout and the
  // Claude round trip (plus tool calls) can take a few seconds.
  res.status(200).end();

  if (!from || !body) return;

  void handleIncomingMessage(from, body);
});

async function handleIncomingMessage(from: string, body: string): Promise<void> {
  try {
    const session = sessionStore.get(from, "whatsapp");
    const reply = await converse(session, body);
    await sendWhatsAppMessage(from, reply);
  } catch (err) {
    console.error("WhatsApp handling failed:", err);
    try {
      await sendWhatsAppMessage(
        from,
        "Sorry, something went wrong on our end. A team member will follow up with you shortly.",
      );
    } catch (sendErr) {
      console.error("Failed to send fallback WhatsApp message:", sendErr);
    }
  }
}
