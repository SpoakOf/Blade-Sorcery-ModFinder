# Blade & Sorcery ModFinder

A web app for discovering Blade & Sorcery PCVR (Steam) mods across Nexus Mods and Mod.io.

## Project status

This is the Step 2 foundation. The UI, live provider integrations, relevance ranking, and compatibility verification will be implemented in later steps.

## Requirements

- Node.js 20 or newer
- npm
- GitHub account
- Nexus Mods API access, when the Nexus integration is added
- Mod.io API access, when the Mod.io integration is added

## Run locally

1. Download or clone this repository.
2. Open a terminal in the project folder.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Copy `.env.example` to `.env`.
5. Start the development server:

   ```bash
   npm run dev
   ```

6. Open http://localhost:3000

The starter API health check is available at http://localhost:3000/api/health.

## Environment variables

| Variable | Purpose |
|---|---|
| `PORT` | Local server port |
| `NEXUS_API_KEY` | Private Nexus API credential (added in the integration step) |
| `MODIO_API_KEY` | Private Mod.io API credential (added in the integration step) |
| `TARGET_GAME_VERSION` | Current verified target PCVR Steam version |

Never put API keys in frontend JavaScript or commit `.env` to GitHub.

## Planned features

- Search Nexus Mods and Mod.io
- Natural-language / hybrid keyword search
- Relevance ranking and deduplication
- PCVR Steam compatibility checks with explicit confidence labels
- Frosted grey-blue default theme
- Purple Galaxy and Black & White themes
- Saved mods, collections, and search history
- Open all saved mod pages, with popup-blocker fallback
- API and system status page

## Compatibility policy

A mod is not considered compatible merely because it appears in search results. The app will distinguish:
- **Verified compatible** — reliable metadata confirms the target version/platform.
- **Unverified** — evidence is missing or ambiguous.
- **Incompatible** — metadata explicitly indicates a different platform or game version.

The target version must be checked against official/current game information before release and updated as the game changes.
