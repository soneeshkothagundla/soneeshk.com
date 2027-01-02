// POST /api/request — what Soneesh's private link talks to. { token } returns the request and whether the
// time is still free; { token, accept: true } puts it on his calendar with a private soneeshk.com/meet room
// and has Google email the invite. Opening the link never accepts anything by itself.
import { randomBytes } from 'node:crypto';
import { configured, accessToken, busy, overlaps, gcal, SLOT_MIN, TZ } from './_lib/gcal.js';
import { unpack } from './_lib/requests.js';

const EVENTS = '/calendars/primary/events';
const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

// Calendar event ids must be base32hex (0-9a-v). One per slot, so a double tap can't create two events.
const eventId = (start) => 'sk' + Math.floor(start.getTime() / 60000).toString(32);

async function stateOf(token, request, end) {
  const made = await gcal(token, `${EVENTS}?privateExtendedProperty=${encodeURIComponent('request=' + request.id)}&maxResults=1`);
  if (made.items?.length) return { state: 'accepted', url: made.items[0].location };
  if (request.start.getTime() <= Date.now()) return { state: 'past' };
  return { state: overlaps(request.start, await busy(token, request.start, end)) ? 'taken' : 'open' };
}

export async function POST(req) {
  if (!configured()) return json(503, { error: 'Requests aren’t set up yet.' });
  let data;
  try { data = await req.json(); } catch { return json(400, { error: 'Invalid request.' }); }
  const request = unpack(data?.token);
  if (!request) return json(400, { error: 'This link isn’t valid. Open it again from the email.' });

  const { id, start, name, email, about, reason } = request;
  const end = new Date(start.getTime() + SLOT_MIN * 60000);
  const reply = (now) => json(200, { start: start.toISOString(), name, email, about, reason, ...now });

  try {
    const token = await accessToken();
    const now = await stateOf(token, request, end);
    if (data.accept !== true || now.state !== 'open') return reply(now);

    const room = randomBytes(12).toString('base64url');
    const url = `https://soneeshk.com/meet/${room}`;
    const event = {
      summary: `Soneesh × ${name}`,
      location: url,
      description: `Join: ${url}\n\n${name}: ${about}\n\nWhy: ${reason}\n\nRequested via soneeshk.com`,
      start: { dateTime: start.toISOString(), timeZone: TZ },
      end: { dateTime: end.toISOString(), timeZone: TZ },
      attendees: [{ email, displayName: name }],
      extendedProperties: { private: { booker: email, room, request: id } },
      reminders: { useDefault: true },
    };
    const insert = (body) => gcal(token, `${EVENTS}?sendUpdates=all`, { method: 'POST', body: JSON.stringify(body) });
    try {
      await insert({ ...event, id: eventId(start) });
    } catch (err) {
      if (err.status !== 409) throw err;
      // Id already used: a double tap, someone else's meeting, or an old one that was deleted.
      const again = await stateOf(token, request, end);
      if (again.state !== 'open') return reply(again);
      await insert(event);
    }
    return reply({ state: 'accepted', url });
  } catch (err) {
    console.error(err);
    return json(502, { error: 'Couldn’t reach your calendar. Try again in a minute.' });
  }
}
