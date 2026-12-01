// --- Modal de resumen académico ---
function abrirModalResumen() {
    if (!requiereSesion()) return;

    if (!mallaSeleccionada) {
        mostrarModalSeleccionMalla();
        return;
    }

    const resumen = calcularResumenProgreso();

    registrarEvento('abrir_resumen_academico', {
        creditos_aprobados: resumen.creditosAprobados,
        creditos_faltantes: resumen.creditosFaltantes,
        rango_avance: obtenerRangoAvance(resumen.porcentajeAvance)
    });

    mostrarModal('modal-resumen');
}

function cerrarModalResumen() {
    cerrarModalPorId('modal-resumen');
}

// --- Exportar resumen como imagen ---
async function exportarResumenImagen(compartir = false) {
    const areaAExportar = $('area-resumen-exportar');
    const boton = $(compartir ? 'btn-compartir-resumen' : 'btn-exportar-resumen');
    const botonesAccion = [$('btn-exportar-resumen'), $('btn-compartir-resumen')].filter(Boolean);

    if (!areaAExportar || !boton) return;
    if (typeof html2canvas !== 'function') {
        await mostrarAviso('Error', 'No se pudo cargar la herramienta para crear la imagen.');
        return;
    }

    const textoOriginal = boton.textContent;
    const deshabilitadosOriginales = botonesAccion.map(accion => accion.disabled);
    boton.textContent = compartir ? 'Preparando…' : 'Generando imagen…';
    botonesAccion.forEach(accion => { accion.disabled = true; });

    try {
        const canvas = await html2canvas(areaAExportar, {
            backgroundColor: document.documentElement.getAttribute('data-bs-theme') === 'dark' ? '#1e1e1e' : '#ffffff',
            scale: 2
        });

        const nombreArchivo = 'Resumen_Academico_MallasUCR.png';
        if (compartir) {
            await compartirCanvasComoImagen(canvas, nombreArchivo, 'Resumen académico');
        } else {
            const enlace = document.createElement('a');
            enlace.download = nombreArchivo;
            enlace.href = canvas.toDataURL('image/png');
            enlace.click();
        }
    } catch (error) {
        console.error('Error al generar la imagen:', error);
        await mostrarAviso('Error', 'Hubo un problema al generar la imagen. Intenta de nuevo.');
    } finally {
        boton.textContent = textoOriginal;
        botonesAccion.forEach((accion, indice) => {
            accion.disabled = deshabilitadosOriginales[indice];
        });
    }
}
