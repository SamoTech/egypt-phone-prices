import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const adminToken = process.env.ADMIN_TOKEN;
  const backendUrl =
    process.env.BACKEND_URL ??
    process.env.BACKEND_INTERNAL_URL ??
    process.env.NEXT_PUBLIC_API_URL;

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
    const res = await fetch(`${backendUrl.replace(/\/$/, '')}/admin/trigger-scrape`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      const body = await res.text();
      console.error('[cron/scrape] Backend error:', res.status, body);
      return Response.json({ error: body }, { status: 502 });
    }

    const data = await res.json();
    return Response.json({ ok: true, ...data });
  } catch (err) {
    console.error('[cron/scrape] Fetch failed:', err);
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
