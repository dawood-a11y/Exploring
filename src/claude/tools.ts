import type Anthropic from "@anthropic-ai/sdk";
import { searchFaq } from "../knowledge/faqStore";

export const toolDefinitions: Anthropic.Tool[] = [
  {
    name: "search_faq",
    description:
      "Search the company's FAQ / knowledge base for facts about policies, hours, shipping, returns, pricing, etc. Always use this before answering a factual question about the company rather than relying on memory.",
    input_schema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "The customer's question, or the key terms to search for.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "escalate_to_human",
    description:
      "Hand this conversation off to a human team member. Use when the customer asks for a person, has a complaint requiring judgment, needs an account/payment change, or you can't help with the tools available.",
    input_schema: {
      type: "object",
      properties: {
        reason: {
          type: "string",
          description: "Brief summary of why this is being escalated, for the human agent.",
        },
      },
      required: ["reason"],
    },
  },
];

export interface EscalationEvent {
  reason: string;
  channel: "whatsapp" | "voice";
  conversationId: string;
}

// Extension point: wire this to Slack/email/ticketing once you have a target for it.
function notifyHumanTeam(event: EscalationEvent): void {
  console.log(
    `[ESCALATION] channel=${event.channel} conversation=${event.conversationId} reason="${event.reason}"`,
  );
}

export function executeTool(
  name: string,
  input: Record<string, unknown>,
  context: { channel: "whatsapp" | "voice"; conversationId: string },
): string {
  switch (name) {
    case "search_faq": {
      const query = String(input.query ?? "");
      const results = searchFaq(query);
      if (results.length === 0) {
        return "No matching FAQ entries found.";
      }
      return results
        .map((r) => `Q: ${r.question}\nA: ${r.answer}`)
        .join("\n\n");
    }

    case "escalate_to_human": {
      const reason = String(input.reason ?? "No reason given.");
      notifyHumanTeam({ reason, channel: context.channel, conversationId: context.conversationId });
      return "Escalation logged. A human team member will follow up with the customer.";
    }

    default:
      return `Unknown tool: ${name}`;
  }
}
