const CACHE_GELATOART = 'gelatoart-repositor-v3';
const ASSETS_ESTATICOS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './icon.svg',
  './manifest.webmanifest'
];

// Instalação: salva os arquivos no cache e ativa a nova versão imediatamente
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_GELATOART)
      .then((cache) => cache.addAll(ASSETS_ESTATICOS))
      .then(() => self.skipWaiting())
  );
});

// Ativação: remove caches antigos e assume o controle das abas abertas
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(
        chaves
          .filter((chave) => chave !== CACHE_GELATOART)
          .map((chave) => caches.delete(chave))
      ))
      .then(() => self.clients.claim())
  );
});

// Fetch:
// - Navegação (HTML): rede primeiro, cai para o cache quando offline
// - Demais arquivos: stale-while-revalidate (responde do cache e atualiza em segundo plano)
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((resposta) => {
          const copia = resposta.clone();
          caches.open(CACHE_GELATOART).then((cache) => cache.put('./index.html', copia));
          return resposta;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((respostaCache) => {
      const daRede = fetch(request)
        .then((resposta) => {
          if (resposta.ok) {
            const copia = resposta.clone();
            caches.open(CACHE_GELATOART).then((cache) => cache.put(request, copia));
          }
          return resposta;
        })
        .catch(() => respostaCache);
      return respostaCache || daRede;
    })
  );
});

// Clique na notificação: foca ou abre o app
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((abas) => {
      const aba = abas.find((c) => 'focus' in c);
      return aba ? aba.focus() : self.clients.openWindow('./');
    })
  );
});
