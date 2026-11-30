// Chargé par le service worker (voir workbox.importScripts dans vite.config.ts).
// Dans l'APK, l'appli est servie depuis https://localhost (sans numéro de port) : le service
// worker y est inutile et gardait l'ancienne version de l'appli après une mise à jour.
// Dès qu'il s'active dans l'APK, il se désinscrit, vide ses caches et recharge les pages,
// qui utilisent alors directement les fichiers de l'APK. Sur le site web, il ne fait rien.
if (self.location.hostname === 'localhost' && self.location.port === '') {
  self.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        await self.clients.claim();
        await self.registration.unregister();
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
        const windows = await self.clients.matchAll({ type: 'window' });
        windows.forEach((client) => client.navigate(client.url));
      })(),
    );
  });
}
