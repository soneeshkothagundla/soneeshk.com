// The /book page: open 10-minute slots from /api/slots (Soneesh's calendar is checked server-side),
// shown in the visitor's own time zone; the form posts to /api/book, which
// emails Soneesh the request. Nothing is booked until he accepts it.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var status = $('status'), days = $('days'), times = $('times'), form = $('form'), go = $('go');
  var field = form.elements;
  var tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  var fDay = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  var fDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
  var fTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  var fLong = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  var fKey = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });
  var groups = {}, chosen = null, busy = false;

  function say(text, err) { status.textContent = text; status.className = 'status' + (err ? ' err' : ''); }
  function chip(label, sub) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.setAttribute('role', 'option');
    b.tabIndex = -1; b.setAttribute('aria-selected', 'false');
    b.textContent = label;
    if (sub) { var s = document.createElement('small'); s.textContent = sub; b.appendChild(s); }
    return b;
  }
  function setTabStop(list, el) { Array.from(list.children).forEach(function (c) { c.tabIndex = c === el ? 0 : -1; }); }
  function select(list, el) {
    setTabStop(list, el);
    Array.from(list.children).forEach(function (c) { c.classList.toggle('sel', c === el); c.setAttribute('aria-selected', c === el); });
  }
  [days, times].forEach(function (list) {
    list.addEventListener('keydown', function (e) {
      var options = Array.from(list.children), index = options.indexOf(e.target), next;
      if (index < 0) return;
      switch (e.key) {
        case 'ArrowLeft': case 'ArrowUp': next = Math.max(0, index - 1); break;
        case 'ArrowRight': case 'ArrowDown': next = Math.min(options.length - 1, index + 1); break;
        case 'Home': next = 0; break;
        case 'End': next = options.length - 1; break;
        default: return;
      }
      e.preventDefault();
      setTabStop(list, options[next]); options[next].focus();
    });
  });

  // `notice` stays on screen after a reload, so "that time was just taken" isn't wiped right away.
  function load(notice, day) {
    if (!notice) say('checking my calendar…');
    days.innerHTML = ''; times.innerHTML = ''; form.classList.remove('on'); chosen = null; groups = {};
    fetch('/api/slots').then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (d) {
      (d.slots || []).forEach(function (iso) { var t = new Date(iso), k = fKey.format(t); (groups[k] = groups[k] || []).push(t); });
      var keys = Object.keys(groups).sort();
      if (!keys.length) { say('no open times in the next 4 weeks.'); return; }
      if (!notice) say('times are in your time zone (' + tz.replace(/_/g, ' ') + ')');
      keys.forEach(function (k) {
        var first = groups[k][0], c = chip(fDay.format(first), fDate.format(first));
        c.onclick = function () { select(days, c); showTimes(k); };
        days.appendChild(c);
      });
      var at = Math.max(0, keys.indexOf(day));
      select(days, days.children[at]); showTimes(keys[at]);
    }).catch(function () { say('couldn’t load my calendar. try again in a minute.', true); });
  }

  function showTimes(k) {
    times.innerHTML = ''; form.classList.remove('on'); chosen = null;
    groups[k].forEach(function (t) {
      var c = chip(fTime.format(t));
      c.onclick = function () {
        select(times, c); chosen = t; form.classList.add('on');
        label(); check();
        (field.name.value ? field.email : field.name).focus({ preventScroll: true });
        form.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
      times.appendChild(c);
    });
    setTabStop(times, times.firstElementChild);
  }

  function label() { go.textContent = 'request ' + fLong.format(chosen); }
  function check() {
    go.disabled = busy || !chosen || !field.name.value.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field.email.value.trim())
      || !field.about.value.trim() || field.reason.value.trim().length < 10;
  }
  form.addEventListener('input', check);

  function failed(text) {
    say(text, true); label(); check();
    status.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  form.onsubmit = function (e) {
    e.preventDefault(); if (go.disabled) return;
    var start = chosen, email = field.email.value.trim();
    busy = true; check(); go.textContent = 'sending…';
    fetch('/api/book', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start: start.toISOString(), name: field.name.value, email: email, about: field.about.value, reason: field.reason.value, website: field.website.value }),
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); }).then(function (res) {
      busy = false;
      if (res.ok) { done(new Date(res.d.start || start), email); return; }
      var error = res.d.error || 'something went wrong.';
      chosen = chosen || start; failed(error);
      if (/taken/.test(error)) load(true, fKey.format(start));
    }).catch(function () { busy = false; chosen = chosen || start; failed('couldn’t send that right now. try again.'); });
  };

  function done(start, email) {
    $('pick').hidden = true; $('sub').hidden = true; $('done').hidden = false;
    $('title').textContent = 'request sent.'; $('help').textContent = 'need to change it?';
    $('when').textContent = fLong.format(start);
    $('to').textContent = email;
    scrollTo(0, 0); $('title').focus({ preventScroll: true });
  }

  load();
})();
