# Customer Agent

An AI customer support agent that talks to customers over **WhatsApp** and **phone calls**, powered by the Claude API and Twilio. It answers from your FAQ content, is honest about being an AI if asked, and hands off to a human for anything it can't safely handle.

## How it works

- **WhatsApp**: Twilio receives the customer's message and calls our `/webhooks/whatsapp` endpoint. We send the message to Claude (with tool access to the FAQ and an escalation tool) and reply via the Twilio API.
- **Voice**: Twilio receives the call and calls our `/voice/incoming` endpoint, which returns TwiML connecting the call to [Twilio ConversationRelay](https://www.twilio.com/docs/voice/twiml/connect/conversationrelay). Twilio handles speech-to-text and text-to-speech; our WebSocket server (`/voice/relay`) exchanges plain text with Claude in between.
- Conversation history is kept in memory per customer (per WhatsApp number, or per call). See `src/session/sessionStore.ts` for swapping this for Redis/Postgres before running multiple instances.

## 1. Get an Anthropic API key

Create one at https://console.anthropic.com/ (Settings → API Keys).

## 2. Set up Twilio

1. Create an account at https://www.twilio.com/try-twilio and note your **Account SID** and **Auth Token** from the console dashboard.
2. **Voice**: buy a Twilio phone number with voice capability (Phone Numbers → Buy a number).
3. **WhatsApp**: for quick testing, use the [Twilio WhatsApp Sandbox](https://console.twilio.com/us1/develop/sms/try-it-out/whatsapp-learn) — you join it by sending a code from your own WhatsApp to the sandbox number. For production, you'll need to [register a WhatsApp Business sender](https://www.twilio.com/docs/whatsapp/self-sign-up) through Twilio, which goes through Meta's business verification.

## 3. Configure the project

```bash
cp .env.example .env
npm install
```

Fill in `.env`:
- `ANTHROPIC_API_KEY`
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`
- `COMPANY_NAME`
- `PUBLIC_BASE_URL` (see local dev below)

Replace `src/data/faq.sample.json` with your real FAQ content (or point `FAQ_DATA_PATH` at a different file). Each entry needs `question`, `answer`, and a few `keywords` for the search to match on.

## 4. Local development

Expose your local server with a tunnel (Twilio needs a public HTTPS URL to reach you):

```bash
npx ngrok http 3000
```

Copy the `https://...ngrok-free.app` URL into `PUBLIC_BASE_URL` in `.env`, then start the server:

```bash
npm run dev
```

In the Twilio Console:
- **WhatsApp Sandbox** → set "WHEN A MESSAGE COMES IN" to `https://<your-ngrok-url>/webhooks/whatsapp` (POST).
- **Your voice-enabled phone number** → set "A CALL COMES IN" to `https://<your-ngrok-url>/voice/incoming` (POST).

Message the sandbox number on WhatsApp, or call your Twilio number, to test.

## 5. Deploy

Any host that can run a long-lived Node process with a public HTTPS URL and WebSocket support works (Fly.io, Render, a VPS, ECS, etc.). Build and run:

```bash
npm run build
npm start
```

Point `PUBLIC_BASE_URL` at your real domain and update the two Twilio webhook URLs to match. Before going to production, swap the in-memory session store for something durable (Redis/Postgres) if you'll run more than one instance.

## Design choices worth knowing about

- **Disclosure**: the system prompt (`src/claude/systemPrompt.ts`) requires the agent to honestly identify as an AI if a customer asks. Don't remove this — several jurisdictions (EU AI Act, California's bot disclosure law, etc.) legally require it for commercial bots, and it protects customer trust either way.
- **Grounding**: the agent is instructed to look up facts via `search_faq` rather than improvise. Keep your FAQ data current — bad or missing answers turn into an angry customer being told something untrue by "the company."
- **Escalation**: unhandled or sensitive requests call `escalate_to_human`, which currently just logs (`src/claude/tools.ts`). Wire `notifyHumanTeam` up to Slack, email, or your ticketing system before relying on this in production — right now nobody is actually notified.
- **ConversationRelay is a fast-moving Twilio feature.** The WebSocket message shapes in `src/voice/relayServer.ts` reflect its behavior as of this writing — double-check them against [Twilio's current docs](https://www.twilio.com/docs/voice/twiml/connect/conversationrelay) before a production launch.
- **Costs**: every message/call incurs Claude API usage, Twilio messaging/voice charges, and (for voice) Twilio's speech-to-text/text-to-speech usage. Test with a small budget before scaling up traffic.
