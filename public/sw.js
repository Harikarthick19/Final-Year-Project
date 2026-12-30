/* LogiCore Voice Connect Service Worker (Web Push + Call Notification Routing) */

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {
    title: "LogiCore — Incoming Verification Call",
    body: "Your warehouse has assigned a new shipment. Tap to answer.",
    url: "/driver/connect",
    call_id: "incoming-call",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    } catch {
      const txt = event.data.text();
      if (txt) data.body = txt;
    }
  }

  const options = {
    body: data.body,
    icon: "/icon-192.svg",
    badge: "/icon-192.svg",
    tag: data.call_id ? `logicore-call-${data.call_id}` : "logicore-call",
    renotify: true,
    requireInteraction: true,
    vibrate: [400, 180, 400, 180, 600],
    data: {
      url: data.url || "/driver/connect",
      call_id: data.call_id,
    },
    actions: [
      { action: "open_call", title: "Answer Call" },
      { action: "dismiss", title: "Dismiss" },
    ],
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "dismiss") return;

  const targetUrl =
    (event.notification.data && event.notification.data.url) || "/driver/connect";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientsList) => {
        for (const client of clientsList) {
          if (client.url.includes("/driver/connect") && "focus" in client) {
            client.postMessage({
              type: "logicore:push-call-open",
              call_id: event.notification.data?.call_id,
              url: targetUrl,
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
