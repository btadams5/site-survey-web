// Offline support for the SAR BM app (site surveys, sales, installation, production, owner).
// With signal: always load the newest version (and keep a copy).
// Without signal (or very weak signal): use the copy saved on the phone.
const CACHE = 'sarbm-5488753270ed';
const FILES = ['./', './index.html', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './app.js', './artguide-1.jpg', './artguide-2.jpg', './artwork-guidelines.pdf', './canva-1.jpg', './canva-2.jpg', './canva-export-guide.pdf', './chan-1.jpg', './chan-2.jpg', './chan-3.jpg', './chan-4.jpg', './chan-5.jpg', './chan-6.jpg', './data-codes.js', './data-production.js', './data-sales.js', './dim-1.jpg', './dim-10.jpg', './dim-2.jpg', './dim-3.jpg', './dim-4.jpg', './dim-5.jpg', './dim-6.jpg', './dim-7.jpg', './dim-8.jpg', './dim-9.jpg', './hub.css', './hub.js', './jspdf.umd.min.js', './lb-1.jpg', './lb-2.jpg', './lb-3.jpg', './lb-4.jpg', './lb-5.jpg', './logo.png', './mon-1.jpg', './mon-2.jpg', './mon-3.jpg', './mon-4.jpg', './mon-5.jpg', './mon-6.jpg', './mon-7.jpg', './mon-8.jpg', './neon-1.jpg', './neon-2.jpg', './neon-3.jpg', './neon-4.jpg', './neon-5.jpg', './neon-6.jpg', './neon-7.jpg', './neon-8.jpg', './neon-9.jpg', './os-churches-1.jpg', './os-churches-2.jpg', './os-churches.pdf', './os-colleges-1.jpg', './os-colleges-2.jpg', './os-colleges.pdf', './os-contractors-1.jpg', './os-contractors-2.jpg', './os-contractors.pdf', './os-homebuilders-1.jpg', './os-homebuilders-2.jpg', './os-homebuilders.pdf', './os-hotels-1.jpg', './os-hotels-2.jpg', './os-hotels.pdf', './os-medical-1.jpg', './os-medical-2.jpg', './os-medical.pdf', './os-multifamily-1.jpg', './os-multifamily-2.jpg', './os-multifamily.pdf', './os-propmgmt-1.jpg', './os-propmgmt-2.jpg', './os-propmgmt.pdf', './os-publicschools-1.jpg', './os-publicschools-2.jpg', './os-publicschools.pdf', './os-restaurants-1.jpg', './os-restaurants-2.jpg', './os-restaurants.pdf', './os-retail-1.jpg', './os-retail-2.jpg', './os-retail.pdf', './os-schools-1.jpg', './os-schools-2.jpg', './os-schools.pdf', './os-sidewalk-1.jpg', './os-sidewalk.pdf', './os-venues-1.jpg', './os-venues-2.jpg', './os-venues.pdf', './owner.enc.js', './prod-10ft-seg-fabric-display.jpg', './prod-3ft-seg-fabric-display.jpg', './prod-3x65-seg-backlit-floor-display.jpg', './prod-5w-x-8h-astra-wall-kit-illuminated.jpg', './prod-8ft-seg-backlit-popup-display.jpg', './prod-deluxe-retractable.jpg', './prod-feather-angled-flag.jpg', './prod-feather-convex-flag.jpg', './prod-fitted-table-cloth.jpg', './prod-flex-steel-sidewalk-frame-24x36.jpg', './prod-folding-metal-a-frame-24x18.jpg', './prod-real-estate-rider-sign.jpg', './prod-real-estate-sign.jpg', './prod-signacade-deluxe.jpg', './prod-signacade-standard.jpg', './prod-standard-retractable.jpg', './prod-standard-table-cloth.jpg', './prod-step-and-repeat-backdrop-10x8.jpg', './prod-stretch-table-cloth.jpg', './prod-tension-fabric-stand.jpg', './prod-windmaster.jpg', './prod-x-stand.jpg', './prod-yard-sign.jpg', './pylon-1.jpg', './pylon-2.jpg', './pylon-3.jpg', './pylon-4.jpg', './pylon-5.jpg', './pylon-6.jpg', './spec-astra.jpg', './spec-astra.pdf', './spec-deluxeglo.jpg', './spec-deluxeglo.pdf', './spec-seg3ft.jpg', './spec-seg3ft.pdf', './spec-seg8ft.jpg', './spec-seg8ft.pdf', './styles.css', './win-1.jpg', './win-10.jpg', './win-2.jpg', './win-3.jpg', './win-4.jpg', './win-5.jpg', './win-6.jpg', './win-7.jpg', './win-8.jpg', './win-9.jpg'];
const NET_TIMEOUT = 3500;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const fromNet = fetch(req, { cache: 'no-cache' }).then(res => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    });
    const timeout = new Promise(r => setTimeout(() => r(null), NET_TIMEOUT));
    try {
      const res = await Promise.race([fromNet, timeout]);
      if (res) return res;
    } catch (err) { /* offline */ }
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') { const page = await cache.match('./index.html'); if (page) return page; }
    try { return await fromNet; } catch (err) { return Response.error(); }
  })());
});
