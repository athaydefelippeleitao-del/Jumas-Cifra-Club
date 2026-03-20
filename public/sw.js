// Simple service worker to enable PWA installability
const CACHE_NAME = 'jumas-cache-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Simple pass-through for now
  // In a real PWA, you might want to cache some assets here
  event.respondWith(fetch(event.request));
});
