import Anthropic from "@anthropic-ai/sdk";
import { anthropic } from "./client";
import { buildSystemPrompt } from "./systemPrompt";
import { toolDefinitions, executeTool } from "./tools";
import { config } from "../config";
import { sessionStore, type Session } from "../session/sessionStore";

const MAX_TOOL_ITERATIONS = 4;

/**
 * Sends the customer's message to Claude, resolves any tool calls, and
 * returns the assistant's final reply text. Session history is mutated
 * in place via sessionStore.
 */
export async function converse(
  session: Session,
  userText: string,
): Promise<string> {
  sessionStore.appendMessage(session.id, { role: "user", content: userText });

  const system = buildSystemPrompt(session.channel);

  for (let i = 0; i < MAX_TOOL_ITERATIONS; i++) {
    const response = await anthropic.messages.create({
      model: config.anthropic.model,
      max_tokens: 1024,
      system,
      messages: session.messages,
      tools: toolDefinitions,
    });

    sessionStore.appendMessage(session.id, {
      role: "assistant",
      content: response.content,
    });

    if (response.stop_reason !== "tool_use") {
      return extractText(response.content);
    }

    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const block of response.content) {
      if (block.type !== "tool_use") continue;
      const result = executeTool(block.name, block.input as Record<string, unknown>, {
        channel: session.channel,
        conversationId: session.id,
      });
      toolResults.push({ type: "tool_result", tool_use_id: block.id, content: result });
    }

    sessionStore.appendMessage(session.id, { role: "user", content: toolResults });
  }

  return "Sorry, I'm having trouble putting that together right now — let me connect you with a team member.";
}

function extractText(content: Anthropic.ContentBlock[]): string {
  return content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();
}
