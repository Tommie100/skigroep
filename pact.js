/* Afspreken met je groep: samen een lunchplek kiezen, een plan voor morgen, laten weten dat je terug bent, en iemand vragen waar hij is.
   Alles reist versleuteld mee met je eigen briefje in de groep, net als je naam en je plek. Het lezen en opschonen daarvan staat in crew.js,
   want dat gebeurt ook met het scherm op slot. Hier staan alleen de schermen. `x` is wat crew.js meegeeft. */
const Pact = (() => {
  const H = 36e5, DAY = 864e5, MOST = 3, day0 = t => new Date(t).setHours(0, 0, 0, 0);
  let x = null, o = null, tab = 'now', draft = null, plan = null, spots = null;
  const esc = s => x.esc(s), now = () => Date.now(), first = n => String(n).trim().split(/\s+/)[0], hm = t => x.hm(t);

  /* ---------- Stemmen over de lunch ---------- */
  const poll = () => x.data && Crew.ballot(x.all(), x.data.meet, now());
  // Wie er nu bij is: jij, en wie de laatste tijd een plek deelde. Hebben die allemaal gestemd, dan is het klaar.
  const here = b => Object.entries(x.all()).filter(([id, m]) => id === x.cfg.me || b.v.flat().some(v => v.id === id) || m.a && x.at(m) && now() - x.at(m).t < 30 * 6e4).map(([id]) => id);
  const best = b => b.v.reduce((a, v, i) => v.length > b.v[a].length ? i : a, 0);
  function pollCard() {
    const b = poll(); if (!b) return ''; const n = b.v.reduce((a, v) => a + v.length, 0), mine = b.v.findIndex(v => v.some(p => p.id === x.cfg.me)), top = best(b), me = o.me(), most = Math.max(1, ...b.v.map(v => v.length));
    return `<div class="tile vote"><div class="vhead"><i class="face flat">${o.icon('cup')}</i><span><b>${tr('Where do we have lunch?')}</b><small>${esc([b.by === x.cfg.me ? tr('You asked') : tr('{name} asks', { name: first(b.n) }), b.at ? hm(b.at) : ''].filter(Boolean).join(', '))}</small></span>${b.by === x.cfg.me ? `<button class="round" data-c="voteend" aria-label="${tr('Stop the vote')}">${o.icon('close')}</button>` : ''}</div>`
      + b.c.map((c, i) => { const w = c.lat == null ? null : x.where(me, c); return `<button class="vopt" data-c="vote" data-i="${i}" aria-pressed="${i === mine}" style="--p:${b.v[i].length / most}"><span><b translate="no">${esc(c.l)}</b>${w ? `<small>${x.far(w.d)}${w.dz == null ? '' : ', ' + x.high(w.dz)}</small>` : ''}</span><i class="who">${b.v[i].slice(0, 4).map(p => x.face(p)).join('')}</i><em>${b.v[i].length || ''}</em></button>`; }).join('')
      + (n ? `<button class="pill dark wide" data-c="votepick" data-i="${top}">${tr('Meet at {place}', { place: `<span translate="no">${esc(b.c[top].l)}</span>` })}</button>` : `<p>${tr('Tap your favourite. The winner becomes the meeting point.')}</p>`) + '</div>';
  }
  function vote(i) {
    const b = poll(); if (!b || !b.c[i]) return; const had = x.mine.z; x.mine.z = had?.[0] === b.t && had[1] === i ? null : [b.t, i]; o.tap(); x.push(); x.draw();
    const c = poll(); if (!c || !x.mine.z) return; const all = here(c), said = new Set(c.v.flat().map(v => v.id)), top = best(c); if (all.length > 1 && all.every(id => said.has(id)) && c.c[top].lat != null) setTimeout(() => { if (poll()?.t === b.t) choose(top, true); }, 900);
  }
  async function choose(i, by) {
    const b = poll(), c = b?.c[i]; if (!c) return; const go = q => x.meet({ lat: q.lat, lon: q.lon, ele: q.ele ?? null }, b.at > now() ? b.at : 0, c.l, { o: b.t }, by ? tr('Everyone voted. You meet at {place}.', { place: c.l }) : '');
    if (c.lat != null) return go(c); if (o.place) return o.place([], go, { title: tr('Where is {place}?', { place: c.l }) }); x.sheet();
  }

  /* ---------- Het plan voor morgen ---------- */
  const scheme = () => x?.data ? Crew.scheme(x.all(), now()) : null;
  const when = t => { const d = Math.round((day0(t) - day0(now())) / DAY); return d < 1 ? tr('Today at {t}', { t: hm(t) }) : d === 1 ? tr('Tomorrow at {t}', { t: hm(t) }) : `${new Date(t).toLocaleDateString(Lang.locale, { weekday: 'long' })}, ${hm(t)}`; };
  function planRow() {
    const p = scheme(); if (!p) return ''; const w = o.sky?.(p.at);
    return `<button class="mate" data-c="plan"><i class="face flat">${o.icon('timer')}</i><span><b>${when(p.at)}</b><small${p.l ? ' translate="no"' : ''}>${esc(p.l || tr('Set by {name}', { name: first(p.n) }))}</small></span>${w ? `<em><b>${w.deg}</b><small>${w.snow || tr(w.word)}</small></em>` : ''}</button>`;
  }
  function planInfo() {
    const p = scheme(); if (!p) return; const w = o.sky?.(p.at);
    o.sheet(when(p.at), `<p>${p.l ? `<b translate="no">${esc(p.l)}</b><br>` : ''}${tr('Set by {name}', { name: esc(p.n) })}.${w ? `<br>${esc(tr('{sky}, {t} in {name}.', { sky: tr(w.word), t: w.deg, name: w.name }))}${w.snow ? ' ' + tr('{n} of fresh snow.', { n: w.snow }) : ''}` : ''}</p>${p.lat != null ? `<button class="pill dark wide" data-c="way">${o.icon('route')}${tr('Take me there')}</button>` : ''}<div class="act" style="margin-top:8px"><button class="pill" data-c="edit">${tr('Change')}</button><button class="pill" data-c="gone">${tr('Remove')}</button></div>`, e => {
      const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'way') { o.close(); o.way({ lat: p.lat, lon: p.lon, n: p.l || tr('the meeting point') }); } if (c === 'edit') { plan = { at: hm24(p.at), l: p.l, lat: p.lat, lon: p.lon, ele: p.ele }; tab = 'plan'; x.sheet(); } if (c === 'gone') { o.close(); x.mine.j = { t: now(), x: 1 }; x.push(); x.draw(); o.planned?.(); }
    });
  }

  /* ---------- Iedereen terug ---------- */
  function backRow() {
    const t = now(), r = Crew.homes(x.all(), t), me = x.cfg.me, mine = x.mine.d && day0(x.mine.d) === day0(t), n = r.back.length, all = n + r.out.length; if (!n && (new Date(t).getHours() < 14 || !r.out.some(p => p.id === me) && !o.today?.())) return '';
    const list = a => a.map(p => p.id === me ? tr('You') : esc(first(p.n))).join(', ');
    return `<div class="mate back"><i class="face flat">${o.icon('house')}</i><span><b>${!n ? tr('Done skiing?') : !r.out.length ? tr('Everyone is back') : tr('{n} of {all} back', { n, all })}</b><small>${!n ? tr('Tell your group that you’re back.') : r.out.length ? tr('Still out: {list}', { list: list(r.out) }) : list(r.back)}</small></span><button class="pill${mine ? '' : ' dark'}" data-c="back" aria-pressed="${!!mine}">${tr(mine ? 'Undo' : 'I’m back')}</button></div>`;
  }
  function back() { const mine = x.mine.d && day0(x.mine.d) === day0(now()); x.mine.d = mine ? 0 : now(); o.tap(); x.push(); x.draw(); if (!mine) o.say(o.on() ? tr('Your group knows. You’re still recording, so stop when you’re done.') : tr('Your group knows you’re back.')); }

  /* ---------- Vragen waar iemand is ---------- */
  const asked = id => x.mine.u?.[0] === id && now() - x.mine.u[1] < 15 * 6e4;
  function lost(id) {
    const m = x.data?.m[id]; if (!m) return; const n = first(m.n);
    o.sheet(m.n, `<p>${esc(tr('{name} isn’t sharing a location now.', { name: n }))}</p><button class="pill dark wide" data-c="ask"${asked(id) ? ' disabled' : ''}>${asked(id) ? tr('Asked') : esc(tr('Ask where {name} is', { name: n }))}</button><button class="pill wide" data-c="text" style="margin-top:8px">${tr('Send a message')}</button><p class="hint">${esc(tr('Is the app closed on that phone? Then {name} sees your question later, and a message is faster.', { name: n }))}</p>`, e => {
      const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'ask') { x.mine.u = [id, now()]; x.push(); o.close(); x.draw(); o.say(tr('Asked. {name} sees it in the group.', { name: n })); } if (c === 'text') o.share(tr('Where are you? Turn on sharing in Skitracker, then I can see you on the map.'));
    });
  }
  // Iemand vraagt waar jij bent, en je deelt nu niet.
  function askedMe() {
    if (o.on() && x.cfg.share) return ''; let b = null; for (const [id, m] of Object.entries(x.data?.m || {})) if (id !== x.cfg.me && m.u?.[0] === x.cfg.me && now() - m.u[1] < 2 * H && m.u[1] > (x.mine.no || 0) && (!b || m.u[1] > b.u[1])) b = m; if (!b) return '';
    return `<div class="knock">${x.face(b)}<span><b>${esc(b.n)}</b><small>${tr('Asks where you are')}</small></span><button class="round" data-c="askno" aria-label="${tr('Not now')}">${o.icon('close')}</button><button class="pill dark" data-c="askyes">${tr('Share')}</button></div>`;
  }

  /* ---------- Het venster bij Meet: nu, stemmen of morgen ---------- */
  const tabs = () => `<div class="seg wide" data-tab>${[['now', 'Now'], ['vote', 'Vote on lunch'], ['plan', 'Tomorrow']].map(([k, l]) => `<button data-v="${k}" aria-pressed="${k === tab}">${tr(l)}</button>`).join('')}</div>`;
  const hm24 = t => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }, clock = (s, plus = 0) => { const [h, m] = s.split(':').map(Number), d = new Date(now() + plus * DAY); d.setHours(h || 0, m || 0, 0, 0); return d.getTime(); };
  // Drie tijden om uit te kiezen: rond lunchtijd, en anders de eerstvolgende halve uren.
  const noon = () => { const t = now(), a = ['12:00', '12:30', '13:00'].map(s => clock(s)); if (a[0] > t + 10 * 6e4 && a[0] - t < 14 * H) return a; const s = Math.ceil((t + 15 * 6e4) / 18e5) * 18e5; return [s, s + 18e5, s + 36e5]; };
  function voteBody() {
    draft ||= { c: [], at: noon()[1] }; const T = noon(); if (draft.at && !T.includes(draft.at)) draft.at = T[1]; const have = l => draft.c.some(c => c.l === l), me = o.me(), meet = x.data?.meet, tips = [];
    if (meet?.l && !have(meet.l)) tips.push({ l: meet.l, lat: meet.lat, lon: meet.lon, ele: meet.ele }); for (const s of spots?.list || []) { const l = `${s.n}, ${tr(s.top ? 'top' : 'bottom')}`.slice(0, 40); if (!have(l) && tips.length < 3) tips.push({ l, lat: s.lat, lon: s.lon, ele: s.ele }); } if (me && !have(tr('Where I am now')) && tips.length < 3) tips.push({ l: tr('Where I am now'), lat: me.lat, lon: me.lon, ele: me.ele });
    voteBody.tips = tips; const full = draft.c.length >= MOST;
    return `<h3>${tr('Places')}</h3>${draft.c.map((c, i) => `<div class="opt pick"><span translate="no">${esc(c.l)}<small translate="yes">${tr(c.lat == null ? 'Not on the map yet' : 'On the map')}</small></span>${o.place && c.lat == null ? `<button class="round" data-m="${i}" aria-label="${tr('Choose on the map')}">${o.icon('map')}</button>` : ''}<button class="round" data-r="${i}" aria-label="${tr('Remove')}">${o.icon('close')}</button></div>`).join('')}`
      + (full ? '' : `<div class="addrow"><input id="vplace" maxlength="40" placeholder="${tr('For example: Berghütte')}" aria-label="${tr('Name of a place')}" autocomplete="off" enterkeyhint="done"><button class="pill" data-c="add">${tr('Add')}</button></div>${tips.length ? `<div class="chips">${tips.map((t, i) => `<button class="pill" data-tip="${i}">${o.icon('plus')}<span translate="no">${esc(t.l)}</span></button>`).join('')}</div>` : ''}`)
      + `<h3>${tr('When')}</h3><div class="seg wide" data-t>${[0, ...T].map(t => `<button data-v="${t}" aria-pressed="${draft.at === t}">${t ? hm(t) : tr('No time')}</button>`).join('')}</div><div class="act"><button class="pill dark" data-c="askall"${draft.c.length < 2 ? ' disabled' : ''}>${tr('Ask the group')}</button></div>${draft.c.length < 2 ? `<p class="hint">${tr('Add two or three places. Everyone votes, and the winner becomes the meeting point.')}</p>` : ''}`;
  }
  function planBody() {
    plan ||= { at: '09:00', l: '' }; const w = o.sky?.(clock(plan.at, 1)), T = ['08:30', '09:00', '09:30'];
    return `<h3>${tr('When')}</h3><div class="timerow"><div class="seg" data-t>${T.map(t => `<button data-v="${t}" aria-pressed="${plan.at === t}">${hm(clock(t))}</button>`).join('')}</div><input id="ptime" type="time" value="${plan.at}" aria-label="${tr('Time')}"></div>${w ? `<p class="hint">${esc(tr('{sky}, {t} in {name}.', { sky: tr(w.word), t: w.deg, name: w.name }))}${w.snow ? ' ' + tr('{n} of fresh snow.', { n: w.snow }) : ''}</p>` : ''}`
      + `<label class="field"><span>${tr('Where')}</span><input id="pplace" maxlength="40" value="${esc(plan.l || '')}" placeholder="${tr('For example: at the first lift')}" autocomplete="off" enterkeyhint="done"></label>${o.place ? `<button class="opt" data-c="pmap">${o.icon('map')}<span>${tr(plan.lat == null ? 'Choose on the map' : 'On the map')}<small>${tr(plan.lat == null ? 'So everyone can get a route' : 'Tap to change the place')}</small></span></button>` : ''}<div class="act"><button class="pill dark" data-c="setplan">${tr('Set plan')}</button></div><p class="hint">${tr('Everyone who has opened the app before then gets a reminder 45 minutes ahead.')}</p>`;
  }
  const keepText = () => { const v = document.getElementById('pplace'), t = document.getElementById('ptime'); if (v && plan) plan.l = v.value.trim(); if (t?.value && plan) plan.at = t.value; };
  // Naar de kaart en weer terug naar dit venster.
  const pin = (title, put) => { o.close(); o.place([], q => { put({ lat: +q.lat.toFixed(6), lon: +q.lon.toFixed(6), ele: Number.isFinite(q.ele) ? Math.round(q.ele) : null }); o.open(); setTimeout(() => x.sheet(), 380); }, { title, button: tr('Choose this place') }); };
  function body() {
    if (tab === 'vote' && !spots) { spots = {}; const p = x.crowd(); if (p.length > 1 && o.fair) o.fair(p).then(r => { spots = r; if (tab === 'vote' && document.querySelector('#shbody [data-tab]') && !document.getElementById('vplace')?.value) x.sheet(); }, () => {}); }
    return tabs() + (tab === 'vote' ? voteBody() : planBody());
  }
  // Geeft true als de tik voor dit venster was.
  function clicked(e, again) {
    const t = e.target.closest('[data-tab] button'); if (t) { keepText(); tab = t.dataset.v; again(); return true; } if (tab === 'now') return false; const c = e.target.closest('[data-c]')?.dataset.c, w = e.target.closest('[data-t] button');
    if (tab === 'vote') {
      const r = e.target.closest('[data-r]'), m = e.target.closest('[data-m]'), tip = e.target.closest('[data-tip]'), f = document.getElementById('vplace'), typed = () => { const l = f?.value.trim(); if (l && !draft.c.some(q => q.l === l) && draft.c.length < MOST) { draft.c.push({ l }); f.value = ''; return true; } return false; };
      if (r) { draft.c.splice(+r.dataset.r, 1); again(); } else if (m) { const q = draft.c[+m.dataset.m]; typed(); pin(tr('Where is {place}?', { place: q.l }), p => Object.assign(q, p)); } else if (tip) { const q = voteBody.tips[+tip.dataset.tip]; if (q && draft.c.length < MOST) draft.c.push({ ...q }); again(); } else if (w) { typed(); draft.at = +w.dataset.v; again(); }
      else if (c === 'add') { if (typed()) again(); else f?.focus(); } else if (c === 'askall') { typed(); if (draft.c.length < 2) return true; x.mine.k = { t: now(), at: draft.at, c: draft.c.map(q => q.lat == null ? [q.l] : [q.l, +q.lat.toFixed(6), +q.lon.toFixed(6), Number.isFinite(q.ele) ? Math.round(q.ele) : null]) }; x.mine.z = null; draft = null; spots = null; tab = 'now'; x.push(); o.close(); x.draw(); o.say(tr('Your group can vote now.')); }
      return true;
    }
    keepText(); if (w) { plan.at = w.dataset.v; again(); } else if (c === 'pmap') pin(tr('Where do you meet?'), p => Object.assign(plan, p));
    else if (c === 'setplan') { const q = plan; x.mine.j = { t: now(), at: clock(q.at, 1), l: q.l || '', ...(q.lat == null ? {} : { la: q.lat, lo: q.lon, e: q.ele }) }; plan = null; tab = 'now'; x.push(); o.close(); x.draw(); o.planned?.(); o.say(tr('Plan set. Your group sees it.')); }
    return true;
  }
  const DO = { vote: b => vote(+b.dataset.i), votepick: b => choose(+b.dataset.i), voteend: () => { x.mine.k = null; x.mine.z = null; x.push(); x.draw(); }, plan: planInfo, back, askno: () => { x.mine.no = now(); x.keep(); x.draw(); }, askyes: () => { x.mine.no = now(); x.keep(); if (o.on()) Crew.shareOn(); else o.join ? o.join() : Crew.shareOn(); x.draw(); } };
  return {
    init(ctx) { x = ctx; o = x.o; }, open() { tab = 'now'; draft = null; plan = null; spots = null; }, get tab() { return tab; }, tabs, body, clicked, pollCard, planRow, backRow, askedMe, lost, asked, scheme,
    // Enter in een invulveld hoort hetzelfde te doen als de knop ernaast.
    enter(again) { const f = document.getElementById('vplace'), l = f?.value.trim(); if (tab === 'vote' && l && draft.c.length < MOST && !draft.c.some(q => q.l === l)) { draft.c.push({ l }); again(); } },
    run(b) { const f = DO[b.dataset.c]; if (f) f(b); return !!f; }
  };
})();
