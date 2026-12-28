/* De kleuren van de hele app, op één plek. Laadt als eerste, zodat je bij het openen nooit een witte flits ziet.
   set.tint is de kleur, set.look is auto (volgt de telefoon), light of dark. */
const Look = (() => {
  // Per kleur, licht en donker: vlak, sterker vlak, accent, lijn, zachte balk, vulling van de grafiek, achtergrond, knop.
  const T = {
    ice: ['Ice', ['#d9e8f9', '#b3cfef', '#0b57d9', '#cbdcee', '#86ade0', '#c0d7f2', '#f0f6fe', '#15427f'], ['#14212f', '#2a4564', '#7fb2ff', '#22303f', '#3f6ea8', '#22384f', '#000000', '#f1f5f9']],
    lemon: ['Lemon', ['#faecb0', '#ead26c', '#7d5200', '#eadc9d', '#d2b032', '#f1dd86', '#fffae4', '#674b00'], ['#242011', '#4f4517', '#f2d056', '#332e1b', '#8d7826', '#3b3418', '#000000', '#f1f5f9']],
    mint: ['Mint', ['#ceeedc', '#9ad4b5', '#086439', '#bfe0cd', '#64b78b', '#b2e1c6', '#eefaf3', '#0b5636'], ['#12251c', '#25523c', '#6fd6a0', '#1f3429', '#36805a', '#1d3d2d', '#000000', '#f1f5f9']],
    rose: ['Rose', ['#fad7e6', '#eeacca', '#9f266c', '#f0c6d9', '#da80ac', '#f3bcd4', '#fff2f7', '#84215b'], ['#2a1722', '#5b2f48', '#ff9fcb', '#3a2431', '#9a4c77', '#452636', '#000000', '#f1f5f9']],
    lavender: ['Lavender', ['#e1dafb', '#c2b4f0', '#523dc0', '#d3caf2', '#9d8be2', '#cfc4f6', '#f5f2ff', '#43329c'], ['#1f1b33', '#413873', '#b5a7ff', '#2e2946', '#6a5cb0', '#322b54', '#000000', '#f1f5f9']],
    snow: ['Snow', ['#eceff2', '#d0d7de', '#0b57d9', '#dde2e7', '#a3adb8', '#d9dfe5', '#ffffff', '#2d3742'], ['#1b1d20', '#3b4047', '#8ab6ff', '#2a2d31', '#616871', '#2f3338', '#000000', '#f1f5f9']]
  };
  // Inkt, zachte tekst, tekst op een knop, tekst op accent, schaduw, waas achter een venster.
  const M = { light: ['#08131f', '#3d4a57', '#fff', '#fff', 'rgb(8 19 31 / .3)', 'rgb(8 19 31 / .45)'], dark: ['#f1f5f9', '#adb9c6', '#08131f', '#08131f', 'rgb(0 0 0 / .6)', 'rgb(0 0 0 / .66)'] };
  const TINT = ['ice', 'ice2', 'blue', 'line', 'mid', 'fill', 'bg', 'btn'], BASE = ['ink', 'soft', 'on', 'onb', 'shade', 'veil'];
  const night = matchMedia('(prefers-color-scheme: dark)'), root = document.documentElement, heard = [];
  let tint = 'ice', look = 'auto', now = '', C = {};
  const colours = (t, dark) => {
    const o = { tip: T[t][1][dark ? 2 : 1], deep: T[t][1][7] }; TINT.forEach((n, i) => { o[n] = T[t][dark ? 2 : 1][i]; }); BASE.forEach((n, i) => { o[n] = M[dark ? 'dark' : 'light'][i]; });
    // Vensters zijn in het donker een tikje lichter dan de achtergrond, anders zie je de rand niet.
    o.sheet = dark ? '#0e1318' : o.bg; o.glass = o.bg + (dark ? 'c7' : 'e0'); return o;
  };
  const mix = (a, b, f) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - f) + parseInt(b.substr(i, 2), 16) * f).toString(16).padStart(2, '0')).join('');
  function apply() {
    const dark = look === 'dark' || (look === 'auto' && night.matches), id = tint + dark; if (id === now) return; now = id; C = colours(tint, dark); C.dark = dark;
    for (const n of ['tip', 'deep', 'sheet', 'glass', ...TINT, ...BASE]) root.style.setProperty('--' + n, C[n]); root.style.colorScheme = dark ? 'dark' : 'light'; root.dataset.mode = dark ? 'dark' : 'light';
    for (const f of heard) f();
  }
  const pick = (t, l) => { tint = T[t] ? t : 'ice'; look = ['light', 'dark'].includes(l) ? l : 'auto'; apply(); };
  try { const s = JSON.parse(localStorage.getItem('settings') || '{}'); pick(s.tint, s.look); } catch (e) { apply(); }
  night.addEventListener('change', apply);
  return {
    pick, colours, names: Object.entries(T).map(([k, v]) => [k, v[0]]), change: f => heard.push(f),
    // Het bolletje in Settings: altijd de volle pastelkleur, ook in het donker.
    swatch: t => t === 'snow' ? '#ffffff' : T[t][1][1],
    get c() { return C; }, get dark() { return C.dark; }, get tint() { return tint; }, get look() { return look; },
    // Vijf tinten van rustig naar hard, voor je route op snelheid. In het donker is hard juist het lichtst.
    get speeds() { return tint === 'ice' && !C.dark ? ['#9ecbff', '#4f9df5', '#0b57d9', '#0a3a94', '#071f52'] : C.dark ? [mix(C.blue, '#000000', .62), mix(C.blue, '#000000', .38), C.blue, mix(C.blue, '#ffffff', .5), '#ffffff'] : [mix(C.blue, '#ffffff', .6), mix(C.blue, '#ffffff', .3), C.blue, mix(C.blue, '#000000', .35), mix(C.blue, '#000000', .66)]; },
    // Voor het toegangsscherm: vlak, inkt, zachte tekst, sterker vlak en accent, eerst licht en dan donker.
    get lock() { const one = d => { const o = colours(tint, d); return ['ice', 'ink', 'soft', 'ice2', 'blue'].map(n => o[n].slice(1)).join(','); }; return look + ';' + one(false) + ';' + one(true); }
  };
})();
