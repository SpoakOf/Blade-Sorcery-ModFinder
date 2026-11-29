# Architecture

## Request flow

Browser UI -> Express backend -> provider adapters -> normalized mod records -> compatibility assessment -> relevance ranking -> browser UI.

## Planned backend modules

- `server/providers/nexus.js`: Nexus Mods API adapter.
- `server/providers/modio.js`: Mod.io API adapter.
- `server/search/interpret.js`: expands a natural-language query into search concepts.
- `server/search/rank.js`: scores title, description, tags, and metadata relevance.
- `server/compatibility/check.js`: evaluates PCVR platform and game-version evidence.
- `server/storage/`: persistence abstraction for saved mods and collections.

## Planned frontend modules

- Search and result cards
- Saved Mods and collections
- Bulk-open action with popup-blocker handling
- Settings and theme persistence
- System status and provider diagnostics

## Normalized mod record (planned)

```js
{
  id: "provider-specific-id",
  provider: "nexus" | "modio",
  title: "Mod title",
  description: "Short description",
  pageUrl: "https://...",
  imageUrl: null,
  tags: [],
  gameVersionEvidence: [],
  platformEvidence: [],
  compatibility: "verified" | "unverified" | "incompatible",
  relevanceScore: 0
}
```
