// Service Worker mínimo para habilitar instalação PWA (Artos Validades)
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Pass-through: sempre busca dados atualizados do servidor
});

