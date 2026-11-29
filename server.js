
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet({
  contentSecurityPolicy: false
}));

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    services: {
      nexus: Boolean(process.env.NEXUS_API_KEY),
      modio: {apiKey: Boolean(process.env.MODIO_API_KEY),
  baseUrl: Boolean(process.env.MODIO_API_BASE_URL),
  gameId: Boolean(process.env.MODIO_GAME_ID)
}
    },
    targetVersion: process.env.TARGET_GAME_VERSION || "Not configured"
  });
});

function normalizeMod(mod, source) {
  return {
    id: `${source}-${mod.mod_id || mod.id}`,
    title: mod.name || mod.title || "Untitled mod",
    description: mod.summary || mod.description || "",
    source,
    url: mod.url || mod.profile_url || "",
    downloads: Number(mod.downloads || mod.total_downloads || 0),
    updatedAt: mod.updated_at || mod.date_updated || null,
    compatibility: "unverified"
  };
}

async function searchNexus(query) {
  const apiKey = process.env.NEXUS_API_KEY;

  if (!apiKey) {
    throw new Error("Nexus API key is missing.");
  }

  const url = new URL(
    "https://api.nexusmods.com/v1/games/bladeandsorcery/mods.json"
  );

  url.searchParams.set("name", query);

  const response = await fetch(url, {
    headers: {
      apikey: apiKey,
      Accept: "application/json"
    }
  });

  if (!response.ok) {
    throw new Error(`Nexus Mods returned HTTP ${response.status}`);
  }

  const mods = await response.json();

  return mods.map(mod => ({
    id: `nexus-${mod.mod_id}`,
    title: mod.name || "Untitled mod",
    description: mod.summary || mod.description || "",
    source: "Nexus Mods",
    url: `https://www.nexusmods.com/bladeandsorcery/mods/${mod.mod_id}`,
    downloads: Number(mod.mod_downloads || 0),
    updatedAt: mod.updated_timestamp
      ? new Date(mod.updated_timestamp * 1000).toISOString()
      : null,
    compatibility: "unverified"
  }));
}
async function searchModio(query) {
  const apiKey = process.env.MODIO_API_KEY;
  const baseUrl = process.env.MODIO_API_BASE_URL;
  const gameId = process.env.MODIO_GAME_ID;

  if (!apiKey || !baseUrl || !gameId) {
    throw new Error("Mod.io settings are incomplete.");
  }

  const base = baseUrl.replace(/\/+$/, "");
  const url = new URL(
    `${base}/games/${encodeURIComponent(gameId)}/mods`
  );

  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("_q", query);
  url.searchParams.set("_limit", "50");
  url.searchParams.set("_sort", "-popular");

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Mod.io returned HTTP ${response.status}`);
  }

  const data = await response.json();

  return (data.data || []).map(mod => ({
    id: `modio-${mod.id}`,
    title: mod.name || "Untitled mod",
    description: mod.summary || "",
    source: "Mod.io",
    url: mod.profile_url || "",
    downloads: Number(mod.stats?.downloads_total || 0),
    updatedAt: mod.date_updated || null,
    compatibility: "unverified"
  }));
}

app.get("/api/modio/game", async (req, res) => {
  try {
    const baseUrl = process.env.MODIO_API_BASE_URL;
    const apiKey = process.env.MODIO_API_KEY;

    if (!baseUrl || !apiKey) {
      return res.status(400).json({
        error: "Mod.io API settings are missing."
      });
    }

    const url = new URL(
      `${baseUrl.replace(/\/+$/, "")}/games`
    );

    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("_q", "Blade & Sorcery");

    const response = await fetch(url);
    const data = await response.json();

    if (!response.ok) {
      throw new Error("Mod.io game lookup failed.");
    }

    const games = data.data || [];

    res.json({
      games: games.map(game => ({
        id: game.id,
        name: game.name
      }))
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/search", async (req, res) => {
  const query = String(req.query.q || "").trim();
  const source = String(req.query.source || "all").toLowerCase();

  if (!query) {
    return res.status(400).json({
      error: "Enter a search term."
    });
  }

  if (query.length > 120) {
    return res.status(400).json({
      error: "Search terms must be 120 characters or fewer."
    });
  }

  const results = [];
  const errors = [];

  if (source === "all" || source === "modio") {
    try {
      const mods = await searchModio(query);
      results.push(...mods);
    } catch (error) {
      errors.push({
        source: "Mod.io",
        message: error.message
      });
    }
  }

  if (source === "all" || source === "nexus") {
    if (!process.env.NEXUS_API_KEY) {
      errors.push({
        source: "Nexus Mods",
        message: "Nexus API key has not been configured."
      });
    } else {
      errors.push({
        source: "Nexus Mods",
        message: "Nexus search integration is not implemented yet."
      });
    }
  }

  res.json({
    query,
    count: results.length,
    mods: results,
    errors
  });
});

module.exports = app;
