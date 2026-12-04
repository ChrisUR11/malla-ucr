// Hitos de avance. El estado se inicializa con los datos cargados para que
// iniciar sesión no vuelva a celebrar logros que ya se habían alcanzado.
let estadoMotivacion = {
    porcentaje: null,
    ciclos: null,
    tcu: null
};

function reiniciarEstadoMotivacion() {
    estadoMotivacion = {
        porcentaje: null,
        ciclos: null,
        tcu: null
    };
}

function lanzarConfetiLogro(final = false) {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    document.getElementById('confeti-logro')?.remove();
    const capa = document.createElement('div');
    capa.id = 'confeti-logro';
    capa.className = 'confeti-logro';
    capa.setAttribute('aria-hidden', 'true');

    const colores = ['#0c5d91', '#5ab1df', '#46a576', '#f0c75e', '#e78372', '#8975d3'];
    const cantidad = final ? 88 : 46;
    for (let indice = 0; indice < cantidad; indice += 1) {
        const pieza = document.createElement('span');
        pieza.className = 'confeti-logro-pieza';
        pieza.style.left = `${Math.random() * 100}%`;
        pieza.style.setProperty('--confeti-color', colores[indice % colores.length]);
        pieza.style.setProperty('--confeti-duracion', `${2.1 + Math.random() * 1.2}s`);
        pieza.style.setProperty('--confeti-retardo', `${Math.random() * 0.35}s`);
        pieza.style.setProperty('--confeti-deriva', `${Math.round((Math.random() - 0.5) * 240)}px`);
        pieza.style.setProperty('--confeti-giro', `${Math.round((Math.random() - 0.5) * 1000)}deg`);
        pieza.style.width = `${6 + Math.round(Math.random() * 6)}px`;
        pieza.style.height = `${9 + Math.round(Math.random() * 8)}px`;
        pieza.style.borderRadius = indice % 3 === 0 ? '50%' : '2px';
        capa.appendChild(pieza);
    }

    document.body.appendChild(capa);
    window.setTimeout(() => capa.remove(), 3800);
}

function celebrarLogro(titulo, mensaje, { final = false } = {}) {
    document.querySelectorAll('.toast-logro').forEach(toast => toast.remove());

    const toast = document.createElement('div');
    toast.className = `toast-notificacion toast-logro${final ? ' toast-logro-final' : ''}`;
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');

    const encabezado = document.createElement('strong');
    encabezado.textContent = titulo;
    const detalle = document.createElement('span');
    detalle.textContent = mensaje;
    toast.append(encabezado, detalle);
    document.body.appendChild(toast);

    window.setTimeout(() => {
        toast.classList.add('oculto');
        window.setTimeout(() => toast.remove(), 350);
    }, 4500);

    lanzarConfetiLogro(final);
}

function verificarLogros(resumen, resumenCiclos) {
    const porcentajeActual = Number(resumen.porcentajeAvance) || 0;
    const idCarrera = obtenerSeccionCarrera()?.id;
    if (!idCarrera || obtenerSeccionActiva()?.id !== idCarrera) return;

    if (estadoMotivacion.porcentaje === null) {
        estadoMotivacion.porcentaje = porcentajeActual;
        estadoMotivacion.ciclos = resumenCiclos.map(ciclo =>
            ciclo.creditosAprobados === ciclo.totalCreditos && ciclo.totalCreditos > 0
        );
        return;
    }

    const logros = [];
    let carreraCompleta = false;
    [25, 50, 75, 100].forEach(hito => {
        if (estadoMotivacion.porcentaje < hito && porcentajeActual >= hito) {
            if (hito === 25) logros.push('Alcanzaste el 25% de la malla.');
            else if (hito === 50) logros.push('Llegaste a la mitad de la carrera.');
            else if (hito === 75) logros.push('Ya completaste el 75% de la carrera.');
            else {
                logros.push('Completaste el 100% de la malla curricular.');
                carreraCompleta = true;
            }
        }
    });

    if (!Array.isArray(estadoMotivacion.ciclos)) {
        estadoMotivacion.ciclos = resumenCiclos.map(ciclo =>
            ciclo.creditosAprobados === ciclo.totalCreditos && ciclo.totalCreditos > 0
        );
        estadoMotivacion.porcentaje = porcentajeActual;
        if (logros.length) {
            celebrarLogro(carreraCompleta ? '¡Carrera completada!' : '¡Hito de carrera!', logros.join(' '), {
                final: carreraCompleta
            });
        }
        return;
    }

    resumenCiclos.forEach((ciclo, indice) => {
        const completadoAhora = ciclo.creditosAprobados === ciclo.totalCreditos && ciclo.totalCreditos > 0;
        const completadoAntes = estadoMotivacion.ciclos[indice] === true;

        if (!completadoAntes && completadoAhora) {
            const nombreCiclo = typeof ciclo.ciclo === 'number' ? `Ciclo ${ciclo.ciclo}` : ciclo.ciclo;
            logros.push(`Completaste todas las materias del ${nombreCiclo}.`);
        }

        estadoMotivacion.ciclos[indice] = completadoAhora;
    });

    estadoMotivacion.ciclos.length = resumenCiclos.length;
    estadoMotivacion.porcentaje = porcentajeActual;

    if (logros.length) {
        celebrarLogro(
            carreraCompleta ? '¡Carrera completada!' : logros.some(logro => logro.startsWith('Completaste todas'))
                ? '¡Bloque completado!'
                : '¡Hito de carrera!',
            logros.join(' '),
            { final: carreraCompleta }
        );
    }
}

function verificarLogroTCU(horasActuales) {
    const metaHoras = obtenerMetaHorasTCU();
    const horas = Math.max(0, Number(horasActuales) || 0);
    const estadoAnterior = estadoMotivacion.tcu;

    if (!estadoAnterior || estadoAnterior.meta !== metaHoras) {
        estadoMotivacion.tcu = { horas, meta: metaHoras };
        return;
    }

    const hitosAlcanzados = [];
    for (let hito = 50; hito <= metaHoras; hito += 50) {
        if (estadoAnterior.horas < hito && horas >= hito) hitosAlcanzados.push(hito);
    }

    const completoAhora = estadoAnterior.horas < metaHoras && horas >= metaHoras;
    if (completoAhora) {
        celebrarLogro(`¡Completaste tu TCU de ${metaHoras} horas!`, 'Tu esfuerzo ya llegó a la meta.', { final: true });
    } else if (hitosAlcanzados.length) {
        const detalle = hitosAlcanzados.map(hito => `${hito} horas`).join(' y ');
        celebrarLogro('¡Hito de TCU alcanzado!', `Llegaste a ${detalle}. Sigue así.`);
    }

    estadoMotivacion.tcu = { horas, meta: metaHoras };
}
