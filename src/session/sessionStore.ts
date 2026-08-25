import type Anthropic from "@anthropic-ai/sdk";

export type ConversationMessage = Anthropic.MessageParam;

export interface Session {
  id: string;
  channel: "whatsapp" | "voice";
  messages: ConversationMessage[];
  updatedAt: number;
}

const MAX_MESSAGES = 40; // trims context so token cost/latency don't grow unbounded

/**
 * In-memory conversation state, keyed by a channel-specific conversation id
 * (the customer's WhatsApp number, or the Twilio Call SID).
 *
 * This is process-local and resets on restart. Swap for Redis/Postgres before
 * running more than one server instance or needing history to survive restarts.
 */
class SessionStore {
  private sessions = new Map<string, Session>();

  get(id: string, channel: Session["channel"]): Session {
    const existing = this.sessions.get(id);
    if (existing) return existing;

    const session: Session = { id, channel, messages: [], updatedAt: Date.now() };
    this.sessions.set(id, session);
    return session;
  }

  appendMessage(id: string, message: ConversationMessage): void {
    const session = this.sessions.get(id);
    if (!session) return;
    session.messages.push(message);
    if (session.messages.length > MAX_MESSAGES) {
      session.messages.splice(0, session.messages.length - MAX_MESSAGES);
    }
    session.updatedAt = Date.now();
  }

  clear(id: string): void {
    this.sessions.delete(id);
  }
}

export const sessionStore = new SessionStore();
