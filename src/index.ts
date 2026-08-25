import express from "express";
import { createServer } from "node:http";
import { config } from "./config";
import { whatsappRouter } from "./whatsapp/router";
import { voiceRouter } from "./voice/router";
import { attachVoiceRelayServer } from "./voice/relayServer";

const app = express();

// Needed so Twilio's request-signature validation sees the correct
// protocol/host when running behind ngrok or a load balancer.
app.set("trust proxy", true);

app.use(express.urlencoded({ extended: false })); // Twilio webhooks are form-encoded
app.use(express.json());

app.get("/health", (_req, res) => res.status(200).send("ok"));

app.use(whatsappRouter);
app.use(voiceRouter);

const server = createServer(app);
attachVoiceRelayServer(server);

server.listen(config.port, () => {
  console.log(`Customer agent listening on port ${config.port}`);
  console.log(`WhatsApp webhook: ${config.twilio.publicBaseUrl}/webhooks/whatsapp`);
  console.log(`Voice webhook:    ${config.twilio.publicBaseUrl}/voice/incoming`);
});
