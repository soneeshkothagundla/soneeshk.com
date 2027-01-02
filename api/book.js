// POST /api/book — ask for one open 10-minute slot. Nothing goes on the calendar here: the request is
// emailed to Soneesh, and /api/request creates the event if he accepts it.
import { configured, accessToken, candidateSlots, busy, overlaps, gcal, SLOT_MIN, TZ } from './_lib/gcal.js';
import { canEmail, emailSoneesh, fits, message } from './_lib/requests.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
const readable = (date) => new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
}).format(date);

export async function POST(request) {
  if (!configured() || !canEmail()) return json(503, { error: 'Requests aren’t set up yet.' });
  let data;
  try { data = await request.json(); } catch { return json(400, { error: 'Invalid request.' }); }
  if (data?.website) return json(200, { ok: true }); // honeypot

  const name = clean(data?.name, 80);
  const email = clean(data?.email, 254).toLowerCase();
  const about = clean(data?.about, 160);
  const reason = clean(data?.reason, 600);
  const start = new Date(typeof data?.start === 'string' ? data.start : NaN);
  if (!name) return json(400, { error: 'Add your name.' });
  if (!EMAIL_RE.test(email)) return json(400, { error: 'Add a valid email.' });
  if (!about) return json(400, { error: 'Say who you are.' });
  if (reason.length < 10) return json(400, { error: 'Say why you want to meet.' });
  if (!candidateSlots().some((s) => s.getTime() === start.getTime())) return json(400, { error: 'That time isn’t open.' });

  const text = message({ start: start.toISOString(), name, email, about, reason }, readable(start));
  if (!fits(text)) return json(400, { error: 'That’s a bit long. Shorten your reason.' });

  try {
    const token = await accessToken();
    const end = new Date(start.getTime() + SLOT_MIN * 60000);
    if (overlaps(start, await busy(token, start, end))) return json(409, { error: 'That time was just taken. Pick another.' });

    // One upcoming meeting per email.
    const mine = await gcal(token, `/calendars/primary/events?privateExtendedProperty=${encodeURIComponent('booker=' + email)}&timeMin=${new Date().toISOString()}&singleEvents=true&maxResults=1`);
    if (mine.items?.length) return json(409, { error: 'You already have a meeting coming up. Check your email for the invite.' });

    await emailSoneesh(text, email);
    return json(200, { ok: true, start: start.toISOString() });
  } catch (err) {
    console.error(err);
    return json(502, { error: 'Couldn’t send that right now. Try again in a minute.' });
  }
}
