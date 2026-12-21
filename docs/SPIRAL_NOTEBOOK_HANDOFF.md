# Day Miyoshi spiral notebook handoff
Branch-only preview: no homepage entry, deployment, production storage or permissions were changed.
Run npm ci, then npm run dev:admin and npm run dev in separate terminals.
Editor: /previews/spiral-notebook/ ; reader: /previews/spiral-notebook/?view=book .
The Astro site forwards /api/notebook to the loopback-only project service. Do not expose that local service on the Internet or reuse its localhost trust model for a cloud deployment. Connect a separately authenticated cloud storage adapter only in a verified preview first.
Without a local document the API returns {"document":null}. A first visit renders generated sample pages; these are not the user's diary. Original demo drawings, diary data, media, full-page evidence screenshots, and credentials are excluded. The design acknowledges Animorio: https://animorio.com/en/license/ .
