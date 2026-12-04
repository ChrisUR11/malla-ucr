const CACHE_NAME = "malla-ucr-shell-v5";
const APP_SCOPE = self.registration.scope;
const CDN_ASSETS = [
  "https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css",
  "https://www.gstatic.com/firebasejs/10.12.4/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/10.12.4/firebase-auth-compat.js",
  "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore-compat.js",
  "https://www.gstatic.com/firebasejs/10.12.4/firebase-analytics-compat.js",
  "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"
];
const SHELL_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./css/01_base-layout.css",
  "./css/02_malla-cursos.css",
  "./css/03_modales.css",
  "./css/04_resumen-tcu.css",
  "./css/05_responsive-general.css",
  "./css/06_menu-tabs.css",
  "./css/07_calculadora.css",
  "./css/08_proximos-exportar.css",
  "./css/09_movimiento-pagina.css",
  "./css/10_cursos-periodo.css",
  "./css/11_pwa.css",
  "./css/12_logros.css",
  "./mallas/mallaDisenoGrafico.js",
  "./mallas/mallaInformatica.js",
  "./mallas/mallaInformaticaNueva.js",
  "./js/01_estado.js",
  "./js/02_mallas-base.js",
  "./js/03_utilidades.js",
  "./js/04_footer.js",
  "./js/05_mallas-seleccion.js",
  "./js/06_firebase-datos.js",
  "./js/07_notas-y-ponderados.js",
  "./js/08_render-malla.js",
  "./js/09_acciones-cursos.js",
  "./js/10_modal-notas.js",
  "./js/11_resumen-y-ponderado.js",
  "./js/12_fotos-tcu.js",
  "./js/12_bitacora-tcu.js",
  "./js/13_restablecer-datos.js",
  "./js/14_auth.js",
  "./js/15_eventos-generales.js",
  "./js/16_auth-state.js",
  "./js/17_app.js",
  "./js/18_calculadora-promedio.js",
  "./js/19_proximos-cursos.js",
  "./js/20_movimiento-pagina.js",
  "./js/21_optativas.js",
  "./js/22_motivacion.js",
  "./js/23_cursos-periodo.js",
  "./js/24_pwa.js",
  "./js/25_respaldo-cuenta.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-180.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil((async function () {
    const cache = await caches.open(CACHE_NAME);
    const urls = SHELL_FILES.map(function (file) {
      return new URL(file, APP_SCOPE).href;
    });
    await cache.addAll(urls);
    await Promise.all(CDN_ASSETS.map(async function (url) {
      try {
        const request = new Request(url, { mode: "no-cors" });
        const response = await fetch(request);
        if (response.ok || response.type === "opaque") {
          await cache.put(request, response);
        }
      } catch (error) {
        // El modo sin conexión es opcional; nunca debe impedir la instalación.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", function (event) {
  event.waitUntil((async function () {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter(function (name) {
        return name.startsWith("malla-ucr-shell-") && name !== CACHE_NAME;
      })
      .map(function (name) {
        return caches.delete(name);
      }));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", function (event) {
  const request = event.request;
  if (request.method !== "GET") return;

  const requestUrl = new URL(request.url);
  const scopeUrl = new URL(APP_SCOPE);
  const perteneceALaApp = requestUrl.origin === scopeUrl.origin &&
    requestUrl.pathname.startsWith(scopeUrl.pathname);
  const esRecursoEstaticoExterno = CDN_ASSETS.includes(request.url);
  if (!perteneceALaApp && !esRecursoEstaticoExterno) return;

  event.respondWith((async function () {
    const cache = await caches.open(CACHE_NAME);

    try {
      const response = await fetch(request);
      if (response.ok && response.type !== "opaque") {
        cache.put(request, response.clone()).catch(function () {});
      }
      return response;
    } catch (error) {
      const cachedResponse = await cache.match(request, { ignoreSearch: true });
      if (cachedResponse) return cachedResponse;

      if (request.mode === "navigate") {
        const offlinePage = await cache.match(new URL("index.html", APP_SCOPE).href);
        if (offlinePage) return offlinePage;
      }

      return Response.error();
    }
  })());
});
