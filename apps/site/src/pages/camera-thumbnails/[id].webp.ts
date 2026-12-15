import { readFile } from "node:fs/promises";
import sharp from "sharp";
import type { APIRoute, GetStaticPaths } from "astro";
import { loadPublicContent, resolveMediaFile } from "@folio/shared/server";
export const getStaticPaths = (async () => {
  const { photos } = await loadPublicContent();
  return photos.map(photo => ({ params: { id: photo.id } }));
}) satisfies GetStaticPaths;
export const GET: APIRoute = async ({ params }) => {
  const { photos } = await loadPublicContent();
  const photo = photos.find(photo => photo.id === params.id);
  if (!photo) return new Response(null, { status: 404 });
  const input = await readFile(await resolveMediaFile(photo.image));
  const bytes = await sharp(input).rotate().resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "image/webp", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" } });
};
