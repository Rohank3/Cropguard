const CACHE_NAME = 'cropguard-v3'; // Changed version to force fresh download
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  // 🟢 NEW: Cache the AI Brain so it works offline!
  './custom_model/model.json',
  './custom_model/weights.bin',
  './custom_model/labels.txt',
  // Cache your icons too (Optional but good)
  './icon-192.png',
  './icon-512.png' 
];

// ... (Keep the rest of the code exactly the same) ...

// Install Event: Cache files
self.addEventListener('install', (e) => {
  self.skipWaiting(); // Force this worker to activate immediately
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

// Activate Event: Clean up old caches
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(keyList.map((key) => {
        if (key !== CACHE_NAME) {
          return caches.delete(key);
        }
      }));
    })
  );
  return self.clients.claim(); // Take control of the page immediately
});

// Fetch Event: Serve from cache, then network
self.addEventListener('fetch', (e) => {
  e.respondWith(
    caches.match(e.request).then((response) => response || fetch(e.request))
  );
});