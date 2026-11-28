// Minimal service worker: makes the app installable and serves an offline notice.
// Submission texts are never cached (confidentiality) — navigations go to the network.
const OFFLINE = "/offline.html";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open("petach-v1").then((c) => c.addAll([OFFLINE, "/icons/icon.svg"])));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
  }
});
