import type { APIRoute } from "astro";
import { loadPublicContent } from "@folio/shared/server";
export const GET: APIRoute = async () => {
  const { albums, photos } = await loadPublicContent();
  return new Response(JSON.stringify({ albums, photos }), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
};
