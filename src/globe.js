// A dotted globe with every logged route on it. Drag to spin, point at a city for its name.
import { cities, routes } from './travel.js';

const canvas = document.querySelector('[data-globe]');
const label = document.querySelector('[data-globe-label]');
const RAD = Math.PI / 180;
const INTRO = 6000;
const CRUISE = 0.005; // degrees per millisecond: one full turn every 72 seconds
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const vector = (lon, lat) => [
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
  Math.cos(lat * RAD) * Math.cos(lon * RAD),
];

// Paint the countries onto a small flat map, then keep the evenly spaced points that land on them.
function landDots(atlas, visited) {
  const W = 1440, H = 720;
  const flat = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
  const { scale, translate } = atlas.transform;
  const arcs = atlas.arcs.map(arc => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]);
  });
  const paint = (polygon, color) => {
    flat.fillStyle = color;
    flat.beginPath();
    for (const ring of polygon) {
      let last;
      const points = ring.flatMap(id => (id < 0 ? [...arcs[~id]].reverse() : arcs[id])).map(([lon, lat]) => {
        if (last !== undefined) lon += 360 * Math.round((last - lon) / 360);
        last = lon;
        return [lon, lat];
      });
      for (const turn of [-360, 0, 360]) {
        points.forEach(([lon, lat], i) =>
          flat[i ? 'lineTo' : 'moveTo']((lon + turn + 180) * W / 360, (90 - lat) * H / 180));
        flat.closePath();
      }
    }
    flat.fill('evenodd');
  };
  for (const country of atlas.objects.countries.geometries) {
    if (country.id === '010') continue; // Antarctica
    for (const polygon of country.type === 'MultiPolygon' ? country.arcs : [country.arcs]) {
      const first = polygon[0][0];
      const lon = arcs[first < 0 ? ~first : first][0][0];
      // The atlas files French Guiana under France.
      const been = visited.has(country.id) && !(country.id === '250' && lon < -20);
      paint(polygon, been ? '#f00' : '#00f');
    }
  }
  const pixels = flat.getImageData(0, 0, W, H).data;
  const land = [], been = [], total = 15000;
  for (let i = 0; i < total; i++) {
    const y = 1 - (i + 0.5) * 2 / total;
    const lat = Math.asin(y) / RAD;
    const lon = (i * 137.50776405) % 360 - 180;
    const at = (Math.min(H - 1, (90 - lat) * H / 180 | 0) * W + Math.min(W - 1, (lon + 180) * W / 360 | 0)) * 4;
    if (pixels[at + 3] < 128) continue;
    (pixels[at] > 127 ? been : land).push(vector(lon, lat));
  }
  return { land, been };
}

function routePath([from, to]) {
  const a = vector(cities[from][2], cities[from][3]), b = vector(cities[to][2], cities[to][3]);
  const angle = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const steps = Math.max(12, Math.ceil(angle * 40));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, p = Math.sin((1 - t) * angle) / Math.sin(angle), q = Math.sin(t * angle) / Math.sin(angle);
    const lift = 1 + Math.sin(t * Math.PI) * angle * 0.1;
    return a.map((v, k) => (v * p + b[k] * q) * lift);
  });
}

async function start() {
  const response = await fetch('/img/countries-110m.json');
  if (!response.ok) return;
  const visited = new Set(['840', '276', '208', '250', '578', '826', '356', '784']);
  const { land, been } = landDots(await response.json(), visited);
  const paths = routes.map(routePath);
  const stops = Object.values(cities).map(([name, , lon, lat]) => ({ name, at: vector(lon, lat) }));
  stops.push({ name: 'Bahrain', at: vector(50.55, 26.06) });

  const ctx = canvas.getContext('2d');
  let size = 0, colors, frame = 0, began = 0, last = 0, clock = 0;
  let lon = -100, lat = 24, spin = 0, cruise = 0, idle = 0, drag = null, pointer = null;

  const theme = () => {
    const style = getComputedStyle(document.documentElement);
    colors = { ink: style.getPropertyValue('--fg'), bg: style.getPropertyValue('--bg') };
  };
  const resize = () => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    size = canvas.clientWidth;
    canvas.width = canvas.height = Math.round(size * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  function draw(intro) {
    const R = size * 0.45, c = size / 2;
    const sl = Math.sin(lon * RAD), cl = Math.cos(lon * RAD), st = Math.sin(lat * RAD), ct = Math.cos(lat * RAD);
    const turn = ([x, y, z]) => {
      const x1 = x * cl - z * sl, z1 = x * sl + z * cl;
      return [x1, y * ct - z1 * st, y * st + z1 * ct];
    };
    ctx.clearRect(0, 0, size, size);

    // A thin edge, so it reads as a globe even where there is only ocean.
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.arc(c, c, R, 0, 7); ctx.stroke();

    // Dots thin out and fade toward the edge, which is what makes it read as round.
    const dots = (points, color, strength, scale) => {
      ctx.fillStyle = color;
      const bands = [[], [], [], []];
      for (const p of points) {
        const [x, y, z] = turn(p);
        if (z > 0.02) bands[Math.min(3, z * 4 | 0)].push(x, y);
      }
      bands.forEach((band, i) => {
        ctx.globalAlpha = strength * [0.3, 0.55, 0.8, 1][i];
        const r = R * scale * [0.6, 0.8, 0.95, 1][i];
        ctx.beginPath();
        for (let k = 0; k < band.length; k += 2) {
          const x = c + band[k] * R, y = c - band[k + 1] * R;
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, 7);
        }
        ctx.fill();
      });
    };
    dots(land, colors.ink, 0.2, 0.0042);
    dots(been, colors.ink, 0.62, 0.0048);

    // Routes draw themselves in the order they were flown.
    const visible = ([, , z]) => z > 0;
    ctx.strokeStyle = colors.ink;
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.28;
    const span = 0.22;
    paths.forEach((path, i) => {
      const from = i / paths.length * (1 - span);
      const done = Math.min(1, Math.max(0, (intro - from) / span));
      const end = Math.floor(done * (path.length - 1));
      ctx.beginPath();
      let pen = false;
      for (let k = 0; k <= end && done; k++) {
        const p = turn(path[k]);
        if (!visible(p)) { pen = false; continue; }
        ctx[pen ? 'lineTo' : 'moveTo'](c + p[0] * R, c - p[1] * R);
        pen = true;
      }
      ctx.stroke();
    });

    let near = null, best = 18;
    ctx.globalAlpha = Math.min(1, intro * 3);
    for (const stop of stops) {
      const [x, y, z] = turn(stop.at);
      if (z < 0.05) continue;
      const px = c + x * R, py = c - y * R;
      ctx.fillStyle = colors.bg;
      ctx.beginPath(); ctx.arc(px, py, R * 0.013, 0, 7); ctx.fill();
      ctx.fillStyle = colors.ink;
      ctx.beginPath(); ctx.arc(px, py, R * 0.0075, 0, 7); ctx.fill();
      if (pointer && !drag) {
        const distance = Math.hypot(px - pointer[0], py - pointer[1]);
        if (distance < best) { best = distance; near = [stop.name, px, py]; }
      }
    }
    ctx.globalAlpha = 1;
    label.hidden = !near;
    if (near) {
      label.textContent = near[0];
      label.style.transform = `translate(${near[1]}px,${near[2]}px) translate(-50%,-170%)`;
    }
  }

  function tick(now) {
    began ||= now;
    const step = Math.min(50, now - (last || now));
    last = now;
    clock += step;
    const intro = Math.min(1, (now - began) / INTRO);
    if (!drag) {
      idle += step;
      lon += spin * step;
      spin *= Math.pow(0.996, step);
      // Open on the US, follow the trips east to India, then keep turning at one slow, steady speed.
      if (intro < 1) {
        const target = -100 + (1 - Math.pow(1 - intro, 2.4)) * 168;
        lon += (((target - lon) % 360 + 540) % 360 - 180) * Math.min(1, step * 0.006);
      }
      cruise += ((intro > 0.7 ? CRUISE : 0) - cruise) * Math.min(1, step * 0.0015);
      lon += cruise * step;
      if (idle > 2500) lat += (22 - lat) * Math.min(1, step * 0.0012);
    }
    draw(intro);
    frame = requestAnimationFrame(tick);
  }

  const run = on => {
    cancelAnimationFrame(frame);
    last = 0;
    if (on && !still) frame = requestAnimationFrame(tick);
  };
  const redraw = () => { if (still) draw(1); };

  theme();
  resize();
  if (still) { lon = 20; draw(1); }
  new MutationObserver(() => { theme(); redraw(); }).observe(document.documentElement, { attributeFilter: ['data-theme', 'class'] });
  new ResizeObserver(() => { resize(); draw(still ? 1 : Math.min(1, clock / INTRO)); }).observe(canvas);
  new IntersectionObserver(([entry]) => run(entry.isIntersecting)).observe(canvas);

  const place = event => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  canvas.addEventListener('pointerdown', event => {
    drag = pointer = place(event);
    spin = 0;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    pointer = place(event);
    if (drag) {
      const dx = (pointer[0] - drag[0]) * 130 / size;
      lon -= dx;
      lat = Math.max(-50, Math.min(70, lat + (pointer[1] - drag[1]) * 130 / size));
      spin = -dx / 16;
      drag = pointer;
    }
    redraw();
  });
  for (const type of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(type, () => { drag = null; idle = 0; redraw(); });
  }
  canvas.addEventListener('pointerleave', () => { pointer = null; redraw(); });
  canvas.classList.add('on');
}

if (canvas) start().catch(() => {}); // The rest of the page works without it.
