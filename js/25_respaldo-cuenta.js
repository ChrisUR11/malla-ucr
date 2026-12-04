const FORMATO_RESPALDO_MALLA = 'malla-ucr-respaldo';
const VERSION_RESPALDO_MALLA = 1;
const MAX_BYTES_RESPALDO_MALLA = 20 * 1024 * 1024;
const ESTADOS_CURSO_RESPALDO = new Set([
    'aprobado', 'nota', 'heredado', 'origenes', 'ignorarEnCalculo', 'enPeriodo'
]);
let operacionRespaldoEnCurso = false;

function actualizarEstadoRespaldo(mensaje) {
    const estado = $('respaldo-estado');
    if (!estado) return;
    estado.textContent = mensaje || '';
    estado.hidden = !mensaje;
}

function codificarBase64Respaldo(bytes) {
    let binario = '';
    const tamanoBloque = 0x8000;
    for (let inicio = 0; inicio < bytes.length; inicio += tamanoBloque) {
        binario += String.fromCharCode(...bytes.subarray(inicio, inicio + tamanoBloque));
    }
    return btoa(binario);
}

function decodificarBase64Respaldo(texto) {
    let binario;
    try {
        binario = atob(texto);
    } catch {
        throw new Error('El respaldo contiene una foto dañada.');
    }
    const bytes = new Uint8Array(binario.length);
    for (let indice = 0; indice < binario.length; indice += 1) {
        bytes[indice] = binario.charCodeAt(indice);
    }
    return bytes;
}

function leerArchivoTextoRespaldo(archivo) {
    if (typeof archivo.text === 'function') return archivo.text();
    return new Promise((resolve, reject) => {
        const lector = new FileReader();
        lector.onload = () => resolve(String(lector.result || ''));
        lector.onerror = () => reject(lector.error || new Error('No se pudo leer el archivo.'));
        lector.readAsText(archivo, 'UTF-8');
    });
}

function datosCuentaParaRespaldo(datos) {
    const plazo = normalizarPlazoTCU(datos.plazoTCU);
    const metaHoras = Number(datos.totalHorasTCU) === 150 ? 150 : plazo.totalHoras;
    plazo.totalHoras = metaHoras;
    return {
        mallaSeleccionada: datos.mallaSeleccionada || null,
        estadoCursos: datos.estadoCursos && typeof datos.estadoCursos === 'object' &&
            !Array.isArray(datos.estadoCursos) ? copiarDatos(datos.estadoCursos) : {},
        bitacoraTCU: Array.isArray(datos.bitacoraTCU) ? copiarDatos(datos.bitacoraTCU) : [],
        nombreTCU: typeof datos.nombreTCU === 'string' ? datos.nombreTCU : '',
        plazoTCU: plazo,
        totalHorasTCU: metaHoras,
        temaOscuro: datos.temaOscuro === true
    };
}

async function fotosParaRespaldo(uid, entradas) {
    const entradasVigentes = new Set(entradas.map(entrada => entrada.id).filter(Boolean));
    const coleccion = coleccionFotosTCU(uid);
    const remotas = await coleccion.get({ source: 'server' });
    let locales = [];
    let pudoLeerLocales = true;
    try {
        locales = await consultarFotosTCU('porUsuario', uid);
    } catch (error) {
        // Si este navegador no tiene IndexedDB disponible, las fotos remotas
        // siguen disponibles, pero no se debe presentar como copia completa.
        pudoLeerLocales = false;
        console.warn('No se pudieron leer las fotos locales pendientes:', error);
    }
    const fotosPorId = new Map();
    const idsEliminados = new Set();

    remotas.docs.forEach(documento => {
        const foto = documento.data();
        if (foto.eliminada) {
            idsEliminados.add(documento.id);
            return;
        }
        if (!entradasVigentes.has(foto.entradaId) || !foto.bytes?.toUint8Array) return;
        fotosPorId.set(documento.id, {
            id: documento.id,
            entradaId: foto.entradaId,
            nombre: typeof foto.nombre === 'string' ? foto.nombre : 'foto-tcu.jpg',
            creadaEn: Number(foto.creadaEn) || Date.now(),
            bytes: foto.bytes.toUint8Array()
        });
    });

    locales.forEach(foto => {
        if (!entradasVigentes.has(foto.entradaId) || idsEliminados.has(foto.id) ||
            fotosPorId.has(foto.id) || !(foto.blob instanceof Blob)) return;
        fotosPorId.set(foto.id, {
            id: foto.id,
            entradaId: foto.entradaId,
            nombre: typeof foto.nombre === 'string' ? foto.nombre : 'foto-tcu.jpg',
            creadaEn: Number(foto.creadaEn) || Date.now(),
            blob: foto.blob
        });
    });

    if (!pudoLeerLocales) return { demasiadoGrande: true, fotos: [], faltanLocales: true };

    const lista = [...fotosPorId.values()];
    const bytesEstimados = lista.reduce((total, foto) => {
        const longitud = foto.bytes?.length ?? foto.blob?.size ?? 0;
        return total + Math.ceil(longitud / 3) * 4 + 500;
    }, 0);
    if (bytesEstimados > MAX_BYTES_RESPALDO_MALLA - 512 * 1024) {
        return { demasiadoGrande: true, fotos: [], faltanLocales: false };
    }

    const fotos = [];
    for (const foto of lista) {
        const bytes = foto.bytes || new Uint8Array(await foto.blob.arrayBuffer());
        if (bytes.length === 0 || bytes.length > 600 * 1024) {
            throw new Error(`La foto “${foto.nombre}” no tiene un tamaño válido para incluirla.`);
        }
        fotos.push({
            id: foto.id,
            entradaId: foto.entradaId,
            nombre: foto.nombre.slice(0, 160),
            creadaEn: foto.creadaEn,
            tipo: 'image/jpeg',
            base64: codificarBase64Respaldo(bytes)
        });
    }
    return { demasiadoGrande: false, fotos, faltanLocales: false };
}

function descargarArchivoRespaldo(datos, fotos, fotosIncluidas) {
    const respaldo = {
        formato: FORMATO_RESPALDO_MALLA,
        version: VERSION_RESPALDO_MALLA,
        creadoEn: new Date().toISOString(),
        datos,
        fotosIncluidas,
        fotosTCU: fotosIncluidas ? fotos : []
    };
    const contenido = JSON.stringify(respaldo, null, 2);
    const archivo = new Blob([contenido], { type: 'application/json;charset=utf-8' });
    if (archivo.size > MAX_BYTES_RESPALDO_MALLA) {
        return { demasiadoGrande: true };
    }

    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `malla-ucr-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return { demasiadoGrande: false, bytes: archivo.size, cantidadFotos: fotos.length, fotosIncluidas };
}

async function descargarRespaldoCuenta() {
    if (operacionRespaldoEnCurso) return;
    if (!requiereSesion()) return;
    if (!datosCuentaCargados) {
        await mostrarAviso('Cuenta todavía cargando', 'Espera a que termine de sincronizar antes de descargar el respaldo.');
        return;
    }

    const uid = usuarioActual.uid;
    const sesionInicial = versionSesion;
    operacionRespaldoEnCurso = true;
    const boton = $('btn-descargar-respaldo');
    actualizarEstadoRespaldo('Preparando el respaldo…');
    if (boton) {
        boton.disabled = true;
        boton.textContent = 'Preparando respaldo…';
    }

    try {
        const documento = await db.collection('usuarios').doc(uid).get({ source: 'server' });
        if (!documento.exists) throw new Error('No se encontró información para esta cuenta.');
        if (usuarioActual?.uid !== uid || versionSesion !== sesionInicial) return;

        const datos = datosCuentaParaRespaldo(documento.data());
        const resultadoFotos = await fotosParaRespaldo(uid, datos.bitacoraTCU);
        if (usuarioActual?.uid !== uid || versionSesion !== sesionInicial) return;

        let resultado = resultadoFotos.demasiadoGrande
            ? { demasiadoGrande: true }
            : descargarArchivoRespaldo(datos, resultadoFotos.fotos, true);
        if (resultado.demasiadoGrande) {
            const continuar = await mostrarConfirmacion({
                titulo: resultadoFotos.faltanLocales ? 'Fotos locales pendientes' : 'Respaldo con muchas fotos',
                mensaje: resultadoFotos.faltanLocales
                    ? 'Este navegador no pudo leer posibles fotos pendientes de sincronizar. Para evitar un respaldo incompleto, puedes crear uno más pequeño sin fotos; las pendientes seguirán en este dispositivo.'
                    : 'El archivo completo supera 20 MB. Puedes crear un respaldo más liviano con tus cursos, notas y bitácora, pero sin las fotos. Las fotos sincronizadas seguirán en tu cuenta.',
                textoAceptar: 'Crear sin fotos',
                textoCancelar: 'Cancelar'
            });
            if (!continuar || usuarioActual?.uid !== uid || versionSesion !== sesionInicial) return;
            resultado = descargarArchivoRespaldo(datos, [], false);
        }
        if (resultado.demasiadoGrande) {
            throw new Error('El archivo todavía supera el límite de 20 MB. Intenta desde otro dispositivo.');
        }

        const detalle = resultado.fotosIncluidas
            ? `Incluye tus cursos, notas, datos del TCU y ${resultado.cantidadFotos} fotos. Guarda este archivo en un lugar seguro.`
            : resultadoFotos.faltanLocales
                ? 'Incluye cursos, notas y datos del TCU, sin fotos. Las fotos sincronizadas siguen en tu cuenta y las pendientes permanecen en este dispositivo.'
                : 'Incluye tus cursos, notas y datos del TCU. Las fotos permanecen guardadas en tu cuenta. Guarda este archivo en un lugar seguro.';
        await mostrarAviso('Respaldo descargado', detalle);
    } catch (error) {
        console.error('No se pudo crear el respaldo:', error);
        await mostrarAviso('No se pudo crear el respaldo', error.message || 'Revisa tu conexión e inténtalo de nuevo.');
    } finally {
        operacionRespaldoEnCurso = false;
        actualizarEstadoRespaldo('');
        if (boton) {
            boton.disabled = false;
            boton.textContent = 'Descargar respaldo';
        }
    }
}

function seleccionarArchivoRespaldoCuenta() {
    if (operacionRespaldoEnCurso || !requiereSesion()) return;
    const archivo = $('archivo-respaldo-cuenta');
    if (!archivo) return;
    archivo.value = '';
    archivo.click();
}

function validarEstadosCursoRespaldo(valor) {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
        throw new Error('El archivo no contiene estados de cursos válidos.');
    }
    const estados = {};
    const pares = Object.entries(valor);
    if (pares.length > 5000) throw new Error('El archivo contiene demasiados estados de cursos.');

    pares.forEach(([codigo, estado]) => {
        if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(codigo) ||
            ['constructor', 'prototype', '__proto__'].includes(codigo) ||
            !estado || typeof estado !== 'object' || Array.isArray(estado)) {
            throw new Error('El archivo contiene un estado de curso inválido.');
        }
        const limpio = {};
        Object.entries(estado).forEach(([clave, valorCampo]) => {
            if (!ESTADOS_CURSO_RESPALDO.has(clave)) {
                throw new Error(`El estado del curso ${codigo} contiene un dato desconocido.`);
            }
            if (['aprobado', 'heredado', 'ignorarEnCalculo', 'enPeriodo'].includes(clave)) {
                if (typeof valorCampo !== 'boolean') throw new Error(`El estado del curso ${codigo} no es válido.`);
                limpio[clave] = valorCampo;
            } else if (clave === 'nota') {
                if (valorCampo === '' || valorCampo === null) return;
                const nota = Number(String(valorCampo).replace(',', '.'));
                if (!Number.isFinite(nota) || nota < 0 || nota > 10) {
                    throw new Error(`La nota del curso ${codigo} debe estar entre 0 y 10.`);
                }
                limpio.nota = nota;
            } else if (clave === 'origenes') {
                if (!Array.isArray(valorCampo) || valorCampo.some(origen =>
                    typeof origen !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(origen))) {
                    throw new Error(`Los cursos vinculados de ${codigo} no son válidos.`);
                }
                limpio.origenes = [...new Set(valorCampo)];
            }
        });
        estados[codigo] = limpio;
    });
    return estados;
}

function validarBitacoraRespaldo(valor, metaHoras) {
    if (!Array.isArray(valor) || valor.length > 5000) {
        throw new Error('El archivo no contiene una bitácora válida.');
    }
    const ids = new Set();
    let totalHoras = 0;
    const entradas = valor.map(entrada => {
        if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) {
            throw new Error('Una entrada de la bitácora está dañada.');
        }
        const fecha = typeof entrada.fecha === 'string' ? entrada.fecha : '';
        const actividad = typeof entrada.actividad === 'string' ? entrada.actividad.trim() : '';
        const horas = Number(entrada.horas);
        if (!fechaValida(fecha) || !actividad || actividad.length > 300 ||
            !Number.isFinite(horas) || horas <= 0 || Math.abs(horas * 2 - Math.round(horas * 2)) > 1e-9) {
            throw new Error('Una entrada tiene una fecha, actividad u horas inválidas.');
        }
        const id = typeof entrada.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(entrada.id)
            ? entrada.id : crearIdTCU();
        if (!id || ids.has(id)) throw new Error('La bitácora contiene identificadores repetidos.');
        ids.add(id);
        totalHoras += horas;
        return { id, fecha, horas: Number(horas.toFixed(1)), actividad };
    });
    if (totalHoras > metaHoras) throw new Error(`La bitácora supera la meta de ${metaHoras} horas.`);
    return entradas;
}

function validarFotosRespaldo(valor, idsEntradas, fotosIncluidas) {
    if (typeof fotosIncluidas !== 'boolean' || !Array.isArray(valor)) {
        throw new Error('La lista de fotos del respaldo no es válida.');
    }
    if (!fotosIncluidas && valor.length > 0) throw new Error('El respaldo indica que no incluye fotos, pero contiene archivos.');

    const ids = new Set();
    const porEntrada = new Map();
    return valor.map(foto => {
        if (!foto || typeof foto !== 'object' || Array.isArray(foto) ||
            typeof foto.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(foto.id) || ids.has(foto.id) ||
            typeof foto.entradaId !== 'string' || !idsEntradas.has(foto.entradaId) ||
            typeof foto.nombre !== 'string' || foto.nombre.length > 160 ||
            !Number.isSafeInteger(foto.creadaEn) || foto.tipo !== 'image/jpeg' ||
            typeof foto.base64 !== 'string' || foto.base64.length > 820_000) {
            throw new Error('El respaldo contiene una foto inválida o vinculada a otra actividad.');
        }
        const bytes = decodificarBase64Respaldo(foto.base64);
        if (bytes.length === 0 || bytes.length > 600 * 1024 ||
            bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
            throw new Error(`La foto “${foto.nombre}” no es un JPG válido o supera 600 KiB.`);
        }
        ids.add(foto.id);
        const cantidad = (porEntrada.get(foto.entradaId) || 0) + 1;
        if (cantidad > 5) throw new Error('Una actividad supera el máximo de cinco fotos.');
        porEntrada.set(foto.entradaId, cantidad);
        return {
            id: foto.id,
            entradaId: foto.entradaId,
            nombre: foto.nombre,
            creadaEn: foto.creadaEn,
            bytes
        };
    });
}

function validarRespaldoCuenta(respaldo) {
    if (!respaldo || typeof respaldo !== 'object' || Array.isArray(respaldo) ||
        respaldo.formato !== FORMATO_RESPALDO_MALLA || respaldo.version !== VERSION_RESPALDO_MALLA) {
        throw new Error('Este archivo no es un respaldo compatible de Malla UCR.');
    }
    const datos = respaldo.datos;
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
        throw new Error('El archivo no contiene los datos de la cuenta.');
    }
    const idMalla = datos.mallaSeleccionada || null;
    if (idMalla !== null && typeof idMalla !== 'string') {
        throw new Error('La malla del archivo no tiene un identificador válido.');
    }
    if (idMalla && !window.mallasDisponibles?.[idMalla]) {
        throw new Error('Esta versión no tiene cargada la malla que contiene el respaldo.');
    }
    if (datos.plazoTCU?.inicio !== undefined && typeof datos.plazoTCU.inicio !== 'string' ||
        datos.plazoTCU?.limite !== undefined && typeof datos.plazoTCU.limite !== 'string') {
        throw new Error('Las fechas del respaldo no tienen un formato válido.');
    }
    const plazo = normalizarPlazoTCU(datos.plazoTCU);
    if (datos.totalHorasTCU !== undefined && ![150, 300].includes(Number(datos.totalHorasTCU))) {
        throw new Error('La meta de horas del respaldo debe ser de 150 o 300.');
    }
    if (datos.plazoTCU?.totalHoras !== undefined && ![150, 300].includes(Number(datos.plazoTCU.totalHoras))) {
        throw new Error('La meta de horas del respaldo debe ser de 150 o 300.');
    }
    const metaRaiz = datos.totalHorasTCU === undefined ? null : Number(datos.totalHorasTCU);
    const metaPlazo = datos.plazoTCU?.totalHoras === undefined ? null : Number(datos.plazoTCU.totalHoras);
    if (metaRaiz !== null && metaPlazo !== null && metaRaiz !== metaPlazo) {
        throw new Error('La meta de horas aparece con valores distintos en el respaldo.');
    }
    const metaHoras = metaRaiz === 150 || metaPlazo === 150 ? 150 : 300;
    plazo.totalHoras = metaHoras;
    if ((plazo.inicio || plazo.limite) && (!fechaValida(plazo.inicio) || !fechaValida(plazo.limite) ||
        diaCalendarioTCU(plazo.limite) <= diaCalendarioTCU(plazo.inicio))) {
        throw new Error('Las fechas del TCU en el archivo no son válidas.');
    }
    const estadoCursosLimpio = validarEstadosCursoRespaldo(datos.estadoCursos || {});
    const bitacora = validarBitacoraRespaldo(datos.bitacoraTCU || [], metaHoras);
    if (datos.nombreTCU !== undefined && typeof datos.nombreTCU !== 'string') {
        throw new Error('El nombre del proyecto TCU no es válido.');
    }
    const nombreTCURespaldo = datos.nombreTCU || '';
    if (nombreTCURespaldo.length > 160) throw new Error('El nombre del proyecto TCU es demasiado largo.');
    if (datos.temaOscuro !== undefined && typeof datos.temaOscuro !== 'boolean') {
        throw new Error('La preferencia de tema del respaldo no es válida.');
    }
    const idsEntradas = new Set(bitacora.map(entrada => entrada.id));
    const fotosIncluidas = respaldo.fotosIncluidas;
    const fotos = validarFotosRespaldo(respaldo.fotosTCU, idsEntradas, fotosIncluidas);
    return {
        datos: {
            mallaSeleccionada: idMalla,
            estadoCursos: estadoCursosLimpio,
            bitacoraTCU: bitacora,
            nombreTCU: nombreTCURespaldo,
            plazoTCU: plazo,
            totalHorasTCU: metaHoras,
            temaOscuro: datos.temaOscuro === true
        },
        fotos,
        fotosIncluidas
    };
}

async function restaurarFotosRespaldo(uid, fotos) {
    let restauradas = 0;
    for (const [indice, foto] of fotos.entries()) {
        if (usuarioActual?.uid !== uid) throw new Error('La sesión cambió durante la restauración.');
        const boton = $('btn-restaurar-respaldo');
        const progreso = `Restaurando foto ${indice + 1} de ${fotos.length}…`;
        actualizarEstadoRespaldo(progreso);
        if (boton) boton.textContent = progreso;
        const blob = new Blob([foto.bytes], { type: 'image/jpeg' });
        const candidatoBase = {
            uid,
            entradaId: foto.entradaId,
            nombre: foto.nombre,
            creadaEn: foto.creadaEn,
            blob
        };
        const idsCandidatos = [foto.id, `respaldo-${foto.id}`];
        for (let sufijo = 2; sufijo <= 6; sufijo += 1) idsCandidatos.push(`respaldo-${foto.id}-${sufijo}`);
        let guardada = false;
        for (const id of idsCandidatos) {
            try {
                await subirFotoTCU({ ...candidatoBase, id });
                try {
                    await eliminarFotoLocalTCU(uid, foto.entradaId, foto.id);
                } catch (error) {
                    console.warn('La foto restaurada conserva una copia local:', error);
                }
                guardada = true;
                restauradas += 1;
                break;
            } catch (error) {
                if (!error.fotoEliminada) throw error;
            }
        }
        if (!guardada) throw new Error(`No se pudo restaurar la foto “${foto.nombre}”.`);
    }
    return restauradas;
}

async function procesarArchivoRespaldoCuenta(evento) {
    const input = evento.currentTarget;
    const archivo = input?.files?.[0];
    if (!archivo) return;
    if (operacionRespaldoEnCurso) return;
    if (!requiereSesion()) return;
    if (!datosCuentaCargados) {
        input.value = '';
        await mostrarAviso('Cuenta todavía cargando', 'Espera a que termine de sincronizar antes de restaurar el respaldo.');
        return;
    }
    const uidInicial = usuarioActual.uid;
    const sesionInicial = versionSesion;
    operacionRespaldoEnCurso = true;
    const boton = $('btn-restaurar-respaldo');
    actualizarEstadoRespaldo('Revisando el respaldo…');
    if (boton) {
        boton.disabled = true;
        boton.textContent = 'Revisando archivo…';
    }

    let contenido;
    let respaldo;
    try {
        if (archivo.size > MAX_BYTES_RESPALDO_MALLA) {
            throw new Error('El archivo supera 20 MB. Crea un respaldo sin fotos para restaurarlo desde el celular.');
        }
        contenido = await leerArchivoTextoRespaldo(archivo);
        respaldo = validarRespaldoCuenta(JSON.parse(contenido));
    } catch (error) {
        operacionRespaldoEnCurso = false;
        actualizarEstadoRespaldo('');
        if (boton) {
            boton.disabled = false;
            boton.textContent = 'Restaurar respaldo';
        }
        input.value = '';
        await mostrarAviso('Respaldo no válido', error.message || 'No se pudo leer el archivo seleccionado.');
        return;
    }
    contenido = null;

    const mensaje = [
        `Se reemplazarán los cursos, notas, período, bitácora y ajustes de esta cuenta.`,
        `La malla del archivo es ${respaldo.datos.mallaSeleccionada
            ? obtenerNombreMalla(respaldo.datos.mallaSeleccionada) : 'sin seleccionar'}.`,
        respaldo.fotosIncluidas
            ? `Se agregarán ${respaldo.fotos.length} fotos; las fotos actuales asociadas a actividades que sigan en la bitácora se conservarán.`
            : 'El respaldo no contiene fotos; las fotos actuales asociadas a actividades que sigan en la bitácora se conservarán.',
        'La cuenta de Google no cambiará. Descarga un respaldo actual antes de continuar si quieres poder deshacer esta operación.'
    ].join(' ');

    let confirmar = false;
    actualizarEstadoRespaldo('');
    try {
        confirmar = await mostrarConfirmacion({
            titulo: 'Restaurar respaldo',
            mensaje,
            textoAceptar: 'Reemplazar mis datos',
            textoCancelar: 'Cancelar',
            peligro: true
        });
    } catch (error) {
        console.error('No se pudo confirmar la restauración:', error);
    }

    if (!confirmar || usuarioActual?.uid !== uidInicial || versionSesion !== sesionInicial) {
        operacionRespaldoEnCurso = false;
        actualizarEstadoRespaldo('');
        if (boton) {
            boton.disabled = false;
            boton.textContent = 'Restaurar respaldo';
        }
        input.value = '';
        return;
    }

    const uid = uidInicial;
    actualizarEstadoRespaldo('Restaurando datos…');
    try {
        const guardado = await transaccionDatosUsuario(
            () => respaldo.datos,
            mallaSeleccionada
        );
        if (!guardado || usuarioActual?.uid !== uid || versionSesion !== sesionInicial) return;

        if (respaldo.fotosIncluidas) {
            await restaurarFotosRespaldo(uid, respaldo.fotos);
        }
        if (usuarioActual?.uid === uid && versionSesion === sesionInicial) {
            if (typeof reiniciarEstadoMotivacion === 'function') reiniciarEstadoMotivacion();
            if (typeof renderBitacoraTCU === 'function') renderBitacoraTCU();
            actualizarEstadoRespaldo('');
            registrarEvento('restaurar_respaldo', {
                cursos_con_estado: Object.keys(respaldo.datos.estadoCursos).length,
                entradas_tcu: respaldo.datos.bitacoraTCU.length,
                fotos_incluidas: respaldo.fotosIncluidas ? respaldo.fotos.length : 0
            });
            await mostrarAviso('Respaldo restaurado', 'Tus datos se restauraron en esta cuenta.');
        }
    } catch (error) {
        console.error('Error restaurando el respaldo:', error);
        actualizarEstadoRespaldo('');
        await mostrarAviso(
            'Restauración incompleta',
            respaldo.fotosIncluidas
                ? `Los cursos y registros pueden haberse restaurado, pero hubo un problema con las fotos: ${error.message || 'revisa la conexión'}. Puedes volver a elegir el mismo archivo para reintentar.`
                : error.message || 'No se pudieron restaurar los datos. Revisa la conexión e inténtalo de nuevo.'
        );
    } finally {
        operacionRespaldoEnCurso = false;
        actualizarEstadoRespaldo('');
        if (boton) {
            boton.disabled = false;
            boton.textContent = 'Restaurar respaldo';
        }
        input.value = '';
    }
}

document.getElementById('archivo-respaldo-cuenta')?.addEventListener('change', procesarArchivoRespaldoCuenta);
