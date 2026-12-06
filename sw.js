const CACHE_NAME = 'be-hoc-vui-v6';
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-512-maskable.png",
  "./favicon.png",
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
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok && new URL(req.url).origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
