# Malla Interactiva UCR

Aplicación web estática. `index.html` carga las mallas de `mallas/`, los módulos de `js/` y los estilos de `css/`. No requiere compilación.

## Persistencia

- Firebase Authentication inicia la sesión con Google.
- Cloud Firestore guarda por usuario la malla seleccionada, cursos, notas, bitácora TCU, nombre del proyecto, meta de 150 o 300 horas, fechas opcionales de matrícula y límite del TCU y tema visual en `usuarios/{uid}`. Las fechas las ingresa el usuario y sirven para calcular días transcurridos, días restantes y horas semanales estimadas. Las cuentas anteriores sin meta explícita conservan 300 horas. El panel muestra horas registradas, sin atribuirles una aprobación administrativa.
- Los logros de cursos celebran el cierre de un bloque y cada 25 % de avance de carrera. La bitácora TCU celebra cada 50 horas y la meta configurada. Las animaciones de confeti respetan la preferencia del dispositivo por reducir movimiento.
- «Mis cursos del período» guarda la selección dentro del estado de cada curso. Los cursos permanecen seleccionados al aprobarlos o registrar sus notas y se sincronizan entre dispositivos. La captura muestra solo los cursos seleccionados que están aprobados; si no tienen nota, aparecen como «Aprobada».
- «Tomar captura» descarga imágenes PNG del avance del TCU o de los cursos del período. Las imágenes se generan en el navegador y no se suben a Firebase.
- Las fotos de la bitácora se seleccionan desde la propia página. El navegador las reduce a JPEG de hasta 600 KiB y guarda cada una en `usuarios/{uid}/fotosTCU/{fotoId}` de Firestore. Aparecen en otros dispositivos al iniciar sesión con la misma cuenta, sin tener que cargarlas en la consola de Firebase. Se permiten hasta cinco fotos por actividad.
- Las fotos guardadas por la versión anterior en IndexedDB se intentan migrar automáticamente al iniciar sesión, recuperar la conexión o abrir la bitácora. Si falla la conexión, se conservan localmente para reintentar después. Conviene verificar que las fotos aparezcan en otro dispositivo antes de borrar los datos del navegador antiguo.
- Los cambios de cursos y de actividades TCU se guardan mediante transacciones. Los cambios independientes hechos en pestañas distintas se combinan con el estado más reciente de Firestore; si dos pestañas editan el mismo curso o la misma actividad, la edición desactualizada se rechaza para que pueda revisarse. Las pestañas abiertas reciben los cambios remotos en tiempo real. [Estas transacciones requieren conexión](https://firebase.google.com/docs/firestore/manage-data/transactions).

## Instalar como aplicación

El sitio puede instalarse desde su dirección HTTPS de GitHub Pages. En Android, abre el sitio en Chrome y elige **Instalar aplicación** (o **Añadir a pantalla de inicio**) desde el menú del navegador. En iPhone o iPad, abre el sitio en Safari, toca **Compartir** y elige **Añadir a pantalla de inicio**.

La aplicación instalada conserva el mismo origen y la misma configuración de Firebase, por lo que al iniciar sesión con Google recupera la cuenta y los datos existentes. El navegador guarda la interfaz y las librerías estáticas para que la aplicación pueda abrirse sin conexión; iniciar sesión, cargar los datos de la cuenta y sincronizar cambios requiere conexión a internet.

Al publicar una versión nueva, incrementa el sufijo de `CACHE_NAME` en [sw.js](sw.js). Así el navegador instala el caché actualizado y muestra el aviso con la opción de recargar. Los botones **Compartir** aparecen cuando el navegador permite compartir archivos; los botones de descarga se mantienen disponibles.

## Ejecutar y probar

Sirve la carpeta con un origen estable, por ejemplo `python -m http.server 8000`, y abre `http://localhost:8000`. Para usar Google, el dominio debe estar autorizado en el proyecto Firebase. En producción, usa HTTPS.

Ejecuta `node --test tests/*.test.cjs` para validar los datos de las mallas y la lógica de cursos y exportación. Verifica además en el navegador el inicio de sesión, dos pestañas editando cursos diferentes, la bitácora con fotos, la migración de fotos antiguas, el cambio de malla y la vista móvil.

## Respaldo

Desde el menú de usuario puedes descargar un archivo JSON con la malla, estados y notas de cursos, bitácora, fechas y meta del TCU, tema visual y fotos de la bitácora. Si el archivo supera 20 MB o no se pueden leer fotos locales pendientes, la app ofrece crear uno más pequeño sin fotos. El archivo no contiene credenciales de Google; guárdalo en un lugar seguro porque incluye datos personales.

Para restaurarlo, inicia sesión en la cuenta que lo recibirá y elige **Restaurar respaldo**. La app valida el archivo antes de reemplazar los datos y pide confirmación. Las fotos del respaldo se agregan; las fotos actuales asociadas a actividades que sigan en la bitácora se conservan. La cuenta de Google no cambia.

La interfaz admite teclado, muestra foco visible y respeta la preferencia de reducir movimiento. Los controles de avance exponen sus porcentajes a lectores de pantalla y los avisos breves se anuncian como estados accesibles.

## Reglas de Firestore

[firestore.rules](firestore.rules) es la fuente de reglas desplegable y [firebase.json](firebase.json) la vincula con Firebase CLI. El documento `usuarios/{uid}` y su subcolección `fotosTCU` requieren acceso exclusivo del usuario autenticado. Las reglas exigen una revisión creciente en el documento principal y limitan los campos y bytes de cada foto; la aplicación controla el máximo de cinco fotos por actividad.

**Publicadas en `malla-ucr` el 25 de octubre de 2026.** La versión anterior incluía un comodín recursivo que permitía modificar y borrar el documento principal del usuario; estas reglas usan rutas explícitas. Si otro cliente necesita subcolecciones distintas de `fotosTCU`, añade sus permisos concretos. Para publicar cambios futuros, ten en cuenta que una publicación con CLI reemplaza las reglas activas. En PowerShell, una persona con acceso al proyecto puede ejecutar desde esta carpeta:

```sh
npx.cmd --yes firebase-tools@latest login
npx.cmd --yes firebase-tools@latest deploy --only firestore:rules --project malla-ucr
```

No se necesita Cloud Storage ni un plan Blaze para esta implementación; las fotos usan Firestore. Cada foto ocupa hasta 600 KiB y comparte la cuota gratuita del proyecto, que incluye 1 GiB de almacenamiento; un uso alto puede agotarla. La cuenta Firebase debe tener Firestore habilitado. Consulta la [documentación de despliegue de reglas](https://firebase.google.com/docs/rules/manage-deploy) y los [límites de Firestore](https://firebase.google.com/docs/firestore/quotas).

## Licencia

Distribuido bajo la licencia [Apache License 2.0](LICENSE). Copyright © 2026 Christofer Jesús Ulloa Rodríguez.
