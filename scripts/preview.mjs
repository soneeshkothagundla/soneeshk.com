import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GET as getXFollowers } from '../api/x-followers.js';

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const host = '127.0.0.1';
const port = Number(process.env.PREVIEW_PORT || 4173);
const concepts = {
  '/': { id: 'current', label: 'Current' },
  '/preview/byline': { id: 'byline', label: 'The Byline', number: '01', color: '#f5f0e5' },
  '/preview/atlas': { id: 'atlas', label: 'The Atlas', number: '02', color: '#101b26' },
};
const pages = { '/book': '/book.html', '/request': '/request.html', '/archive': '/archive.html', '/media': '/src/media.html', '/passport': '/passport.html' };
const updateCopy = {
  'dec 7': 'Dec 7', 'jama oncology coverage': 'JAMA Oncology coverage',
  'bsv applications open': 'BSV applications open',
  'new 15-second record': 'New 15-second record', 'new 10-word record': 'New 10-word record',
};
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif',
};
const policy = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline'", "connect-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com", "img-src 'self' data: https:",
  "form-action 'self'", "base-uri 'none'",
].join('; ');

function renderHomepage(html, path) {
  const { id, label, number, color } = concepts[path];
  const choices = Object.entries(concepts).map(([url, concept]) =>
    `<a href="${url}"${url === path ? ' aria-current="page"' : ''}>${concept.number ? `<span>${concept.number}</span> ` : ''}${concept.label}</a>`
  ).join('');
  const switcher = `<aside class="preview-switcher" aria-label="Local preview">
    <span class="preview-status"><i aria-hidden="true"></i> Local preview</span>
    <nav aria-label="Homepage concepts">${choices}</nav>
  </aside>`;
  const isDesign = id !== 'current';
  let page = html.replaceAll('\r\n', '\n')
    // Keep visits, reactions, and form submissions out of the production site.
    .replace(/var SB='https:\/\/[^']+'/, "var SB=location.origin+'/__preview-data'")
    .replace(/import\('https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/[^']+'\)/, 'Promise.reject()');
  if (!isDesign) return page;

  page = page
    .replace('</head>', `<link rel="stylesheet" href="/__preview.css">\n</head>`)
    .replace('<body>', `<body data-concept="${id}">${switcher}`);

  page = page
    .replace('<title>soneesh</title>', `<title>${label} — Soneesh Kothagundla</title>`)
    .replace('data-theme="light"', `data-theme="${id === 'atlas' ? 'dark' : 'light'}"`)
    .replace('<meta name="theme-color" content="#ffffff">', `<meta name="theme-color" content="${color}">`)
    .replace("if(localStorage.getItem('theme')==='dark'){r.dataset.theme='dark';document.querySelector('meta[name=\"theme-color\"]').content='#323437'}",
      `if(localStorage.getItem('preview-theme-${id}'))r.dataset.theme=localStorage.getItem('preview-theme-${id}');`)
    .replace("localStorage.setItem('theme',n)", `localStorage.setItem('preview-theme-${id}',n)`)
    .replace('href="/__preview.css">', `href="/__preview.css">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&amp;family=Newsreader:opsz,wght@6..72,600&amp;display=swap" rel="stylesheet">`)
    .replace('<span class="wordmark">so niche</span>', '<span class="wordmark"><span aria-hidden="true" class="preview-mark"></span>so niche<span aria-hidden="true" class="wordmark-period">.</span></span>')
    .replace('<button id="t"', '<div class="edition"><span>Personal site</span><button id="t"')
    .replace('        </button>\n    </header>', '        </button></div>\n    </header>')
    .replace('hi, i’m </span><span class="name">soneesh kothagundla.</span></h1>',
      `Hi, I’m </span><span class="name">Soneesh <span class="surname">Kothagundla</span></span></h1>
        <p class="preview-dek">${id === 'byline'
          ? 'I build companies, invest early, and write about what I’m learning.'
          : 'I build and back early-stage companies. This is where I keep track of the work, the writing, and the places in between.'}</p>`)
    .replace('<h2 class="building-label"', '<div class="preview-work"><h2 class="building-label"')
    .replace('        </nav>\n      </div>\n      <div class="hero-links">', '        </nav></div>\n      </div>\n      <div class="hero-links">')
    .replace('<nav class="site-index"', '<span class="preview-kicker" aria-hidden="true">Explore</span><nav class="site-index"')
    .replace('aria-labelledby="passport-link">', `aria-labelledby="passport-link">
        <div class="map-heading"><span class="preview-kicker">Travel log</span><strong>${id === 'atlas' ? 'The places in between' : 'Places I’ve been'}</strong></div>`)
    .replace('<h2 id="updates-title">updates</h2>', `<h2 id="updates-title">${id === 'atlas' ? 'Recent updates' : 'Recent notes'}</h2>`)
    .replaceAll(/\b(dec 7|jama oncology coverage|bsv applications open|new 15-second record|new 10-word record)\b/g,
      (text) => updateCopy[text])
    .replace('</main>', `<footer class="preview-footer"><span>Soneesh Kothagundla</span><a href="#intro">Back to top ↑</a></footer></main>`);
  return page;
}

function send(res, status, body, type = 'text/plain; charset=utf-8', headers = {}) {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    'Content-Security-Policy': policy,
    ...headers,
  });
  res.end(res.req.method === 'HEAD' ? undefined : body);
}

// Pretend meeting requests: the form and the accept page work here, but no email or calendar is touched.
let pretend = { start: '2027-01-08T21:00:00.000Z', name: 'Sample Person', email: 'sample@example.com', about: 'student, just an example', reason: 'this is a made-up request so you can see the page.', state: 'open' };
async function pretendRequest(req, path) {
  let text = '';
  for await (const chunk of req) if ((text += chunk).length > 20000) return { error: 'Too long.' };
  const { start, name, email, about, reason, accept } = JSON.parse(text);
  if (path === '/api/book') {
    pretend = { start, name, email, about, reason, state: 'open' };
    return { ok: true, start };
  }
  if (accept) pretend = { ...pretend, state: 'accepted', url: 'https://soneeshk.com/meet/preview-only' };
  return pretend;
}

const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, `http://${host}:${port}`).pathname;
    if (path === '/__preview-data/rest/v1/rpc/visit') return send(res, 200, '{}', types['.json']);
    if (path === '/__preview-data/rest/v1/rpc/poll_results' || path === '/__preview-data/rest/v1/site_reactions') {
      return send(res, 200, '[]', types['.json']);
    }
    if (req.method === 'POST' && (path === '/api/book' || path === '/api/request')) {
      return send(res, 200, JSON.stringify(await pretendRequest(req, path)), types['.json']);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Writes are disabled in this preview.');
    if (path === '/api/x-followers') {
      const response = await getXFollowers();
      return send(res, response.status, await response.text(), types['.json']);
    }
    // Real open times, read-only.
    if (path === '/api/slots') {
      const response = await fetch('https://soneeshk.com/api/slots');
      return send(res, response.status, await response.text(), types['.json']);
    }
    if (['/api/status', '/api/sleep', '/api/steps'].includes(path)) return send(res, 200, '{}', types['.json']);
    if (Object.hasOwn(concepts, path) || path === '/index.html') {
      const html = await readFile(resolve(root, 'index.html'), 'utf8');
      return send(res, 200, renderHomepage(html, path === '/index.html' ? '/' : path), types['.html']);
    }
    const asset = path === '/__preview.css' ? '/scripts/preview.css' : pages[path] || path;
    const allowed = /^\/(?:src|img)\/[\w./-]+$|^\/(?:archive(?:-data\.json|\.html)|passport\.html|book\.html|request\.html|privacy\.html|og\.png|book\.js|request\.js)$/;
    if (path !== '/__preview.css' && !allowed.test(asset)) return send(res, 404, 'Not found.');
    const type = types[extname(asset)];
    if (!type) return send(res, 404, 'Not found.');
    const file = await realpath(resolve(root, `.${asset}`));
    if (!file.startsWith(`${root}${sep}`)) return send(res, 404, 'Not found.');
    return send(res, 200, await readFile(file), type);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return send(res, 404, 'Not found.');
    console.error(error);
    return send(res, 500, 'Could not load preview.');
  }
});

server.listen(port, host, () => console.log(`Homepage previews: http://localhost:${port}/`));
