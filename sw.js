// Service worker da Garagem da Família Delgado Rocha.
// Estratégias:
//  - HTML, CSS e JS: rede primeiro com limite de 3 s; se a rede estiver lenta ou cair, usa a cópia local.
//    (Sempre a versão mais nova com internet boa; abre rápido mesmo com 3G ruim ou sem sinal.)
//  - Ícones e manifesto: cache primeiro, atualizados em segundo plano (mudam raramente).
const CACHE = 'garagem-v4-66-3';
const SHELL = [
  './js/camera.js?v=4.66.3',
  './js/replay.js?v=4.66.3',
  './js/festa.js?v=4.66.3', './css/festa.css?v=4.66.3',
  './', './index.html', './ver.html', './mapa.html', './fonts/ModoDanger.woff2', './js/mapa-embed.js?v=4.66.3', './js/mapa-embed-tela.js?v=4.66.3', './css/ver.css?v=4.66.3', './js/ver.js?v=4.66.3', './js/inicio-mapa.js?v=4.66.3', './css/inicio-mapa.css?v=4.66.3', './js/voz.js?v=4.66.3', './js/voz-capta.js?v=4.66.3', './css/app.css?v=4.66.3', './js/app.js?v=4.66.3', './js/cars.js?v=4.66.3', './js/mapstyle.js?v=4.66.3', './js/view3d.js?v=4.66.3', './js/cidade.js?v=4.66.3', './js/sensores.js?v=4.66.3', './js/nav.js?v=4.66.3', './js/garagem.js?v=4.66.3', './js/jogo.js?v=4.66.3', './js/viagem.js?v=4.66.3', './js/chaves.js?v=4.66.3', './js/showroom.js?v=4.66.3', './js/vendor/earcut.js?v=3.3.0', './js/vendor/maplibre-gl-csp.js?v=5.24.2', './js/vendor/maplibre-gl-csp-worker.js', './js/vendor/leaflet-maplibre-gl.js?v=0.1.4', './css/vendor/maplibre-gl.css?v=5.24.2', './css/cars.css?v=4.66.3', './js/theme-boot.js?v=4.66.3', './js/vendor/leaflet.js?v=1.9.4', './css/vendor/leaflet.css?v=1.9.4', './fonts/GaragemCronometro.woff2',
  './manifest.webmanifest', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png',
  './audio/acima-1.mp3', './audio/acima-2.mp3', './audio/acima-3.mp3', './audio/acima-4.mp3', './audio/acima-5.mp3', './audio/atras-1.mp3', './audio/atras-2.mp3', './audio/pos-1.mp3', './audio/pos-2.mp3', './audio/pos-3.mp3', './audio/voando-1.mp3', './audio/voando-2.mp3', './audio/voando-3.mp3', './audio/tolerancia-vazia.mp3', './audio/final-bom.mp3', './audio/final-ruim.mp3', './audio/corrida-cancelada.mp3', './pistas/fundo.jpg', './pistas/c1.webp', './pistas/c2.webp', './pistas/c3.webp'
];
const TF_AUDIO = ['./audio/tf/fam-caren-calma-1.mp3','./audio/tf/fam-caleb-calma-1.mp3','./audio/tf/fam-antelmo-calma-1.mp3','./audio/tf/fam-antelmo-brava-1.mp3','./audio/tf/fam-antelmo-brava-2.mp3','./audio/tf/fam-caleb-brava-1.mp3','./audio/tf/fam-caren-brava-1.mp3','./audio/chave.mp3','./audio/tf/pt-BR-pass-1.mp3','./audio/tf/pt-BR-pass-2.mp3','./audio/tf/pt-BR-passed-1.mp3','./audio/tf/pt-BR-passed-2.mp3','./audio/tf/pt-BR-angry-1.mp3','./audio/tf/pt-BR-angry-2.mp3','./audio/tf/en-GB-pass-1.mp3','./audio/tf/en-GB-pass-2.mp3','./audio/tf/en-GB-passed-1.mp3','./audio/tf/en-GB-passed-2.mp3','./audio/tf/en-GB-angry-1.mp3','./audio/tf/en-GB-angry-2.mp3','./audio/tf/de-DE-pass-1.mp3','./audio/tf/de-DE-pass-2.mp3','./audio/tf/de-DE-passed-1.mp3','./audio/tf/de-DE-passed-2.mp3','./audio/tf/de-DE-angry-1.mp3','./audio/tf/de-DE-angry-2.mp3','./audio/tf/fr-FR-pass-1.mp3','./audio/tf/fr-FR-pass-2.mp3','./audio/tf/fr-FR-passed-1.mp3','./audio/tf/fr-FR-passed-2.mp3','./audio/tf/fr-FR-angry-1.mp3','./audio/tf/fr-FR-angry-2.mp3','./audio/tf/ja-JP-pass-1.mp3','./audio/tf/ja-JP-pass-2.mp3','./audio/tf/ja-JP-passed-1.mp3','./audio/tf/ja-JP-passed-2.mp3','./audio/tf/ja-JP-angry-1.mp3','./audio/tf/ja-JP-angry-2.mp3','./audio/tf/pt-PT-pass-1.mp3','./audio/tf/pt-PT-pass-2.mp3','./audio/tf/pt-PT-passed-1.mp3','./audio/tf/pt-PT-passed-2.mp3','./audio/tf/pt-PT-angry-1.mp3','./audio/tf/pt-PT-angry-2.mp3','./audio/tf/tia-pass-1.mp3','./audio/tf/tia-pass-2.mp3','./audio/tf/tia-passed-1.mp3','./audio/tf/tia-passed-2.mp3','./audio/tf/tia-angry-1.mp3','./audio/tf/tia-angry-2.mp3','./audio/tf/caminhao-pass-1.mp3','./audio/tf/caminhao-pass-2.mp3','./audio/tf/caminhao-passed-1.mp3','./audio/tf/caminhao-passed-2.mp3','./audio/tf/caminhao-angry-1.mp3','./audio/tf/caminhao-angry-2.mp3','./audio/tf/surfista-pass-1.mp3','./audio/tf/surfista-pass-2.mp3','./audio/tf/surfista-passed-1.mp3','./audio/tf/surfista-passed-2.mp3','./audio/tf/surfista-angry-1.mp3','./audio/tf/surfista-angry-2.mp3','./audio/tf/italiano-pass-1.mp3','./audio/tf/italiano-pass-2.mp3','./audio/tf/italiano-passed-1.mp3','./audio/tf/italiano-passed-2.mp3','./audio/tf/italiano-angry-1.mp3','./audio/tf/italiano-angry-2.mp3','./audio/tf/argentino-pass-1.mp3','./audio/tf/argentino-pass-2.mp3','./audio/tf/argentino-passed-1.mp3','./audio/tf/argentino-passed-2.mp3','./audio/tf/argentino-angry-1.mp3','./audio/tf/argentino-angry-2.mp3','./audio/tf/vovo-pass-1.mp3','./audio/tf/vovo-pass-2.mp3','./audio/tf/vovo-passed-1.mp3','./audio/tf/vovo-passed-2.mp3','./audio/tf/vovo-angry-1.mp3','./audio/tf/vovo-angry-2.mp3','./audio/tf/gaucho-pass-1.mp3','./audio/tf/gaucho-pass-2.mp3','./audio/tf/gaucho-passed-1.mp3','./audio/tf/gaucho-passed-2.mp3','./audio/tf/gaucho-angry-1.mp3','./audio/tf/gaucho-angry-2.mp3','./audio/tf/nordestina-pass-1.mp3','./audio/tf/nordestina-pass-2.mp3','./audio/tf/nordestina-passed-1.mp3','./audio/tf/nordestina-passed-2.mp3','./audio/tf/nordestina-angry-1.mp3','./audio/tf/nordestina-angry-2.mp3','./audio/tf/locutor-pass-1.mp3','./audio/tf/locutor-pass-2.mp3','./audio/tf/locutor-passed-1.mp3','./audio/tf/locutor-passed-2.mp3','./audio/tf/locutor-angry-1.mp3','./audio/tf/locutor-angry-2.mp3','./audio/tf/pamonha-pass-1.mp3','./audio/tf/pamonha-pass-2.mp3','./audio/tf/pamonha-passed-1.mp3','./audio/tf/pamonha-passed-2.mp3','./audio/tf/pamonha-angry-1.mp3','./audio/tf/pamonha-angry-2.mp3','./audio/tf/coach-pass-1.mp3','./audio/tf/coach-pass-2.mp3','./audio/tf/coach-passed-1.mp3','./audio/tf/coach-passed-2.mp3','./audio/tf/coach-angry-1.mp3','./audio/tf/coach-angry-2.mp3','./audio/tf/influencer-pass-1.mp3','./audio/tf/influencer-pass-2.mp3','./audio/tf/influencer-passed-1.mp3','./audio/tf/influencer-passed-2.mp3','./audio/tf/influencer-angry-1.mp3','./audio/tf/influencer-angry-2.mp3']; // falas dos carrinhos
const NETWORK_TIMEOUT_MS = 3000;
// músicas de festa (uns 3 MB cada): só são baixadas de antemão na época delas
const MES = new Date().getMonth(); // 11 = dezembro, 0 = janeiro
const MUSICA_FESTA = [...(MES >= 10 ? ['./audio/tema-natal-dia.mp3', './audio/tema-natal-noite.mp3'] : []), ...(MES === 11 || MES === 0 ? ['./audio/tema-anonovo-dia.mp3', './audio/tema-anonovo-noite.mp3'] : [])];

// imagens dos carros (10 corredores e 10 de passeio × 8 cores, 10 exóticos de cor única), dos velocímetros e o fogo, para funcionar sem internet
const CAR_IMG = ['r', 't'].flatMap(k => [...Array(10).keys()].flatMap(m => [...Array(8).keys()].map(c => `./cars/${k}${m}-${c}.webp`))).concat([...Array(15).keys()].map(m => `./cars/r${m + 10}-0.webp`), [...Array(15).keys()].map(m => `./cars/v/r${m + 10}.webp`), ['./fx/chave.webp', './fx/selo.webp'], [...Array(20).keys()].map(m => `./vel/${m}.webp`), './cars/v/r0.webp', './cars/v/r1.webp', './cars/v/r2.webp', './cars/v/r3.webp', './cars/v/r4.webp', './cars/v/r5.webp', './cars/v/r6.webp', './cars/v/r7.webp', './cars/v/r8.webp', './cars/v/r9.webp', './cars/v/t0.webp', './cars/v/t1.webp', './cars/v/t2.webp', './cars/v/t3.webp', './cars/v/t4.webp', './cars/v/t5.webp', './cars/v/t6.webp', './cars/v/t7.webp', './cars/v/t8.webp', './cars/v/t9.webp', './tex/fachada.webp', './tex/vidro.webp', './tex/casas.webp', './tex/asfalto.webp', './tex/cidade.webp', './tex/mobilia.webp', './tex/moedas.webp', './fx/fogo.png');
self.addEventListener('install', event => {
  // músicas e base de radares são grandes: ficam guardadas para uso sem internet, mas uma falha nelas não impede a instalação
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)
    .then(() => Promise.all(['/AzureHUB/shared/ponte.js', '/AzureHUB/js/files.js', './radares/ajustes.json', ...MUSICA_FESTA, './audio/tema-menu.mp3', './audio/tema-menu-2.mp3', './audio/tema-neon.mp3', './audio/tema-noite-1.mp3', './audio/tema-noite-2.mp3', './audio/tema-madrugada.mp3', './audio/tema-fim.mp3', './audio/tema-chefe.mp3', './audio/perfect.mp3', './audio/tema-perfect.mp3', './radares/base.json', './audio/narr/valendo.mp3','./audio/narr/km5.mp3','./audio/narr/km10.mp3','./audio/narr/moedas50.mp3','./audio/narr/moedas100.mp3','./audio/narr/tolerancia.mp3','./audio/narr/limpo.mp3','./audio/narr/parado.mp3','./audio/narr/recorde.mp3','./audio/largada.mp3','./fx/cura-carro.png','./fx/cura-linha.png','./fx/boost.png','./fx/raio.png','./audio/largada-go.mp3','./audio/tolerancia-25.mp3','./audio/tolerancia-5.mp3','./audio/cura-inicio.mp3','./audio/cura-meio.mp3','./audio/cura-fim.mp3', ...TF_AUDIO, ...CAR_IMG, './audio/nav/dir-ja.mp3','./audio/nav/dir-50.mp3','./audio/nav/dir-100.mp3','./audio/nav/dir-200.mp3','./audio/nav/dir-300.mp3','./audio/nav/dir-500.mp3','./audio/nav/esq-ja.mp3','./audio/nav/esq-50.mp3','./audio/nav/esq-100.mp3','./audio/nav/esq-200.mp3','./audio/nav/esq-300.mp3','./audio/nav/esq-500.mp3','./audio/nav/mdir-ja.mp3','./audio/nav/mdir-50.mp3','./audio/nav/mdir-100.mp3','./audio/nav/mdir-200.mp3','./audio/nav/mdir-300.mp3','./audio/nav/mdir-500.mp3','./audio/nav/mesq-ja.mp3','./audio/nav/mesq-50.mp3','./audio/nav/mesq-100.mp3','./audio/nav/mesq-200.mp3','./audio/nav/mesq-300.mp3','./audio/nav/mesq-500.mp3','./audio/nav/ret-ja.mp3','./audio/nav/ret-50.mp3','./audio/nav/ret-100.mp3','./audio/nav/ret-200.mp3','./audio/nav/ret-300.mp3','./audio/nav/ret-500.mp3','./audio/nav/fim-ja.mp3','./audio/nav/fim-50.mp3','./audio/nav/fim-100.mp3','./audio/nav/fim-200.mp3','./audio/nav/fim-300.mp3','./audio/nav/fim-500.mp3','./audio/nav/recalc.mp3','./audio/nav/inicio.mp3','./audio/nav/multa.mp3','./audio/nav/advertencia.mp3','./audio/nav/rot0-ja.mp3','./audio/nav/rot0-50.mp3','./audio/nav/rot0-100.mp3','./audio/nav/rot0-200.mp3','./audio/nav/rot0-300.mp3','./audio/nav/rot0-500.mp3','./audio/nav/rot1-ja.mp3','./audio/nav/rot1-50.mp3','./audio/nav/rot1-100.mp3','./audio/nav/rot1-200.mp3','./audio/nav/rot1-300.mp3','./audio/nav/rot1-500.mp3','./audio/nav/rot2-ja.mp3','./audio/nav/rot2-50.mp3','./audio/nav/rot2-100.mp3','./audio/nav/rot2-200.mp3','./audio/nav/rot2-300.mp3','./audio/nav/rot2-500.mp3','./audio/nav/rot3-ja.mp3','./audio/nav/rot3-50.mp3','./audio/nav/rot3-100.mp3','./audio/nav/rot3-200.mp3','./audio/nav/rot3-300.mp3','./audio/nav/rot3-500.mp3','./audio/nav/rot4-ja.mp3','./audio/nav/rot4-50.mp3','./audio/nav/rot4-100.mp3','./audio/nav/rot4-200.mp3','./audio/nav/rot4-300.mp3','./audio/nav/rot4-500.mp3','./audio/nav/rot5-ja.mp3','./audio/nav/rot5-50.mp3','./audio/nav/rot5-100.mp3','./audio/nav/rot5-200.mp3','./audio/nav/rot5-300.mp3','./audio/nav/rot5-500.mp3','./audio/nav/rot6-ja.mp3','./audio/nav/rot6-50.mp3','./audio/nav/rot6-100.mp3','./audio/nav/rot6-200.mp3','./audio/nav/rot6-300.mp3','./audio/nav/rot6-500.mp3'].map(u => cache.add(u).catch(() => {}))))).then(() => self.skipWaiting()));
});

// Só apaga caches da própria Garagem: outros apps do mesmo endereço (ex.: Registro de Ponto) dividem o mesmo armazenamento.
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('garagem-') && !k.startsWith('garagem-safe-') && k !== CACHE && k !== 'garagem-compartilhado' && !k.startsWith('garagem-vias')).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isStatic(url) {
  return /\.(png|svg|webmanifest|ico|mp3|jpg|webp)$/i.test(url.pathname);
}

function fromNetworkWithTimeout(req) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT_MS);
    fetch(req).then(res => { clearTimeout(timer); resolve(res); }, err => { clearTimeout(timer); reject(err); });
  });
}

function offlineFallback(req) {
  return caches.match(req, { ignoreSearch: false })
    .then(hit => hit || caches.match(req, { ignoreSearch: true }))
    .then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
}

self.addEventListener('fetch', event => {
  const req = event.request;
  // arquivo enviado pelo "Compartilhar" do celular: fica guardado no aparelho até o app abrir o formulário de documento
  if (req.method === 'POST' && new URL(req.url).pathname.endsWith('/compartilhar')) {
    event.respondWith((async () => {
      const arquivo = (await req.formData()).get('arquivo');
      if (arquivo && arquivo.size) {
        const cache = await caches.open('garagem-compartilhado');
        await cache.put('./__compartilhado', new Response(arquivo, { headers: { 'content-type': arquivo.type, 'x-nome': encodeURIComponent(arquivo.name || 'documento') } }));
      }
      return Response.redirect('./index.html?compartilhado=1', 303);
    })());
    return;
  }
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/safe/')) return; // versão Safe, no mesmo endereço: tem o próprio service worker
  if (url.pathname.includes('/predios/')) return; // prédios em 3D: o próprio app guarda (cache garagem-vias-predios)
  if (url.pathname.includes('/numeros/')) return; // numeração das ruas: idem (cache garagem-vias-numeros)
  if (url.pathname.includes('/lugares/')) return; // bairros e cidades: o próprio app guarda (cache garagem-vias-lugares)
  if (url.pathname.includes('/postos/')) return; // postos e oficinas: o próprio app guarda (cache garagem-vias-postos)
  if (url.pathname.includes('/vias/')) return; // limites das vias: o próprio app guarda (cache garagem-vias-pack)

  if (isStatic(url)) {
    event.respondWith(
      caches.match(req).then(cached => {
        const refresh = fetch(req).then(res => {
          if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
          return res;
        }).catch(() => cached || Response.error());
        return cached || refresh;
      })
    );
    return;
  }

  event.respondWith(
    fromNetworkWithTimeout(req)
      .then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      })
      .catch(() => offlineFallback(req))
  );
});

// Toque na notificação de vencimento de documento: foca o app aberto ou abre um novo.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const open = list.find(c => 'focus' in c);
      return open ? open.focus() : self.clients.openWindow('./index.html');
    })
  );
});
