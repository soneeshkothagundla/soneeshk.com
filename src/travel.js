// Completed, verified flight legs grouped by month. Cities include connections.
// The public log contains no ticket details, exact dates, or planned flights.
const countries = {
  US: ['United States', 'North America', '840'],
  DE: ['Germany', 'Europe', '276'],
  DK: ['Denmark', 'Europe', '208'],
  FR: ['France', 'Europe', '250'],
  NO: ['Norway', 'Europe', '578'],
  GB: ['United Kingdom', 'Europe', '826'],
  AE: ['United Arab Emirates', 'Asia', '784'],
  IN: ['India', 'Asia', '356'],
};

// [name, country, longitude, latitude, layover only]
export const cities = {
  ATL: ['Atlanta', 'US', -84.4, 33.7],
  SAT: ['San Antonio', 'US', -98.5, 29.4],
  FRA: ['Frankfurt', 'DE', 8.7, 50.1],
  HOU: ['Houston', 'US', -95.4, 29.8],
  LAX: ['Los Angeles', 'US', -118.2, 34.05],
  DFW: ['Dallas/Fort Worth', 'US', -97.0, 32.8],
  CPH: ['Copenhagen', 'DK', 12.6, 55.7],
  PAR: ['Paris', 'FR', 2.35, 48.86],
  OSL: ['Oslo', 'NO', 10.75, 59.9],
  SEA: ['Seattle', 'US', -122.3, 47.6],
  FLL: ['Fort Lauderdale', 'US', -80.1, 26.1],
  BOS: ['Boston', 'US', -71.06, 42.36],
  NYC: ['New York', 'US', -74.0, 40.7],
  PHL: ['Philadelphia', 'US', -75.2, 39.95],
  CHI: ['Chicago', 'US', -87.6, 41.9],
  IND: ['Indianapolis', 'US', -86.2, 39.8],
  SFO: ['San Francisco', 'US', -122.4, 37.8],
  AUS: ['Austin', 'US', -97.7, 30.3],
  LON: ['London', 'GB', -0.1, 51.5],
  AUH: ['Abu Dhabi', 'AE', 54.4, 24.45, true],
  BLR: ['Bengaluru', 'IN', 77.6, 12.97],
  HYD: ['Hyderabad', 'IN', 78.5, 17.4],
};

export const trips = [
  ['2024-07', 4, ['SAT', 'FRA', 'ATL']],
  ['2024-09', 1, ['HOU']],
  ['2024-10', 1, ['ATL']],
  ['2025-01', 3, ['LAX', 'DFW', 'ATL']],
  ['2025-03', 2, ['CPH', 'PAR']],
  ['2025-04', 3, ['OSL', 'CPH', 'ATL']],
  ['2025-05', 2, ['SEA', 'ATL']],
  ['2025-06', 4, ['FLL', 'BOS', 'ATL']],
  ['2025-10', 3, ['NYC', 'BOS', 'ATL']],
  ['2026-04', 2, ['PHL', 'ATL']],
  ['2026-05', 2, ['CHI', 'ATL']],
  ['2026-06', 3, ['IND', 'BOS', 'SFO']],
  ['2026-07', 4, ['SFO', 'CHI', 'HOU', 'ATL']],
  ['2026-08', 3, ['AUS', 'SFO', 'BOS']],
  ['2026-11', 1, ['ATL']],
  ['2026-12', 7, ['NYC', 'LON', 'ATL', 'BOS', 'AUH', 'BLR', 'HYD']],
].map(([month, flights, stops]) => ({
  month,
  flights,
  stops: stops.map(code => {
    const [city, countryCode, , , layover] = cities[code];
    const [country, continent, iso] = countries[countryCode];
    return { city, country, continent, iso, layover };
  }),
}));

// Each pair of cities once, in the order first traveled, for the homepage globe.
export const routes = `ATL-SAT SAT-FRA ATL-HOU ATL-LAX LAX-DFW DFW-ATL ATL-CPH CPH-PAR PAR-OSL OSL-CPH ATL-SEA
  ATL-FLL FLL-BOS ATL-NYC NYC-BOS BOS-ATL ATL-PHL ATL-CHI BOS-IND BOS-SFO SFO-CHI CHI-HOU ATL-AUS AUS-SFO
  NYC-LON BOS-AUH AUH-BLR BLR-HYD`.split(/\s+/).map(route => route.split('-'));

// Additional stops confirmed without dates or flight-leg counts.
const additionalStops = [
  { country: 'Bahrain', continent: 'Asia', iso: '048', layover: true, coordinates: [50.55, 26.06] },
];

const make = (tag, text) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
};
const monthFormat = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });

function appendList(container, title, rows) {
  const heading = make('h3', title);
  const list = make('ul');
  list.className = 'travel-list';
  list.setAttribute('role', 'list');
  for (const [label, value] of rows) {
    const item = make('li');
    item.append(make('span', label), make('div', value));
    list.append(item);
  }
  container.append(heading, list);
}

function renderMap(atlas, destinations, maps) {
  const { scale, translate } = atlas.transform;
  const project = ([lon, lat]) => [(lon + 180) * 2, (90 - lat) * 2];
  const arcs = atlas.arcs.map(arc => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      const lon = x * scale[0] + translate[0];
      const lat = y * scale[1] + translate[1];
      return project([lon, lat]);
    });
  });
  const ringPath = ring => {
    let lastX;
    const points = ring.flatMap((id, i) => {
      const arc = id < 0 ? [...arcs[~id]].reverse() : arcs[id];
      return i ? arc.slice(1) : arc;
    }).map(([x, y]) => {
      // Keep consecutive points together even when a ring crosses the date line.
      if (lastX !== undefined) x += 720 * Math.round((lastX - x) / 720);
      lastX = x;
      return [x, y];
    });
    const [firstX, firstY] = points[0];
    if (Math.abs(lastX - firstX) > 360) {
      // Antarctica winds around the pole, so close below the coastline.
      const poleY = firstY > 180 ? 360 : 0;
      points.push([lastX, poleY], [firstX, poleY]);
    }
    const xs = points.map(([x]) => x);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    let path = '';
    for (let turn = Math.ceil(-maxX / 720); turn <= Math.floor((720 - minX) / 720); turn++) {
      const offset = turn * 720;
      if (maxX + offset <= 0 || minX + offset >= 720) continue;
      path += `M${points.map(([x, y]) => `${(x + offset).toFixed(2)},${y.toFixed(2)}`).join('L')}Z`;
    }
    return path;
  };
  const geometry = atlas.objects.countries.geometries;
  const geometryIds = new Set(geometry.map(country => country.id));
  const visited = new Map(destinations.map(stop => [String(stop.iso).padStart(3, '0'), stop]));
  const isMetropolitanFrance = ([outerRing]) => {
    const arcId = outerRing[0];
    const [x, y] = arcs[arcId < 0 ? ~arcId : arcId][0];
    const lon = x / 2 - 180;
    const lat = 90 - y / 2;
    return lon >= -10 && lon <= 15 && lat >= 35 && lat <= 55;
  };
  for (const map of maps) {
    const fragment = document.createDocumentFragment();
    const addPath = (polygons, stop) => {
      if (!polygons.length) return;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', polygons.flat().map(ringPath).join(''));
      if (stop) {
        path.classList.add('visited');
        path.dataset.country = stop.country;
      }
      fragment.append(path);
    };
    for (const country of geometry) {
      const polygons = country.type === 'MultiPolygon' ? country.arcs : [country.arcs];
      const stop = visited.get(country.id);
      // The atlas groups French Guiana and metropolitan France under a single country ID.
      if (stop && country.id === '250') {
        addPath(polygons.filter(polygon => !isMetropolitanFrance(polygon)));
        addPath(polygons.filter(isMetropolitanFrance), stop);
      } else {
        addPath(polygons, stop);
      }
    }
    // Small islands such as Bahrain are absent from this low-resolution atlas.
    for (const [iso, stop] of visited) {
      if (!stop.coordinates || geometryIds.has(iso)) continue;
      const [x, y] = project(stop.coordinates);
      const marker = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      marker.setAttribute('cx', x);
      marker.setAttribute('cy', y);
      marker.setAttribute('r', 3);
      marker.classList.add('travel-marker', 'visited');
      marker.dataset.country = stop.country;
      fragment.append(marker);
    }
    map.append(fragment);
    map.hidden = false;
    map.removeAttribute('hidden');
  }
}

export async function renderTravel(history, root = document, extraStops = []) {
  if (!history.length && !extraStops.length) return;
  const ordered = [...history].sort((a, b) => b.month.localeCompare(a.month));
  const stops = [...ordered.flatMap(trip => trip.stops), ...extraStops];
  const continents = new Map();
  for (const { continent, country, city, layover } of stops) {
    if (!continents.has(continent)) continents.set(continent, new Map());
    const countries = continents.get(continent);
    if (!countries.has(country)) countries.set(country, new Set());
    if (city || layover) countries.get(country).add(city ? `${city}${layover ? ' (layover)' : ''}` : 'Layover');
  }
  const counts = [
    [new Set(stops.map(stop => stop.country)).size, 'country', 'countries'],
    [new Set(stops.filter(stop => stop.city).map(stop => `${stop.iso}:${stop.city}`)).size, 'city', 'cities'],
    [new Set(stops.map(stop => stop.continent)).size, 'continent', 'continents'],
  ];
  const flights = ordered.reduce((total, trip) => total + (trip.flights ?? 0), 0);
  if (flights) counts.splice(1, 0, [flights, 'flight logged', 'flights logged']);

  for (const list of root.querySelectorAll('[data-travel-totals]')) {
    for (const [count, singular, plural] of counts) {
      const item = make('li');
      item.append(make('strong', String(count)), ` ${count === 1 ? singular : plural}`);
      list.append(item);
    }
  }
  const places = root.querySelector('[data-travel-places]');
  if (places) {
    for (const [region, countries] of [...continents].sort(([a], [b]) => a.localeCompare(b))) {
      const rows = [...countries].sort(([a], [b]) => a.localeCompare(b)).map(([country, cities]) =>
        [country, [...cities].sort().join(', ') || 'Visited']);
      appendList(places, region, rows);
    }
  }

  const timeline = root.querySelector('[data-travel-timeline]');
  if (timeline) {
    const years = new Map();
    for (const trip of ordered) {
      const year = trip.month.slice(0, 4);
      if (!years.has(year)) years.set(year, { flights: 0, rows: [] });
      const label = monthFormat.format(new Date(`${trip.month}-01T00:00:00Z`));
      const cities = [...new Set(trip.stops.map(stop => stop.city || stop.country))];
      const group = years.get(year);
      group.flights += trip.flights ?? 0;
      group.rows.push([label, cities.join(' · ')]);
    }
    for (const [year, { flights, rows }] of years) {
      appendList(timeline, flights ? `${year} · ${flights} ${flights === 1 ? 'flight' : 'flights'}` : year, rows);
    }
  }
  root.querySelectorAll('[data-travel-passport]').forEach(node => { node.hidden = false; });
  const fallback = root.querySelector('[data-travel-fallback]');
  if (fallback) fallback.hidden = true;
  const maps = root.querySelectorAll('[data-travel-map]');
  if (maps.length) {
    try {
      const response = await fetch('/img/countries-110m.json');
      if (response.ok) renderMap(await response.json(), stops, maps);
    } catch {
      // The totals and destinations are still available without the map.
    }
  }
}

renderTravel(trips, document, additionalStops);
