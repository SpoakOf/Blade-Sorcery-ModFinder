import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const app = express();

app.use(helmet({
  contentSecurityPolicy: false // Tighten this when the final frontend is implemented.
}));
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(projectRoot, "public")));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    app: "Blade & Sorcery ModFinder",
    status: "starter",
    providers: {
      nexus: Boolean(process.env.NEXUS_API_KEY),
      modio: Boolean(process.env.MODIO_API_KEY)
    },
    targetGameVersion: process.env.TARGET_GAME_VERSION || null
  });
});

app.get("/api/search", (_req, res) => {
  res.status(501).json({
    error: "Search is not implemented yet.",
    nextStep: "Provider integrations and search engine are added in later steps."
  });
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(projectRoot, "public", "index.html"));
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`ModFinder starter running at http://localhost:${port}`);
});
