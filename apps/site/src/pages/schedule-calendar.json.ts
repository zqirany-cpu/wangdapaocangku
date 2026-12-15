import type { APIRoute } from 'astro';
import { loadPublicContent } from '@folio/shared/server';

export const GET: APIRoute = async () => {
  const data = await loadPublicContent();
  return new Response(JSON.stringify({ schedule: data.schedule, startMonth: data.experience.schedule.startMonth }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
};
