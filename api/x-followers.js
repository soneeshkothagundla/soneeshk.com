// Public follower count for one account. The X app token stays on the server.
const PROFILE_URL = 'https://api.x.com/2/users/by/username/soneeshkk?user.fields=public_metrics';
const REFRESH_MS = 4 * 60 * 1000; // Slightly shorter than the browser's polling interval.
let lastReading = null;
let nextCheckAt = 0;
let inFlight;

async function refresh(token) {
  try {
    const response = await fetch(PROFILE_URL, {
      headers: { Authorization: `Bearer ${token}` },
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return;

    const payload = await response.json();
    const count = payload?.data?.public_metrics?.followers_count;
    if (Number.isSafeInteger(count) && count >= 0) {
      lastReading = { count, checkedAt: new Date().toISOString() };
    }
  } catch {
    // Keep the last reading and timestamp during a timeout or upstream failure.
  } finally {
    nextCheckAt = Date.now() + REFRESH_MS;
  }
}

export async function GET() {
  const token = process.env.X_BEARER_TOKEN?.trim();
  if (token) {
    if (!inFlight && Date.now() >= nextCheckAt) {
      inFlight = refresh(token).finally(() => { inFlight = undefined; });
    }
    if (inFlight) await inFlight;
    if (lastReading) {
      const ttl = Math.max(0, Math.floor((nextCheckAt - Date.now()) / 1000));
      return Response.json(lastReading, {
        headers: { 'Cache-Control': `public, max-age=0, s-maxage=${ttl}` },
      });
    }
  }

  return Response.json({ count: null }, {
    status: 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
