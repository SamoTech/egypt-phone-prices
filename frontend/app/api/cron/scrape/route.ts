import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const adminToken = process.env.ADMIN_TOKEN;
  const backendUrl =
    process.env.BACKEND_INTERNAL_URL ?? process.env.BACKEND_URL;

  // Never accept the literal "Bearer undefined" or use a localhost fallback in production.
  if (!cronSecret || request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return new Response('Unauthorized', { status: 401 });
  }
  if (!adminToken || !backendUrl) {
    return Response.json(
      { error: 'Cron is not configured: ADMIN_TOKEN and backend URL are required' },
      { status: 500 },
    );
  }

  try {
    const target = new URL(backendUrl.replace(/\/$/, '') + '/admin/trigger-scrape');
    if (target.origin === new URL(request.url).origin || target.protocol !== 'https:') {
      return Response.json({ error: 'A separate HTTPS scraper backend is required' }, { status: 503 });
    }
    const res = await fetch(target, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      return Response.json({ error: 'Price refresh failed', upstreamStatus: res.status }, { status: 502 });
    }
    const data = await res.json();
    if (data?.queued !== true) {
      return Response.json({ error: 'Price refresh was not queued' }, { status: 502 });
    }
    return Response.json({ ok: true, queued: true });
  } catch {
    return Response.json({ error: 'Price refresh backend unavailable' }, { status: 502 });
  }
}
