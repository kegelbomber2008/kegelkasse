// Offline-Speicher der Kegelkasse. Bei jeder neuen Version VERSION ändern.
const VERSION = "2027-02-server20";
const DATEIEN = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-2.png", "logo.png", "logo-start.png", "badge.png",
  "app.js", "rechnen.js", "termine.js", "hilfe.js", "firebase.js", "konto.js", "bericht.js", "sicherung.js", "archivo-black.woff2"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(DATEIEN.map(u => new Request(u, {cache: "reload"}))))));
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== "kk-geteilt").map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", e => { if (e.data === "skip") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  // „Teilen → Kegelkasse“: Foto ablegen und die App öffnen (nur Android/Chrome)
  if (e.request.method === "POST" && new URL(e.request.url).pathname.endsWith("/teilen")) {
    e.respondWith((async () => {
      try { const f = (await e.request.formData()).get("bild");
        if (f) await (await caches.open("kk-geteilt")).put("bild", new Response(f, {headers: {"content-type": f.type || "image/jpeg"}})); } catch (x) {}
      return Response.redirect(new URL("./?geteilt=1", self.registration.scope).href, 303);
    })());
    return;
  }
  // nur die eigenen Dateien aus dem Speicher – Verbindungen zum Server laufen ungestört
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // und immer nur aus der eigenen Version, damit sich nie alte und neue Teile mischen
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, {ignoreSearch: true}).then(r => r || fetch(e.request).catch(() =>
    e.request.mode === "navigate" ? c.match("index.html") : Response.error()))));
});
// Mitteilungen (verschickt vom stündlichen Auftrag bei GitHub über Firebase Cloud Messaging)
self.addEventListener("push", e => {
  let d = {};
  try { const j = e.data ? e.data.json() : {}; d = j.data || j; } catch (x) { d = {text: e.data ? e.data.text() : ""}; }
  e.waitUntil(self.registration.showNotification(d.titel || "Kegelkasse", {body: d.text || "", icon: "icon-192.png", badge: "badge.png",
    tag: d.tag || "kegelkasse", data: {url: d.url || "./"}}));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const ziel = new URL(e.notification.data && e.notification.data.url || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type: "window", includeUncontrolled: true}).then(l => {
    const offen = l.find(c => c.url.startsWith(self.registration.scope));
    return offen ? offen.focus() : self.clients.openWindow(ziel);
  }));
});
