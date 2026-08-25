import twilio from "twilio";
import { config } from "../config";

export const twilioClient = twilio(config.twilio.accountSid, config.twilio.authToken);

export async function sendWhatsAppMessage(to: string, body: string): Promise<void> {
  await twilioClient.messages.create({
    from: config.twilio.whatsappFrom,
    to,
    body,
  });
}
