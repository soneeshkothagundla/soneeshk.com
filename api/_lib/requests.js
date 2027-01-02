// Meeting requests. A request isn't stored anywhere we'd have to read back: everything in it is packed
// into a signed link that only ever goes to Soneesh's email, so only he can accept it.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

const SITE = 'https://soneeshk.com';
const MESSAGES = 'https://rciyqllvmbgjmgllezwg.supabase.co/rest/v1/site_messages';
const MAX_MESSAGE = 4000;

export const canEmail = () => Boolean(process.env.SUPABASE_ANON_KEY);

const sign = (packed) => createHmac('sha256', process.env.GOOGLE_CLIENT_SECRET).update(`meeting-request-v1\n${packed}`).digest('hex');

// The hex signature goes last so email apps never trim a trailing "-" or "_" off the link.
export function pack({ start, name, email, about, reason }) {
  const packed = deflateRawSync(JSON.stringify([start, name, email, about, reason])).toString('base64url');
  return `${packed}.${sign(packed)}`;
}

// The request inside a link, or null if the link wasn't made by us.
export function unpack(token) {
  const [, packed, sig] = /^([\w-]{1,4000})\.([0-9a-f]{64})$/.exec(typeof token === 'string' ? token : '') || [];
  if (!packed || !timingSafeEqual(Buffer.from(sig), Buffer.from(sign(packed)))) return null;
  const [start, name, email, about, reason] = JSON.parse(inflateRawSync(Buffer.from(packed, 'base64url'), { maxOutputLength: 16384 }));
  return { id: sig.slice(0, 32), start: new Date(start), name, email, about, reason };
}

export function message(request, when) {
  return [
    `Meeting request from ${request.name}`, when, '',
    `Who: ${request.about}`, `Why: ${request.reason}`, '',
    'Accept or pass:', `${SITE}/request#${pack(request)}`, '',
    'Nothing is on your calendar unless you accept.',
  ].join('\n');
}

export const fits = (text) => text.length <= MAX_MESSAGE;

// Same route as "text back": a new site_messages row is emailed to Soneesh, with reply-to set to the sender.
export async function emailSoneesh(body, email) {
  const key = process.env.SUPABASE_ANON_KEY;
  const r = await fetch(MESSAGES, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}`, Prefer: 'return=minimal' },
    body: JSON.stringify({ body, email, user_agent: 'meeting request' }),
  });
  if (!r.ok) throw new Error(`message ${r.status}: ${await r.text()}`);
}
