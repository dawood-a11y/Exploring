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
2. **Voice**: In the Console, go to **Products → Voice → Overview → Try out Voice** to get a trial phone number. You don't need to buy one to test — trial accounts get one automatically.
3. **WhatsApp**: In the Console, go to **Products → Messaging → Try it out → Try out WhatsApp** and select **Inbound** to get a WhatsApp-enabled trial number. This is the current, non-legacy path — ignore older guides that point at the "WhatsApp Sandbox," which is being phased out in favor of this flow for trial accounts.

### Free/trial account limits worth knowing before you test

A brand-new trial account (no card on file) is fine for building and testing this end to end, but has real constraints:

- **You can only message/call verified numbers.** Verify up to 5 personal numbers under Account → Verified Caller IDs. The number you signed up with is auto-verified. This only restricts *outbound-initiated* contact — a customer calling or messaging *in* to your trial number works from any number.
- **WhatsApp replies must go through the REST API, not inline TwiML.** Twilio trial WhatsApp (and SMS) explicitly doesn't support returning TwiML XML directly from your webhook response — this project already does it the right way (acknowledges the webhook, then sends the reply via `messages.create`), so no changes needed there.
- **Voice trial does support custom TwiML** returned directly from your webhook (unlike WhatsApp/SMS), including `<Connect><ConversationRelay>` — Twilio's trial free-unit tracker has a dedicated "Conversation Relay" allowance (30 minutes), so it's expected to work, just capped.
- **30-day expiration** and capped free units (100 WhatsApp messages, 75 voice minutes, 30 ConversationRelay minutes). Upgrading (adding a payment method) removes these limits and grants a fresh batch of free units on top — no extra setup needed to switch from testing to production.
- For production WhatsApp (custom sender name, no "via Twilio Sandbox" branding, no 5-recipient cap), you'll eventually need to [register a WhatsApp Business sender](https://www.twilio.com/docs/whatsapp/self-sign-up), which goes through Meta business verification — plan for that separately once you're past testing.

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
- **WhatsApp**: on the **Try out WhatsApp** page, under **Auto-Reply settings**, choose **Custom** and set the webhook to `https://<your-ngrok-url>/webhooks/whatsapp`.
- **Voice**: go to **Phone Numbers → Manage → Active Numbers**, click your trial number, and under **Voice Configuration** set "A call comes in" to `https://<your-ngrok-url>/voice/incoming` (POST). (If a persistent number isn't shown there yet, use **Try out Voice → Inbound → Custom** instead and paste the same URL.)

Message the trial WhatsApp number from your verified phone, or call your Twilio number, to test.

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
- **ConversationRelay**: the TwiML shape and the `setup` message's `callSid` field in `src/voice/relayServer.ts` are confirmed against [Twilio's current docs](https://www.twilio.com/docs/voice/twiml/connect/conversationrelay). The `interrupt`/`dtmf` message handling is written from the documented shape but less exhaustively tested — if you extend those handlers, double check field names against the docs first, since this is a newer, still-evolving Twilio feature.
- **Costs**: every message/call incurs Claude API usage, Twilio messaging/voice charges, and (for voice) Twilio's speech-to-text/text-to-speech usage. Test with a small budget before scaling up traffic.
