
const $ = (id) => document.getElementById(id);

const STORAGE_KEY = "modfinder_saved_mods";
const THEME_KEY = "modfinder_theme";

let currentMods = [];
let currentQuery = "";

function getSavedMods() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveSavedMods(mods) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(mods));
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
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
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
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function getModId(mod) {
  return String(mod.id || mod.url || mod.link || mod.title || "");
}

function isSaved(mod) {
  return getSavedMods().some(item => getModId(item) === getModId(mod));
}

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
    const title = escapeHTML(mod.title || mod.name || "Untitled mod");
    const description = escapeHTML(
      mod.description || "No description provided."
    );
    const source = escapeHTML(mod.source || "Unknown source");
    const compatibility = String(mod.compatibility || "unverified").toLowerCase();
    const compatibleLabel = compatibility === "verified"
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
          <span class="mod-tag">${escapeHTML(compatibleLabel)}</span>
          ${mod.downloads != null
            ? `<span class="mod-tag">${escapeHTML(mod.downloads)} downloads</span>`
            : ""}
        </div>
        <div class="mod-actions">
          <button type="button" data-action="save" data-id="${escapeHTML(getModId(mod))}">
            ${saved ? "★ Saved" : "☆ Save"}
          </button>
          ${url
            ? `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">View mod ↗</a>`
            : `<span class="mod-tag">Link unavailable</span>`}
        </div>
      </article>`;
  }).join("");
}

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
      String(mod.compatibility || "unverified").toLowerCase() === compatibility
    );
  }

  if (sort === "popular") {
    filtered.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
  } else if (sort === "newest") {
    filtered.sort((a, b) =>
      new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)
    );
  }

  renderMods(filtered, $("resultsContainer"));
  $("resultsCount").textContent =
    `${filtered.length} result${filtered.length === 1 ? "" : "s"}`;
}

  if (sort === "popular") {
    filtered.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
  } else if (sort === "newest") {
    filtered.sort((a, b) =>
      new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)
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
      throw new Error(data.error || data.message ||
        "The search service is not connected yet.");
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
        <h3>Search isn't connected yet</h3>
        <p>${escapeHTML(error.message)}</p>
        <p>We're building the Nexus Mods and Mod.io connections next.</p>
      </div>`;
  } finally {
    $("searchButton").disabled = false;
    $("searchButton").textContent = "Search";
  }
}

function renderSaved() {
  const saved = getSavedMods();
  $("savedCount").textContent =
    `${saved.length} saved mod${saved.length === 1 ? "" : "s"}`;

  renderMods(saved, $("savedContainer"), true);
}

function toggleSaved(id) {
  const saved = getSavedMods();
  const mod = currentMods.find(item => getModId(item) === id);

  if (!mod) return;

  const index = saved.findIndex(item => getModId(item) === id);

  if (index >= 0) {
    saved.splice(index, 1);
    toast("Removed from saved mods.");
  } else {
    saved.push(mod);
    toast("Mod saved!");
  }

  saveSavedMods(saved);
  applyFilters();
  renderSaved();
}

function showView(view) {
  $("discoverView").classList.toggle("hidden", view !== "discover");
  $("filterSection").classList.toggle("hidden", view !== "discover");
  $("savedView").classList.toggle("hidden", view !== "saved");
  $("settingsView").classList.toggle("hidden", view !== "settings");

  $("searchTab").classList.toggle("active", view === "discover");
  $("savedTab").classList.toggle("active", view === "saved");

  if (view === "saved") renderSaved();
}

$("searchForm").addEventListener("submit", event => {
  event.preventDefault();
  searchMods($("searchInput").value);
});

document.querySelectorAll(".quick-search").forEach(button => {
  button.addEventListener("click", () => {
    searchMods(button.dataset.query);
  });
});

$("searchTab").addEventListener("click", () => showView("discover"));
$("savedTab").addEventListener("click", () => showView("saved"));
$("settingsButton").addEventListener("click", () => showView("settings"));

["sourceFilter", "sortFilter", "compatibilityFilter"].forEach(id => {
  $(id).addEventListener("change", () => {
    if (currentQuery) searchMods(currentQuery);
    else applyFilters();
  });
});

document.addEventListener("click", event => {
  const button = event.target.closest('[data-action="save"]');
  if (!button) return;

  toggleSaved(button.dataset.id);
});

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

  if (opened < links.length) {
    toast(`Opened ${opened} of ${links.length}. Your browser may have blocked some tabs.`);
  } else {
    toast(`Opened ${opened} saved mod links.`);
  }
});

$("themeSelect").addEventListener("change", event => {
  const theme = event.target.value;
  document.body.classList.remove("theme-purple", "theme-mono");

  if (theme === "purple") document.body.classList.add("theme-purple");
  if (theme === "mono") document.body.classList.add("theme-mono");

  localStorage.setItem(THEME_KEY, theme);
  toast("Theme updated!");
});

function loadTheme() {
  const theme = localStorage.getItem(THEME_KEY) || "blue";
  $("themeSelect").value = theme;

  if (theme === "purple") document.body.classList.add("theme-purple");
  if (theme === "mono") document.body.classList.add("theme-mono");
}

async function checkAPI() {
  try {
    const response = await fetch("/api/health");
    if (!response.ok) throw new Error("Offline");

    $("apiStatus").textContent = "Server online";
  } catch {
    $("apiStatus").textContent = "Server unavailable";
  }
}

loadTheme();
renderSaved();
checkAPI();
