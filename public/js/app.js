const $ = id => document.getElementById(id);

const STORAGE_KEY = "modfinder_saved_mods";
const THEME_KEY = "modfinder_theme";
const DOWNLOAD_KEY = "modfinder_downloads";
const HISTORY_KEY = "modfinder_history";

let currentMods = [];
let currentQuery = "";

const themes = [
  { value: "blue", label: "Frosted Grey-Blue" },
  { value: "purple", label: "Purple Galaxy" },
  { value: "emerald", label: "Emerald Green" },
  { value: "sunkiss", label: "Sunkiss Orange" },
  { value: "white", label: "Minimalist White" },
  { value: "mono", label: "Black & White" }
];

function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
}

function writeStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getSavedMods() {
  return readStorage(STORAGE_KEY);
}

function getDownloads() {
  return readStorage(DOWNLOAD_KEY);
}

function getHistory() {
  return readStorage(HISTORY_KEY);
}

function toast(message) {
  const element = $("toast");
  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toast.timer);

  toast.timer = setTimeout(() => {
    element.classList.remove("show");
  }, 2600);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function safeURL(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol)
      ? url.href
      : "";
  } catch {
    return "";
  }
}

function getModId(mod) {
  return String(mod.id || mod.url || mod.link || mod.title || "");
}

function isSaved(mod) {
  return getSavedMods().some(
    item => getModId(item) === getModId(mod)
  );
}

/* NAVIGATION */

function showView(view) {
  const views = {
    discover: "discoverView",
    saved: "savedView",
    downloads: "downloadsView",
    history: "historyView",
    settings: "settingsView"
  };

  Object.entries(views).forEach(([name, id]) => {
    $(id).classList.toggle("hidden", name !== view);
  });

  $("filterSection").classList.toggle(
    "hidden",
    view !== "discover"
  );

  const buttons = {
    discover: "searchTab",
    saved: "savedTab",
    downloads: "downloadsTab",
    history: "historyTab",
    settings: "settingsButton"
  };

  Object.entries(buttons).forEach(([name, id]) => {
    $(id).classList.toggle("active", name === view);
  });

  if (view === "saved") renderSaved();
  if (view === "downloads") renderDownloads();
  if (view === "history") renderHistory();
}

/* MOD CARDS */

function renderMods(mods, container, savedMode = false) {
  if (!mods.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">${savedMode ? "☆" : "⌕"}</span>
        <h3>${savedMode ? "No saved mods yet" : "No mods found"}</h3>
        <p>${savedMode
          ? "Save mods from Discover to build your collection."
          : "Try another search or adjust your filters."}</p>
      </div>`;
    return;
  }

  container.innerHTML = mods.map(mod => {
    const id = escapeHTML(getModId(mod));
    const title = escapeHTML(mod.title || mod.name || "Untitled mod");

    const description = escapeHTML(
      mod.description || "No description provided."
    );

    const source = escapeHTML(mod.source || "Unknown source");

    const compatibility = String(
      mod.compatibility || "unverified"
    ).toLowerCase();

    const compatibleLabel =
      compatibility === "verified"
        ? "Verified compatible"
        : compatibility === "incompatible"
          ? "Incompatible"
          : "Unverified";

    const url = safeURL(mod.url || mod.link);
    const saved = isSaved(mod);

    return `
      <article class="mod-card">
        <h3>${title}</h3>

        <p>${description}</p>

        <div class="mod-meta">
          <span class="mod-tag">${source}</span>
          <span class="mod-tag">
            ${escapeHTML(compatibleLabel)}
          </span>

          ${mod.downloads != null
            ? `<span class="mod-tag">
                ${escapeHTML(mod.downloads)} downloads
              </span>`
            : ""}
        </div>

        <div class="mod-actions">
          <button
            type="button"
            data-action="save"
            data-id="${id}">
            ${saved ? "★ Saved" : "☆ Save"}
          </button>

          ${url
            ? `<button
                type="button"
                data-action="download"
                data-id="${id}">
                ↓ Download
              </button>
              <a
                href="${escapeHTML(url)}"
                target="_blank"
                rel="noopener noreferrer">
                View Mod ↗
              </a>`
            : `<span class="mod-tag">Link unavailable</span>`}
        </div>
      </article>`;
  }).join("");
}

/* SEARCH AND FILTERS */

function applyFilters() {
  const source = $("sourceFilter").value;
  const compatibility = $("compatibilityFilter").value;
  const sort = $("sortFilter").value;

  let filtered = [...currentMods];

  if (source !== "all") {
    filtered = filtered.filter(mod => {
      const modSource = String(mod.source || "")
        .toLowerCase()
        .replace(/[^a-z]/g, "");

      return modSource.includes(source);
    });
  }

  if (compatibility !== "all") {
    filtered = filtered.filter(mod =>
      String(mod.compatibility || "unverified").toLowerCase()
      === compatibility
    );
  }

  if (sort === "popular") {
    filtered.sort(
      (a, b) => (b.downloads || 0) - (a.downloads || 0)
    );
  }

  if (sort === "newest") {
    filtered.sort(
      (a, b) =>
        new Date(b.updatedAt || 0) -
        new Date(a.updatedAt || 0)
    );
  }

  renderMods(filtered, $("resultsContainer"));

  $("resultsCount").textContent =
    `${filtered.length} result${filtered.length === 1 ? "" : "s"}`;
}

async function searchMods(query) {
  currentQuery = query.trim();

  if (!currentQuery) {
    toast("Enter something to search for.");
    return;
  }

  $("searchInput").value = currentQuery;
  $("searchButton").disabled = true;
  $("searchButton").textContent = "Searching...";

  $("resultsCount").textContent = "Searching mod sources...";

  $("resultsContainer").innerHTML = `
    <div class="empty-state">
      <h3>Searching...</h3>
      <p>Looking for matching mods.</p>
    </div>`;

  try {
    const params = new URLSearchParams({
      q: currentQuery,
      source: $("sourceFilter").value,
      sort: $("sortFilter").value
    });

    const response = await fetch(`/api/search?${params}`);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.error || data.message || "Search service unavailable."
      );
    }

    currentMods = Array.isArray(data)
      ? data
      : Array.isArray(data.mods)
        ? data.mods
        : Array.isArray(data.results)
          ? data.results
          : [];

    applyFilters();

    if (!currentMods.length) {
      $("resultsCount").textContent = "No matching mods returned.";
    }

  } catch (error) {
    currentMods = [];

    $("resultsCount").textContent = "Search service unavailable";

    $("resultsContainer").innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">⚙️</span>
        <h3>Search unavailable</h3>
        <p>${escapeHTML(error.message)}</p>
      </div>`;

  } finally {
    $("searchButton").disabled = false;
    $("searchButton").textContent = "Search";
  }
}

/* SAVED MODS */

function renderSaved() {
  const saved = getSavedMods();

  $("savedCount").textContent =
    `${saved.length} saved mod${saved.length === 1 ? "" : "s"}`;

  renderMods(saved, $("savedContainer"), true);
}

function toggleSaved(id) {
  const saved = getSavedMods();

  const mod =
    currentMods.find(item => getModId(item) === id) ||
    saved.find(item => getModId(item) === id);

  if (!mod) return;

  const index = saved.findIndex(
    item => getModId(item) === id
  );

  if (index >= 0) {
    saved.splice(index, 1);
    toast("Removed from saved mods.");
  } else {
    saved.push(mod);
    toast("Mod saved!");
  }

  writeStorage(STORAGE_KEY, saved);

  applyFilters();
  renderSaved();
}

/* DOWNLOAD MANAGER */

function addDownload(mod) {
  const url = safeURL(mod.url || mod.link);

  if (!url) {
    toast("No mod link available.");
    return;
  }

  const downloads = getDownloads();
  const history = getHistory();

  const entry = {
    id: getModId(mod),
    title: mod.title || mod.name || "Untitled mod",
    source: mod.source || "Unknown source",
    url,
    status: "Opened source page",
    date: new Date().toISOString()
  };

  downloads.unshift(entry);
  history.unshift(entry);

  writeStorage(DOWNLOAD_KEY, downloads.slice(0, 100));
  writeStorage(HISTORY_KEY, history.slice(0, 200));

  window.open(url, "_blank", "noopener,noreferrer");

  updateDownloadCounts();
  toast("Mod page opened. Follow its download instructions.");
}

function renderDownloads() {
  const downloads = getDownloads();
  const container = $("downloadContainer");

  if (!downloads.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">↓</span>
        <h3>No downloads yet</h3>
        <p>Find a mod and use its Download button.</p>
      </div>`;

    updateDownloadCounts();
    return;
  }

  container.innerHTML = downloads.map(item => `
    <article class="mod-card">
      <h3>${escapeHTML(item.title)}</h3>
      <p>${escapeHTML(item.source)}</p>

      <div class="mod-meta">
        <span class="mod-tag">
          ${escapeHTML(item.status)}
        </span>
      </div>

      <div class="mod-actions">
        <a
          href="${escapeHTML(safeURL(item.url))}"
          target="_blank"
          rel="noopener noreferrer">
          Open Mod Page ↗
        </a>
      </div>
    </article>
  `).join("");

  updateDownloadCounts();
}

function renderHistory() {
  const history = getHistory();
  const container = $("historyContainer");

  if (!history.length) {
    container.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">◷</span>
        <h3>No download history</h3>
        <p>Your opened mod download pages will appear here.</p>
      </div>`;
    return;
  }

  container.innerHTML = history.map(item => `
    <article class="mod-card">
      <h3>${escapeHTML(item.title)}</h3>
      <p>${escapeHTML(item.source)}</p>

      <div class="mod-meta">
        <span class="mod-tag">
          ${escapeHTML(item.status)}
        </span>
        <span class="mod-tag">
          ${escapeHTML(new Date(item.date).toLocaleString())}
        </span>
      </div>

      <div class="mod-actions">
        <a
          href="${escapeHTML(safeURL(item.url))}"
          target="_blank"
          rel="noopener noreferrer">
          Open Mod Page ↗
        </a>
      </div>
    </article>
  `).join("");
}

function updateDownloadCounts() {
  const downloads = getDownloads();

  $("queuedCount").textContent = downloads.filter(
    item => item.status === "Queued"
  ).length;

  $("completedCount").textContent = downloads.filter(
    item => item.status === "Completed"
  ).length;

  $("failedCount").textContent = downloads.filter(
    item => item.status === "Failed"
  ).length;
}

/* THEMES */

function setupThemes() {
  const select = $("themeSelect");

  select.innerHTML = themes.map(theme => `
    <option value="${theme.value}">
      ${theme.label}
    </option>
  `).join("");

  const savedTheme = localStorage.getItem(THEME_KEY) || "blue";

  select.value = savedTheme;
  applyTheme(savedTheme);

  select.addEventListener("change", event => {
    applyTheme(event.target.value);
    toast("Theme updated!");
  });
}

function applyTheme(theme) {
  const validTheme = themes.some(
    item => item.value === theme
  ) ? theme : "blue";

  document.body.classList.remove(
    "theme-blue",
    "theme-purple",
    "theme-emerald",
    "theme-sunkiss",
    "theme-white",
    "theme-mono"
  );

  document.body.classList.add(`theme-${validTheme}`);

  $("themeSelect").value = validTheme;

  localStorage.setItem(THEME_KEY, validTheme);
}

/* OPEN ALL SAVED MODS */

$("openAllSavedButton").addEventListener("click", () => {
  const links = getSavedMods()
    .map(mod => safeURL(mod.url || mod.link))
    .filter(Boolean);

  if (!links.length) {
    toast("No saved mod links available.");
    return;
  }

  let opened = 0;

  links.forEach(url => {
    const tab = window.open(url, "_blank");

    if (tab) opened++;
  });

  toast(
    `Opened ${opened} of ${links.length} links.`
  );
});

/* EVENT LISTENERS */

$("searchForm").addEventListener("submit", event => {
  event.preventDefault();
  searchMods($("searchInput").value);
});

document.querySelectorAll(".quick-search").forEach(button => {
  button.addEventListener("click", () => {
    searchMods(button.dataset.query);
  });
});

$("searchTab").addEventListener(
  "click", () => showView("discover")
);

$("savedTab").addEventListener(
  "click", () => showView("saved")
);

$("downloadsTab").addEventListener(
  "click", () => showView("downloads")
);

$("historyTab").addEventListener(
  "click", () => showView("history")
);

$("settingsButton").addEventListener(
  "click", () => showView("settings")
);

["sourceFilter", "sortFilter", "compatibilityFilter"].forEach(id => {
  $(id).addEventListener("change", () => {
    if (currentQuery) {
      searchMods(currentQuery);
    } else {
      applyFilters();
    }
  });
});

document.addEventListener("click", event => {
  const saveButton = event.target.closest('[data-action="save"]');

  if (saveButton) {
    toggleSaved(saveButton.dataset.id);
    return;
  }

  const downloadButton = event.target.closest(
    '[data-action="download"]'
  );

  if (downloadButton) {
    const mod =
      currentMods.find(
        item => getModId(item) === downloadButton.dataset.id
      ) ||
      getSavedMods().find(
        item => getModId(item) === downloadButton.dataset.id
      );

    if (mod) addDownload(mod);
  }
});

/* API STATUS */

async function checkAPI() {
  try {
    const response = await fetch("/api/health");

    if (!response.ok) throw new Error("Offline");

    $("apiStatus").textContent = "Server online";

  } catch {
    $("apiStatus").textContent = "Server unavailable";
  }
}

/* STARTUP */

setupThemes();
renderSaved();
renderDownloads();
renderHistory();
checkAPI();
