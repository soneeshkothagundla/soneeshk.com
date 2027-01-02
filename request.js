// The /request page: Soneesh's private link from the email. The request is in the part after "#", which
// browsers never send on page load; nothing is accepted until the button is pressed.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var token = location.hash.slice(1), accept = $('accept'), status = $('status');
  var fWhen = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  var NOTES = {
    open: 'not on your calendar yet.',
    accepted: 'on your calendar. the invite is sent.',
    taken: 'you have something else on your calendar then, so this can’t be accepted.',
    past: 'this time has already passed.',
  };

  function say(text, err) { status.textContent = text; status.className = 'status' + (err ? ' err' : ''); }

  function send(accepting) {
    accept.disabled = true;
    if (accepting) accept.textContent = 'accepting…';
    fetch('/api/request', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token, accept: accepting }),
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); }).then(function (res) {
      if (!res.ok) { failed(res.d.error || 'something went wrong.'); return; }
      show(res.d);
    }).catch(function () { failed('couldn’t load this. try again in a minute.'); });
  }

  function failed(text) { say(text, true); accept.disabled = false; accept.textContent = 'accept'; }

  function show(d) {
    var open = d.state === 'open';
    $('title').textContent = d.state === 'accepted' ? 'accepted.' : d.name;
    $('when').textContent = fWhen.format(new Date(d.start));
    $('who').textContent = d.name; $('about').textContent = d.about; $('reason').textContent = d.reason;
    $('mail').href = 'mailto:' + encodeURIComponent(d.email); $('mail').textContent = d.email;
    $('details').hidden = false;
    $('actions').hidden = !open; accept.disabled = !open; accept.textContent = 'accept';
    $('join').hidden = !d.url;
    if (d.url) { $('room').href = d.url; $('room').textContent = d.url.replace('https://', ''); }
    say(NOTES[d.state] || '');
  }

  accept.onclick = function () { send(true); };
  if (token) send(false); else say('open this from the link in your email.', true);
})();
