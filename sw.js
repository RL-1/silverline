/* The installed app works without the internet: the page and its pictures are kept on the phone.
   The page itself comes from the network when there is one, so an update shows at the next opening.
   build.py fills in the version and the list of files. */
const CACHE = 'silverline-6e1f848ef2', FILES = ["./", "owner.html", "app.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "jsQR.js", "owner-180.png", "owner-192.png", "owner-512.png", "owner.webmanifest", "img/b/cta.jpg", "img/b/s-cer.jpg", "img/b/s-cmp.jpg", "img/b/s-dry.jpg", "img/b/s-ext.jpg", "img/b/s-gls.jpg", "img/b/s-hwx.jpg", "img/b/s-int.jpg", "img/b/s-lwx.jpg", "img/b/s-pol.jpg", "img/b/s-rim.jpg", "img/b/s-tir.jpg", "img/b/s-trk.jpg", "img/b/s-und.jpg", "img/b/w-first.jpg", "img/b/w-hero.jpg", "img/cls.jpg", "img/foam.jpg", "img/l-a.jpg", "img/l-c.jpg", "img/l-p.jpg", "img/land/adm-d-bookings.jpg", "img/land/adm-d-clients.jpg", "img/land/adm-d-overview.jpg", "img/land/adm-d-schedule.jpg", "img/land/adm-d-schedule2.jpg", "img/land/adm-m-bookings.jpg", "img/land/adm-m-clients.jpg", "img/land/adm-m-overview.jpg", "img/land/adm-m-schedule.jpg", "img/land/adm-m-schedule2.jpg", "img/land/bays.jpg", "img/land/c3/sedan-x-m.webp", "img/land/c3/sedan-x.webp", "img/land/car-coupe.webp", "img/land/car-cuv.webp", "img/land/car-hatch.webp", "img/land/car-sedan.webp", "img/land/car-suv.webp", "img/land/car-van.webp", "img/land/car-wagon.webp", "img/land/garage-hero.jpg", "img/land/loyalty.jpg", "img/land/m4-top.svg", "img/land/macbook-pro-14-silver.webp", "img/land/pay.jpg", "img/land/qr.jpg", "img/land/rv/1.jpg", "img/land/rv/2.jpg", "img/land/rv/3.jpg", "img/land/rv/4.jpg", "img/land/rv/5.jpg", "img/land/rv/6.jpg", "img/land/rv/7.jpg", "img/land/rv/8.jpg", "img/land/rv/9.jpg", "img/land/slots.jpg", "img/m4.jpg", "img/s-ext.jpg", "img/s-hwx.jpg", "img/s-tir.jpg"], HOME = new URL('./', self.location).href;
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('silverline-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const kept = r => caches.open(CACHE).then(c => c.match(r, { ignoreSearch: true }));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || !r.url.startsWith(HOME)) return;
  if (r.mode !== 'navigate') return e.respondWith(kept(r).then(x => x || fetch(r)));
  e.respondWith((async () => {
    const net = fetch(r).then(x => { if (!x.ok) throw x; return x; });
    net.catch(() => {});
    const slow = new Promise((_, no) => setTimeout(no, 3000));
    try { return await Promise.race([net, slow]); } catch (_) { return (await kept(r)) || (await kept(HOME)) || net; }
  })());
});
