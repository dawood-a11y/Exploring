import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 3000),

  companyName: process.env.COMPANY_NAME ?? "Our Company",

  anthropic: {
    apiKey: required("ANTHROPIC_API_KEY"),
    model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5",
  },

  twilio: {
    accountSid: required("TWILIO_ACCOUNT_SID"),
    authToken: required("TWILIO_AUTH_TOKEN"),
    whatsappFrom: required("TWILIO_WHATSAPP_FROM"), // e.g. "whatsapp:+14155238886"
    // Public base URL Twilio can reach (ngrok URL locally, your domain in prod).
    publicBaseUrl: required("PUBLIC_BASE_URL"),
  },
} as const;
