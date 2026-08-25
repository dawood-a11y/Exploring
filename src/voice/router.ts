import { Router } from "express";
import { config } from "../config";

export const voiceRouter = Router();

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Twilio inbound voice call webhook. Configure this URL as the
// "A CALL COMES IN" webhook on your Twilio phone number.
//
// This returns TwiML that connects the call to ConversationRelay, Twilio's
// hosted speech-to-text/text-to-speech bridge for LLM voice agents. Twilio
// handles transcription and speech synthesis; our WebSocket server
// (voice/relayServer.ts) just exchanges text with Claude in between.
voiceRouter.post("/voice/incoming", (_req, res) => {
  const wsUrl = config.twilio.publicBaseUrl.replace(/^http/, "ws") + "/voice/relay";
  const greeting = escapeXml(
    `Hi, this is ${config.companyName}'s virtual assistant. How can I help you today?`,
  );

  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay url="${escapeXml(wsUrl)}" welcomeGreeting="${greeting}" />
  </Connect>
</Response>`;

  res.type("text/xml").send(twiml);
});
