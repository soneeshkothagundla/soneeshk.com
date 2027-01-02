import assert from 'node:assert/strict';
import { test } from 'node:test';

Object.assign(process.env, {
  GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'test-secret', GCAL_REFRESH_TOKEN: 'refresh', SUPABASE_ANON_KEY: 'anon',
});
const { POST: ask } = await import('../api/book.js');
const { POST: answer } = await import('../api/request.js');
const { candidateSlots } = await import('../api/_lib/gcal.js');

const post = async (handler, body) => {
  const r = await handler(new Request('https://soneeshk.com/', { method: 'POST', body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};

// A stand-in for Google Calendar and the message table.
function world(t) {
  const w = { events: [], messages: [], busy: [], usedIds: new Set() };
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    const u = new URL(url), body = init.method === 'POST' && u.hostname !== 'oauth2.googleapis.com' ? JSON.parse(init.body) : null;
    if (u.hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'token' });
    if (u.pathname.endsWith('/site_messages')) { w.messages.push(body); return new Response(null, { status: 201 }); }
    if (u.pathname.endsWith('/calendarList')) return Response.json({ items: [{ id: 'me', primary: true }] });
    if (u.pathname.endsWith('/freeBusy')) {
      const mine = w.events.map((e) => ({ start: e.start.dateTime, end: e.end.dateTime }));
      return Response.json({ calendars: { me: { busy: [...w.busy, ...mine] } } });
    }
    if (u.pathname.endsWith('/events') && !body) {
      const [key, value] = u.searchParams.get('privateExtendedProperty').split('=');
      return Response.json({ items: w.events.filter((e) => e.extendedProperties.private[key] === value) });
    }
    if (u.pathname.endsWith('/events')) {
      if (w.usedIds.has(body.id)) return new Response('duplicate', { status: 409 });
      if (body.id) w.usedIds.add(body.id);
      w.events.push(body);
      w.invited = u.searchParams.get('sendUpdates');
      return Response.json(body);
    }
    throw new Error(`unexpected fetch ${url}`);
  });
  return w;
}
const form = (over) => ({ start: candidateSlots()[3].toISOString(), name: 'Ada', email: 'Ada@example.com', about: 'student at MIT', reason: 'I want to talk about research.', ...over });
const linkIn = (w) => /\/request#(\S+)/.exec(w.messages.at(-1).body)[1];

test('a request only emails Soneesh, and accepting it creates one event', async (t) => {
  const w = world(t);
  const sent = await post(ask, form());
  assert.equal(sent.status, 200);
  assert.deepEqual(Object.keys(sent.body).sort(), ['ok', 'start'], 'the private link never goes back to the visitor');
  assert.equal(w.events.length, 0);
  assert.equal(w.messages[0].email, 'ada@example.com');
  assert.match(w.messages[0].body, /I want to talk about research\./);

  const token = linkIn(w);
  const opened = await post(answer, { token });
  assert.equal(opened.body.state, 'open');
  assert.equal(opened.body.reason, 'I want to talk about research.');
  assert.equal(w.events.length, 0, 'opening the link accepts nothing');

  const accepted = await post(answer, { token, accept: true });
  assert.equal(accepted.body.state, 'accepted');
  assert.equal(w.events.length, 1);
  assert.equal(w.events[0].attendees[0].email, 'ada@example.com');
  assert.equal(w.invited, 'all');

  const again = await post(answer, { token, accept: true });
  assert.equal(again.body.state, 'accepted');
  assert.equal(again.body.url, accepted.body.url);
  assert.equal(w.events.length, 1);
  assert.equal((await post(ask, form({ start: candidateSlots()[5].toISOString() }))).status, 409, 'one upcoming meeting per email');
});

test('details are required and bots are dropped', async (t) => {
  const w = world(t);
  for (const bad of [{ name: '' }, { email: 'nope' }, { about: ' ' }, { reason: 'hi' }, { start: '2020-01-01T00:00:00Z' }]) {
    assert.equal((await post(ask, form(bad))).status, 400);
  }
  assert.equal((await post(ask, form({ website: 'spam' }))).status, 200);
  assert.equal(w.messages.length, 0);
});

test('changed links and taken times are refused', async (t) => {
  const w = world(t);
  const start = candidateSlots()[3];
  await post(ask, form());
  const token = linkIn(w);
  const flipped = (token[0] === 'a' ? 'b' : 'a') + token.slice(1);
  for (const bad of [flipped, token.slice(0, -1), 'sample', '', null]) {
    assert.equal((await post(answer, { token: bad, accept: true })).status, 400);
  }
  w.busy.push({ start: start.toISOString(), end: new Date(start.getTime() + 600000).toISOString() });
  assert.equal((await post(answer, { token, accept: true })).body.state, 'taken');
  assert.equal((await post(ask, form())).status, 409);
  assert.equal(w.events.length, 0);
});

test('a slot whose old meeting was deleted can be accepted, and passed times cannot', async (t) => {
  const w = world(t);
  const start = candidateSlots()[3];
  w.usedIds.add('sk' + Math.floor(start.getTime() / 60000).toString(32));
  await post(ask, form());
  const token = linkIn(w);
  t.mock.timers.enable({ apis: ['Date'], now: start.getTime() + 1000 });
  assert.equal((await post(answer, { token, accept: true })).body.state, 'past');
  t.mock.timers.reset();
  assert.equal((await post(answer, { token, accept: true })).body.state, 'accepted');
  assert.equal(w.events.length, 1);
});

test('the longest request still fits in one message', async (t) => {
  const w = world(t);
  const noise = (n) => Array.from({ length: n }, (_, i) => String.fromCharCode(33 + ((i * i * 7 + i * 31) % 90))).join('');
  const sent = await post(ask, form({ name: noise(80), about: noise(160), reason: noise(600) }));
  assert.equal(sent.status, 200);
  assert.ok(w.messages[0].body.length <= 4000);
  assert.equal((await post(answer, { token: linkIn(w) })).body.reason, noise(600).trim());
});
