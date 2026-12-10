const CACHE_NAME = 'be-hoc-vui-v13';
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-512-maskable.png",
  "./favicon.png",
  "./src/assets/images/story_bunny_one_1796909970744.jpg",
  "./src/assets/images/story_bunny_pull_1796911243859.jpg",
  "./src/assets/images/story_bunny_two_1796909970219.jpg",
  "./src/assets/images/story_bunny_wash_1796911246807.jpg",
  "./src/assets/images/story_bunny_three_1796909971034.jpg",
  "./src/assets/images/story_bunny_sunset_1796911247195.jpg",
  "./src/assets/images/story_duck_one_1796909970725.jpg",
  "./src/assets/images/story_duck_encourage_1796911248402.jpg",
  "./src/assets/images/story_duck_two_1796909975694.jpg",
  "./src/assets/images/story_duck_splash_1796911249744.jpg",
  "./src/assets/images/story_duck_three_1796909972827.jpg",
  "./src/assets/images/story_duck_hug_1796911245061.jpg",
  "./animals/dog.webp",
  "./animals/cat.webp",
  "./animals/chick.webp",
  "./animals/rooster.webp",
  "./animals/hen.webp",
  "./animals/duck.webp",
  "./animals/goose.webp",
  "./animals/pig.webp",
  "./animals/cow.webp",
  "./animals/buffalo.webp",
  "./animals/sheep.webp",
  "./animals/goat.webp",
  "./animals/horse.webp",
  "./animals/rabbit.webp",
  "./animals/hamster.webp",
  "./animals/lion.webp",
  "./animals/tiger.webp",
  "./animals/elephant.webp",
  "./animals/giraffe.webp",
  "./animals/zebra.webp",
  "./animals/monkey.webp",
  "./animals/panda.webp",
  "./animals/bear.webp",
  "./animals/kangaroo.webp",
  "./animals/deer.webp",
  "./animals/fox.webp",
  "./animals/owl.webp",
  "./animals/squirrel.webp",
  "./animals/penguin.webp",
  "./animals/koala.webp",
  "./animals/otter.webp",
  "./animals/hedgehog.webp",
  "./animals/frog.webp",
  "./animals/turtle.webp",
  "./animals/crocodile.webp",
  "./animals/camel.webp",
  "./animals/ostrich.webp",
  "./animals/peacock.webp",
  "./animals/hippo.webp",
  "./animals/rhino.webp",
  "./animals/gorilla.webp",
  "./animals/chimpanzee.webp",
  "./animals/seal.webp",
  "./animals/dolphin.webp",
  "./animals/whale.webp",
  "./animals/shark.webp",
  "./animals/crab.webp",
  "./animals/octopus.webp",
  "./animals/seahorse.webp"
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Network-First for HTML navigations, API routes, and story audio so updates appear immediately
  const isHtmlOrAudio =
    req.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('.html') ||
    url.pathname.includes('/audio/') ||
    url.pathname.includes('/api/');

  if (isHtmlOrAudio) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && !url.pathname.includes('/api/')) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  // Cache-First for static image & icon assets
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
