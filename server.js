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
      modio: {
        apiKey: Boolean(process.env.MODIO_API_KEY),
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

function isClearlyOutdated(mod) {
  const text = `${mod.title} ${mod.description}`;

  return /\bU\s?(7|8|9|10|11|12)(?:\.\d+)?\b/i.test(text);
}

function isNomadOnly(mod) {
  const title = cleanText(mod.title);
  const text = cleanText(mod.description);

  const explicitlyNomadOnly =
    /\b(nomad[- ]only|only for nomad|for nomad only)\b/i.test(text);

  const titleSaysNomad = /\bnomad\b/i.test(title);

  const alsoSupportsPC =
    /\b(pcvr|pc only|pc version|pc and nomad|nomad and pcvr)\b/i.test(
      `${title} ${text}`
    );

  return explicitlyNomadOnly ||
    (titleSaysNomad && !alsoSupportsPC);
}

async function searchNexus(query) {
  const apiKey = process.env.NEXUS_API_KEY;

  const graphqlQuery = `
    query SearchMods($filter: ModsFilter, $count: Int) {
      mods(filter: $filter, count: $count) {
        nodes {
          modId
          name
          summary
          description
          downloads
          updatedAt
        }
      }
    }
  `;

  const response = await fetch(
    "https://api.nexusmods.com/v2/graphql",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { apikey: apiKey } : {})
      },
      body: JSON.stringify({
        query: graphqlQuery,
        variables: {
          count: 50,
          filter: {
            op: "AND",
            filter: [
              {
                gameDomainName: [
                  { value: "bladeandsorcery", op: "EQUALS" }
                ]
              },
              {
                name: [
                  { value: query, op: "WILDCARD" }
                ]
              }
            ]
          }
        }
      })
    }
  );

  if (!response.ok) {
    throw new Error(`Nexus Mods returned HTTP ${response.status}`);
  }

  const data = await response.json();

  if (data.errors?.length) {
    throw new Error(data.errors[0].message);
  }

  return (data.data?.mods?.nodes || []).map(mod => ({
    id: `nexus-${mod.modId}`,
    title: mod.name || "Untitled mod",
    description: mod.summary || mod.description || "",
    source: "Nexus Mods",
    url: `https://www.nexusmods.com/bladeandsorcery/mods/${mod.modId}`,
    downloads: Number(mod.downloads || 0),
    updatedAt: mod.updatedAt || null,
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

// MOD.IO DOWNLOAD LINK RETRIEVAL

app.get("/api/modio/mod/:modId/files", async (req, res) => {
  try {
    const apiKey = process.env.MODIO_API_KEY;
    const baseUrl = process.env.MODIO_API_BASE_URL;
    const gameId = process.env.MODIO_GAME_ID;
    const modId = String(req.params.modId);

    if (!/^\d+$/.test(modId)) {
      return res.status(400).json({
        error: "Invalid mod ID."
      });
    }

    if (!apiKey || !baseUrl || !gameId) {
      return res.status(500).json({
        error: "Mod.io API settings are incomplete."
      });
    }

    const base = baseUrl.replace(/\/+$/, "");

    const url = new URL(
      `${base}/games/${encodeURIComponent(gameId)}/mods/${encodeURIComponent(modId)}/files`
    );

    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("_limit", "20");

    const response = await fetch(url);
    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: "Could not retrieve Mod.io files.",
        details: data.error?.message || data.message || null
      });
    }

    const files = (data.data || []).map(file => ({
      id: file.id,
      filename: file.filename || "Unknown file",
      version: file.version || null,
      filesize: Number(file.filesize || 0),
      virusStatus: file.virus_status ?? null,
      virusPositive: file.virus_positive ?? null,
      downloadUrl: file.download?.binary_url || null,
      expiresAt: file.download?.date_expires || null
    }));

    res.json({
      modId,
      count: files.length,
      files
    });

  } catch (error) {
    console.error("Mod.io download error:", error);

    res.status(500).json({
      error: "Unable to retrieve download links."
    });
  }
});

// MOD.IO GAME LOOKUP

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
    res.status(500).json({
      error: error.message
    });
  }
});

// UNIVERSAL SEARCH ENGINE

function cleanText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getWords(value) {
  return cleanText(value)
    .split(" ")
    .filter(word => word.length > 1);
}

function editDistance(a, b) {
  const matrix = Array.from(
    { length: a.length + 1 },
    () => Array(b.length + 1).fill(0)
  );

  for (let i = 0; i <= a.length; i++) {
    matrix[i][0] = i;
  }

  for (let j = 0; j <= b.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;

      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }

  return matrix[a.length][b.length];
}

function wordSimilarity(a, b) {
  if (a === b) return 1;

  if (a.includes(b) || b.includes(a)) {
    return Math.min(a.length, b.length) / Math.max(a.length, b.length);
  }

  const distance = editDistance(a, b);

  return 1 - distance / Math.max(a.length, b.length);
}

function scoreMod(mod, query) {
  const title = cleanText(mod.title);
  const description = cleanText(mod.description);
  const queryWords = [...new Set(getWords(query))];

  const negativeTitle =
    /\b(no|remove|removes|disable|disables|without|less)\b.{0,25}\b(gore|blood|bleeding)\b/i;

  if (negativeTitle.test(title)) {
    return 0;
  }

  const genericWords = new Set([
    "effects", "effect", "mod", "mods",
    "game", "best", "good", "new",
    "for", "with", "and", "the"
  ]);

  const meaningfulWords = queryWords.filter(
    word => !genericWords.has(word)
  );

  const words = meaningfulWords.length
    ? meaningfulWords
    : queryWords;

  const titleWords = getWords(title);
  const descriptionWords = getWords(description);

  let score = 0;
  let matchedWords = 0;

  for (const word of words) {
    let bestTitle = 0;
    let bestDescription = 0;

    for (const candidate of titleWords) {
      bestTitle = Math.max(
        bestTitle,
        wordSimilarity(word, candidate)
      );
    }

    for (const candidate of descriptionWords) {
      bestDescription = Math.max(
        bestDescription,
        wordSimilarity(word, candidate)
      );
    }

    const best = Math.max(bestTitle, bestDescription);
    const threshold = word.length <= 3 ? 1 : 0.85;

    if (best >= threshold) {
      matchedWords++;
    }

    if (bestTitle >= threshold) {
      score += bestTitle * 45;
    }

    if (bestDescription >= threshold) {
      score += bestDescription * 8;
    }
  }

  if (matchedWords === 0) return 0;

  const coverage = matchedWords / words.length;

  score += coverage * 60;

  if (words.length >= 2 && coverage < 0.5) {
    score *= 0.25;
  }

  return Math.round(score);
}

function getSearchQueries(query) {
  const words = getWords(query);
  const queries = [query];

  for (const word of words.slice(0, 3)) {
    if (!queries.some(q => q.toLowerCase() === word)) {
      queries.push(word);
    }
  }

  return queries;
}

function rankMods(mods, query) {
  const unique = new Map();

  for (const mod of mods) {
    const key = mod.id || mod.url || mod.title;

    if (!unique.has(key)) {
      const relevance = scoreMod(mod, query);

      if (relevance >= 15) {
        unique.set(key, {
          ...mod,
          relevance
        });
      }
    }
  }

  return [...unique.values()]
    .sort((a, b) => b.relevance - a.relevance);
}

// SEARCH API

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

  if (!["all", "modio", "nexus"].includes(source)) {
    return res.status(400).json({
      error: "Invalid search source."
    });
  }

  const results = [];
  const errors = [];
  const queries = getSearchQueries(query);

  if (source === "all" || source === "modio") {
    const searches = await Promise.allSettled(
      queries.map(term => searchModio(term))
    );

    for (const result of searches) {
      if (result.status === "fulfilled") {
        results.push(...result.value);
      } else {
        errors.push({
          source: "Mod.io",
          message: result.reason.message
        });
      }
    }
  }

  if (source === "all" || source === "nexus") {
    const searches = await Promise.allSettled(
      queries.map(term => searchNexus(term))
    );

    for (const result of searches) {
      if (result.status === "fulfilled") {
        results.push(...result.value);
      } else {
        errors.push({
          source: "Nexus Mods",
          message: result.reason.message
        });
      }
    }
  }

  const filteredResults = results.filter(mod =>
    !isClearlyOutdated(mod) && !isNomadOnly(mod)
  );

  const rankedResults = rankMods(filteredResults, query);

  res.json({
    query,
    count: rankedResults.length,
    mods: rankedResults,
    errors
  });
});

module.exports = app;
