// Field Day used to live here (/Dodgy/field/). Phones that saved it still run its old offline copy, which asks for
// this file to update itself. This replacement wipes that old copy, removes itself, and reloads the page, which
// then sends people to Field Day's new address. Saved layouts are kept: they live in the browser's storage, not here.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith('dodgy-field')) await caches.delete(key);
      await self.registration.unregister();
      for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
    })(),
  );
});
