const C='mijndag-v27',F=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(fetch(e.request).then(r=>{const k=r.clone();caches.open(C).then(c=>c.put(e.request,k));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))))});

// ---- herinneringen ----
// (dit stukje staat ook in index.html)
const TAKEN = { d: 'Dagtekst', g: 'Persoonlijk gebed', b: 'Bijbel lezen', j: 'Journalling', ld: 'Leven-en-dienenvergadering voorbereiden', ga: 'Gezinsaanbidding', ws: 'Wachttoren-studie voorbereiden', ps: 'Persoonlijke studie' };
const opRij = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' en ' + l[l.length - 1];
const klein = l => l.map((t, i) => i ? t[0].toLowerCase() + t.slice(1) : t);
const namen = taken => opRij(klein(Object.keys(TAKEN).filter(k => taken.includes(k)).map(k => TAKEN[k])));
const titelVan = h => h.titel || namen(h.taken);
// de melding zelf: je eigen titel of gewoon Herinnering, en daaronder waar het over gaat
// twee herinneringen op dezelfde tijd worden samen een melding
const melding = l => ({ titel: opRij(l.map(h => h.titel).filter(Boolean)) || 'Herinnering', tekst: namen(l.flatMap(h => h.taken)) });
// een klein kastje op de telefoon zelf, waar de titels in blijven
const kast = (wijze, doe) => new Promise((ja, nee) => {
  const o = indexedDB.open('herinnering', 1);
  o.onupgradeneeded = () => o.result.createObjectStore('k');
  o.onerror = () => nee(o.error);
  o.onsuccess = () => { const t = o.result.transaction('k', wijze), v = doe(t.objectStore('k')); t.oncomplete = () => { o.result.close(); ja(v.result); }; t.onerror = t.onabort = () => { o.result.close(); nee(t.error); }; };
});
const pak = naam => kast('readonly', k => k.get(naam)), leg = (naam, w) => kast('readwrite', k => k.put(w, naam));
// de server stuurt een leeg seintje, hier zoeken we op welke herinnering erbij hoort
async function zoek(nu) {
  const proef = await pak('proef');
  if (proef && proef.tot > nu) { await leg('proef', null); return { ...melding([proef.h]), tag: 'proef' }; }
  const s = await pak('stand'), getoond = await pak('getoond') || {};
  if (!s || !s.lijst) return null;
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: s.zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const op = ms => { const d = Object.fromEntries(f.formatToParts(new Date(ms)).map(x => [x.type, x.value])), dag = d.year + '-' + d.month + '-' + d.day; return { dag, tijd: d.hour + ':' + d.minute, week: String(new Date(dag + 'T12:00:00Z').getUTCDay() || 7) }; };
  let beurt = null;
  // van net nu terug tot vier uur geleden, want een telefoon kan ook even uit hebben gestaan
  for (let m = -1; m <= 245; m++) {
    const o = op(nu - m * 60000), l = s.lijst.filter(h => h.aan && h.tijd === o.tijd && h.dagen.includes(o.week));
    if (!l.length) continue;
    const b = { l, id: o.dag + ' ' + o.tijd, tag: 'om' + o.tijd };
    beurt = beurt || b;
    if (!getoond[b.id]) { beurt = b; break; }
  }
  if (!beurt) return null;
  const bewaar = Object.fromEntries(Object.entries(getoond).filter(([, t]) => nu - t < 172800000));
  bewaar[beurt.id] = nu;
  await leg('getoond', bewaar);
  return { ...melding(beurt.l), tag: beurt.tag };
}
self.addEventListener('push', e => e.waitUntil(zoek(Date.now()).catch(() => null).then(m => {
  m = m || { titel: 'Herinnering', tekst: '', tag: 'routine' };
  return self.registration.showNotification(m.titel, { body: m.tekst, icon: 'icon-192.png', tag: m.tag });
})));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.matchAll({ type: 'window' }).then(l => l[0] ? l[0].focus() : clients.openWindow('./'))); });
