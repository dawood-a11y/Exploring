import type { WebSocket } from "ws";
import { WebSocketServer } from "ws";
import type { Server } from "node:http";
import { sessionStore } from "../session/sessionStore";
import { converse } from "../claude/converse";

// Message shapes Twilio ConversationRelay sends/expects over the WebSocket.
// NOTE: verify these against Twilio's current ConversationRelay docs before
// going live — this is a fast-moving beta feature and field names can shift.
interface SetupMessage {
  type: "setup";
  callSid: string;
  from?: string;
  to?: string;
}
interface PromptMessage {
  type: "prompt";
  voicePrompt: string;
  last?: boolean;
}
interface InterruptMessage {
  type: "interrupt";
}
interface DtmfMessage {
  type: "dtmf";
  digit: string;
}
type IncomingRelayMessage = SetupMessage | PromptMessage | InterruptMessage | DtmfMessage;

export function attachVoiceRelayServer(server: Server): void {
  const wss = new WebSocketServer({ server, path: "/voice/relay" });

  wss.on("connection", (ws: WebSocket) => {
    let callSid: string | null = null;

    ws.on("message", (raw) => {
      let msg: IncomingRelayMessage;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === "setup") {
        callSid = msg.callSid;
        sessionStore.get(callSid, "voice");
        return;
      }

      if (msg.type === "prompt") {
        if (!callSid) return;
        void handlePrompt(ws, callSid, msg.voicePrompt);
        return;
      }

      // "interrupt" and "dtmf" are not specially handled yet; extend here
      // (e.g. route DTMF to a menu, or truncate in-flight generation on interrupt).
    });

    ws.on("close", () => {
      if (callSid) sessionStore.clear(callSid);
    });
  });
}

async function handlePrompt(ws: WebSocket, callSid: string, voicePrompt: string): Promise<void> {
  try {
    const session = sessionStore.get(callSid, "voice");
    const reply = await converse(session, voicePrompt);
    ws.send(JSON.stringify({ type: "text", token: reply, last: true }));
  } catch (err) {
    console.error("Voice handling failed:", err);
    ws.send(
      JSON.stringify({
        type: "text",
        token: "Sorry, I'm having trouble right now. Let me connect you with a team member.",
        last: true,
      }),
    );
  }
}
