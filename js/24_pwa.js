(function registrarAplicacionPWA() {
    function mostrarBotonesCompartir() {
        if (!puedeCompartirCapturas()) return;
        document.querySelectorAll('[data-compartir-captura]').forEach(boton => {
            boton.hidden = false;
        });
    }

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', mostrarBotonesCompartir, { once: true });
    } else {
        mostrarBotonesCompartir();
    }

    if (!("serviceWorker" in navigator)) return;

    const controladorInicial = Boolean(navigator.serviceWorker.controller);
    let yaTeniaControlador = controladorInicial;
    const aviso = document.getElementById('pwa-aviso-actualizacion');
    const botonActualizar = document.getElementById('pwa-actualizar-ahora');
    const botonCerrar = document.getElementById('pwa-actualizacion-despues');

    function mostrarAvisoActualizacion() {
        if (aviso) aviso.hidden = false;
    }

    navigator.serviceWorker.addEventListener('controllerchange', function () {
        // El primer controlador se instala por primera vez y no es una actualización.
        if (!yaTeniaControlador) {
            yaTeniaControlador = true;
            return;
        }
        mostrarAvisoActualizacion();
    });

    botonActualizar?.addEventListener('click', function () {
        window.location.reload();
    });

    botonCerrar?.addEventListener('click', function () {
        if (aviso) aviso.hidden = true;
    });

    window.addEventListener("load", function () {
        navigator.serviceWorker.register("./sw.js", { scope: "./" })
            .then(function (registro) {
                // Detecta una versión que haya quedado en espera antes de abrir la página.
                if (controladorInicial && registro.waiting) mostrarAvisoActualizacion();
            })
            .catch(function (error) {
                console.warn("No se pudo preparar el modo instalable:", error);
            });
    });

})();
