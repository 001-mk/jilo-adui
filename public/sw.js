/* Push notifications only: this worker caches nothing and never intercepts page requests. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "New notification" }; }
  const link = typeof data.link === "string" && data.link.startsWith("/") && !data.link.startsWith("//") ? data.link : "/";
  event.waitUntil(
    self.registration.showNotification(String(data.title || "New notification").slice(0, 120), {
      body: String(data.body || "").slice(0, 240),
      tag: data.tag || undefined,
      icon: "/favicon.svg",
      badge: "/favicon.svg",
      data: { link },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.link || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((tabs) => {
      for (const tab of tabs) if (new URL(tab.url).origin === self.location.origin) { tab.focus(); return tab.navigate(url); }
      return self.clients.openWindow(url);
    }),
  );
});
