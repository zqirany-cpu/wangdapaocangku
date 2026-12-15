import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import type { APIRoute, GetStaticPaths } from "astro";
import { collectPublicMedia, loadPublicContent, resolveMediaFile } from "@folio/shared/server";

export const getStaticPaths = (async () => {
  const data = await loadPublicContent();
  return collectPublicMedia(data).map(file => ({ params: { file } }));
}) satisfies GetStaticPaths;

const mediaTypes: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
  ".avif": "image/avif", ".gif": "image/gif", ".wav": "audio/wav", ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg", ".m4a": "audio/mp4"
};

export const GET: APIRoute = async ({ params, request }) => {
  const file = params.file;
  if (!file || (import.meta.env.DEV && !collectPublicMedia(await loadPublicContent()).includes(file))) {
    return new Response(null, { status: 404 });
  }
  const bytes = await readFile(await resolveMediaFile(file));
  const headers = new Headers({ "Content-Type": mediaTypes[extname(file).toLowerCase()] ?? "application/octet-stream",
    "Content-Length": String(bytes.length), "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff" });
  const range = import.meta.env.DEV ? request.headers.get("Range") : null;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    const suffix = match && !match[1] && match[2] ? Number(match[2]) : null;
    const start = suffix !== null ? Math.max(0, bytes.length - suffix) : match?.[1] ? Number(match[1]) : -1;
    const end = suffix !== null || !match?.[2] ? bytes.length - 1 : Math.min(Number(match[2]), bytes.length - 1);
    if (!match || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= bytes.length || end < start || suffix === 0) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${bytes.length}`, "Accept-Ranges": "bytes" } });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${bytes.length}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(request.method === "HEAD" ? null : new Uint8Array(bytes.subarray(start, end + 1)), { status: 206, headers });
  }
  return new Response(request.method === "HEAD" ? null : new Uint8Array(bytes), { headers });
};
export const HEAD = GET;
