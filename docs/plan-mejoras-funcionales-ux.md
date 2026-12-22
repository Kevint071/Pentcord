# Plan de mejoras funcionales y de experiencia

Fecha: 2026-12-21. Sale de una revisión del código, los tests y la app en marcha.

Cada tarea dice qué pasa hoy, qué hacer y cuándo está lista. Los bloques van en
el orden recomendado. Tamaño: **S** (un par de archivos), **M** (varios archivos
o una migración), **L** (pantalla nueva o cambio de dominio).

Los códigos `RN-xxx` y `HU-xx` son los de
[documentación-pentcord.md](documentaci%C3%B3n-pentcord.md). Los `B.x` y `E.x`
son los de [plan-implementacion-mvp.md](plan-implementacion-mvp.md).

| Bloque | Qué resuelve | Estado |
| --- | --- | --- |
| 1 · Desbloquear | Ver canciones sin cuenta, sesión y borrador | Hecho, faltan pruebas a mano |
| 2 · Ciclo de aportes | Nadie puede aprobar aportes desde la app | Hecho |
| 3 · Cuentas y acceso | Google solo funciona en local; faltan validaciones en el registro | Hecho, falta configurar Google |
| 4 · Visor para tocar | El visor se lee bien, pero no sirve en un ensayo | Hecho, falta probarlo en un teléfono |
| 5 · Buscar y aportar | No encuentra títulos con tilde; no acepta el formato habitual | Hecho |
| 6 · Pulido | Mensajes internos, navegación, textos | Hecho |
| 7 · Deuda técnica | Tests en rojo, entorno sin documentar | Hecho |

**Antes de publicar la app** quedan estos pasos, que no son de código:

- [ ] Aplicar la migración `20261221230000_aportes_cuentas_y_busqueda`
  (`pnpm exec prisma migrate deploy`) antes de desplegar.
- [ ] Definir `APP_URL` y registrar `<APP_URL>/api/v1/auth/google` en Google Cloud
  Console.
- [ ] Tocar una canción entera en un teléfono de verdad.

Lo que sigue describe cómo estaba cada cosa antes de hacerla.

## Decisiones que hay que tomar primero

| # | Pregunta | Recomendación | Bloquea |
| --- | --- | --- | --- |
| D1 | ¿El autor borra su versión directamente o lo pide a un administrador? | **Decidido: lo pide** y un administrador decide (ver RN-019). | 2.4 |
| D3 | ¿Se amplían los tipos de acorde de RN-005? | **Decidido: sí.** Sin `dim`, `9` o `add9`, muchas canciones reales se transportan mal. | 4.1 |
| D4 | En una canción en La menor, ¿qué grado es `Am`? | **Decidido: `1`, sin `m`.** El número solo ya indica el acorde propio de la escala; la calidad se escribe cuando el acorde se sale de ella (`1M` = La mayor) o lleva séptima (`1-7` = `Am7`). | 4.2 |

---

## Bloque 1 · Desbloquear (hecho)

- [x] Ver canción y versión sin cuenta (RN-008).
- [x] Quitar el filtro por `Cancion.estado`, que daba 404 en producción.
- [x] Renovar la sesión en el servidor durante 7 días, en
  [getUserFromToken.ts](../src/lib/getUserFromToken.ts).
- [x] Guardar un borrador en el navegador mientras se aporta.
- [ ] Probar a mano la renovación: entrar, esperar más de 15 minutos y recargar.
- [ ] Probar a mano el borrador: escribir, recargar la página y comprobar que vuelve.

**No volver a exigir sesión** en `GET /canciones/{id}` ni en `GET /versiones/{id}`.
Ya se quitó una vez y se volvió a añadir. Lo cubre
[lecturaPublica.test.ts](../src/tests/app/api/v1/lecturaPublica.test.ts).

---

## Bloque 2 · Ciclo de aportes

Hoy un aporte queda "Pendiente de revisión" hasta que alguien llama a la API a
mano. Es el hueco más importante que queda.

### 2.1 · Datos para el panel (S)

- **Hoy:** [`GET /versiones/pendientes`](../src/app/api/v1/versiones/pendientes/route.ts)
  devuelve solo `id` y `autorId`. Si falla, responde 200 con el error dentro.
- **Hacer:** añadir título y artista de la canción, nombre del autor, tono y
  fecha. Ordenar de la más antigua a la más nueva. Responder 500 si falla.
- **Listo cuando:** una sola petición basta para pintar la lista.

### 2.2 · Panel de administración (L) — HU-11, E.5

- **Hoy:** en Perfil, un administrador ve un texto que dice que el panel no
  existe ([Perfil.tsx:73](../src/components/perfil/Perfil.tsx#L73)).
- **Hacer:** una pantalla `/revision`, enlazada desde Perfil solo para
  administradores, con la lista de pendientes. Al abrir una, mostrarla con el
  componente `Cifrado` que ya usa el visor, y los botones Aprobar y Rechazar.
- **Listo cuando:** un administrador aprueba un aporte sin salir de la app y la
  versión aparece en el catálogo sin sesión.

### 2.3 · Rechazar con motivo y poder corregir (M)

- **Hoy:** el autor ve "Rechazada", sin explicación, y tiene que reescribir todo.
- **Hacer:**
  - Añadir un campo opcional `motivoRechazo` a `Version` (migración).
  - Pedirlo al rechazar y mostrarlo en "Mis aportes".
  - Añadir "Corregir y reenviar", que abre Aportar con el contenido ya cargado y
    crea una versión nueva. Así se respeta RN-017.
- **Listo cuando:** el autor entiende el rechazo y reenvía sin copiar y pegar.

### 2.4 · Eliminar una versión propia (S, depende de D1)

- **Hoy:** el botón sale en versiones verificadas
  ([Perfil.tsx:27](../src/components/perfil/Perfil.tsx#L27)), pero la API las
  rechaza con 409
  ([route.ts:103](../src/app/api/v1/versiones/%5Bid%5D/route.ts#L103)). El error
  queda detrás del modal. Las solicitudes que sí se aceptan no le aparecen a
  ningún administrador.
- **Hacer, si D1 es "directamente":**
  - Permitir `DELETE /versiones/{id}` al autor, no solo al administrador.
  - Retirar el `PATCH` que marca `pendienteEliminacion`.
  - Decidir qué pasa con las versiones que ya estén en ese estado.
  - Cambiar el texto del botón y del modal, y mostrar los errores dentro del modal.
- **Hacer, si D1 es "pedirlo":** aceptar versiones verificadas, listar las
  solicitudes en el panel y guardar el estado anterior. Hoy se pierde, así que
  una solicitud denegada no se podría deshacer.

### 2.5 · Reglas que el servidor todavía no aplica (M)

- [x] Revisar una versión que ya no está pendiente responde 409 (RN-017).
  Comprobarlo en la misma escritura, para que dos administradores no se pisen.
- [x] Lo que aporta un administrador nace verificado (RN-014).
- [x] Validar en el servidor el tono (RN-002) y el ChordPro (RN-009) con
  `src/domain/musica`. Debe bloquear lo mismo que la pantalla de aportar; un
  acorde no reconocido solo avisa.
- [x] Solo se pueden guardar en favoritos versiones visibles para el usuario.

---

## Bloque 3 · Cuentas y acceso

### 3.1 · Google fuera de local (S)

- **Hoy:** `http://localhost:3000` está escrito en
  [login.ts:8](../src/lib/login.ts#L8) y en
  [google/route.ts:33](../src/app/api/v1/auth/google/route.ts#L33).
- **Hacer:** leer la dirección de una variable de entorno y registrar la de
  producción en Google Cloud Console.
- **Listo cuando:** se puede entrar con Google en el despliegue.

### 3.2 · Google sin callejones (M)

- [x] Si se cancela o falla, volver al login con un mensaje. Hoy se ve JSON.
- [x] Volver a la pantalla de la que se venía. Hoy siempre va al inicio.
- [x] Usar el parámetro `state` de OAuth y comprobarlo al volver. Sirve para lo
  anterior y evita que alguien inicie sesión en tu navegador con otra cuenta.
- [x] **Seguridad:** no unir sin más una cuenta de Google con una local del mismo
  correo. El registro local no verifica el correo, así que alguien puede
  registrar el de otra persona y conservar el acceso cuando esta entre con Google.

### 3.4 · Cerrar las demás sesiones al cambiar la contraseña (M)

- **Hoy:** una sesión abierta en otro dispositivo puede durar hasta 7 días
  después del cambio. Es consecuencia de la renovación del bloque 1.
- **Hacer:** añadir a `User` un número de versión de sesión, incluirlo en los
  tokens y aumentarlo al cambiar la contraseña.
- **Listo cuando:** el otro dispositivo tiene que volver a entrar.

### 3.5 · Registro (S)

- [x] Exigir 8 caracteres también al registrarse, en la pantalla y en la API. Hoy
  basta uno, aunque cambiar la contraseña ya exige 8.
- [x] Validar el formato del correo.
- [x] Usar el nombre de una cuenta eliminada da error 500: el código lo cree
  libre, pero la base de datos exige que sea único. Lo más simple es contar
  también las cuentas eliminadas y responder "ya está en uso". Aplica a
  [register/route.ts:32](../src/app/api/v1/auth/register/route.ts#L32) y al
  registro con Google.
- [x] Aceptar en `volverA` solo rutas internas. Hoy acepta cualquier dirección
  ([PantallaDeLogin.tsx:42](../src/components/sesion/PantallaDeLogin.tsx#L42)).

### 3.6 · Foto de perfil (S)

- **Hoy:** el tipo de archivo y el límite de 10 MB solo se comprueban en el
  navegador.
- **Hacer:** comprobarlos también en la API (HU-12).

---

## Bloque 4 · Visor para tocar

### 4.1 · Más tipos de acorde (M)

- **Hoy:** `dim`, `aug`, `6`, `9`, `add9` y otros no se transportan. Al cambiar de
  tono se mezclan acordes nuevos y viejos, y la canción suena mal.
- **Hacer:** ampliar las tablas de
  [acordes.ts:33](../src/domain/musica/acordes.ts#L33) y la suite de precisión.
  Actualizar RN-005 y la ayuda de la pantalla de aportar.
- **Listo cuando:** esos acordes pasan la suite en los 12 tonos, ida y vuelta.

### 4.2 · Tonos menores y grados (L, después de 4.1)

- **Hoy:** solo hay 12 tonos, sin modo. Una canción en Am se guarda como C o como A.
  Los grados llevan siempre la calidad escrita: en C, `Am` sale como `6m`
  ([grados.ts:84](../src/domain/musica/grados.ts#L84)).
- **Hacer, modo:** permitir marcarlo al aportar, mostrarlo en el visor y en las
  listas, y usarlo para elegir sostenidos o bemoles y para los grados.
- **Hacer, grados:** el número solo es el acorde propio de la escala, y en menor
  se cuenta desde la tónica menor:

  | Grado | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | En C (mayor) | C | Dm | Em | F | G | Am | Bdim |
  | En Am (menor) | Am | Bdim | C | Dm | Em | F | G |

  - Si el acorde no es el propio de la escala, se escribe la calidad: `M` mayor,
    `-` menor. En Am, `A` es `1M` y `E` es `5M`; en C, `E` es `3M` y `Fm` es `4-`.
  - Las séptimas y los `sus` llevan siempre la calidad completa, aunque sean de la
    escala. En C: `G7` es `57`, `Am7` es `6-7`, `A7` es `67` y `Cmaj7` es `1maj7`.
  - En los grados, el menor se escribe con `-`, no con `m`. Al leerlos se siguen
    aceptando los dos (`6m7` = `6-7`). En notas no cambia: `Am7`.
  - Las raíces fuera de la escala van todas con sostenido o todas con bemol, nunca
    mezcladas. Quien lee lo cambia con el conmutador de 4.5; si no lo toca, mayor
    empieza en bemoles (como hoy) y menor en sostenidos:

    | | Con sostenidos | Con bemoles |
    | --- | --- | --- |
    | Mayor | `#1` `#2` `#4` `#5` `#6` | `b2` `b3` `b5` `b6` `b7` |
    | Menor | `#1` `#3` `#4` `#6` `#7` | `b2` `b4` `b5` `b7` `b1` |

- Cambia lo que ya se ve en tonos mayores (`6m` pasa a `6`). Actualizar también la
  portada ([Funciones.tsx:292](../src/components/inicio/Funciones.tsx#L292)), los
  tests y la notación en la documentación.
- **Listo cuando:** la suite de precisión pasa en los 12 tonos mayores y los 12
  menores, con ida y vuelta entre acorde y grado.

### 4.3 · Modo para tocar (L)

- [x] Desplazamiento automático con velocidad ajustable.
- [x] Tamaño de letra ajustable, recordado en el navegador.
- [x] Pantalla siempre encendida mientras se lee (Wake Lock API), con
  alternativa silenciosa donde no exista.
- [x] Ocultar encabezado y controles para dejar más sitio a la letra.
- [x] Recordar el tono elegido en cada versión.

**Listo cuando:** se toca una canción entera en un teléfono sin tocar la pantalla.

### 4.4 · Los controles quedan tapados en móvil (S)

- **Hoy:** con sesión, el encabezado móvil mide unos 100 px, pero la barra de tono
  se fija a 56 ([Visor.tsx:147](../src/components/visor/Visor.tsx#L147)). Al bajar
  debería quedar tapada en parte. Está deducido del código: confirmarlo primero
  en un teléfono.
- **Listo cuando:** la barra se ve entera al bajar, con y sin sesión.

### 4.5 · Conmutador de sostenidos y bemoles (M)

- **Hoy:** lo decide el tono y no se puede cambiar: F, Bb, Eb, Ab y Db usan bemoles;
  los demás, sostenidos ([notas.ts:117](../src/domain/musica/notas.ts#L117)).
- **Hacer:** un conmutador `♯ / ♭` en el visor, junto al de notas y grados.
  - Cambia a la vez todos los acordes, los bajos (`C/E`), los nombres del selector
    de tono y los grados. Nunca se mezclan los dos signos.
  - Empieza en lo que pide el tono. Si se elige a mano, se respeta al transportar
    y se recuerda en el navegador.
  - Solo cambia cómo se escribe: ni el sonido ni el tono guardado (RN-003).
- La parte de notas se puede hacer ya; la de grados en menor necesita 4.2.
- **Listo cuando:** en cualquier tono, al pulsarlo, `Bb` pasa a `A#` en toda la
  canción y al volver a pulsarlo queda como estaba.

---

## Bloque 5 · Buscar y aportar

### 5.1 · Buscar sin tildes (M)

- **Hoy:** "cancion" no encuentra "Canción".
- **Hacer:** guardar título y artista en una columna normalizada, sin tildes y en
  minúsculas, y buscar en ella. Rellenarla para las canciones que ya existen.
- El aviso de posible duplicado (RN-010) usa la misma búsqueda y también mejora.

### 5.2 · Filtro por artista (S)

- **Hoy:** la pantalla lo tiene, pero la API ya no lee `autor` ni devuelve
  `autoresSugeridos`, así que no aparece nunca.
- **Hacer:** recuperarlo en la API con un máximo de nombres, o borrar el código de
  [Buscador.tsx](../src/components/buscador/Buscador.tsx).

### 5.3 · Resultados útiles (S)

- [x] No listar canciones sin ninguna versión verificada. Hoy se abren y están
  vacías, y además muestran títulos que nadie ha revisado.
- [x] Excluir canciones eliminadas (`eliminadoEn`).
- [x] Ofrecer "recién añadidas" además del orden alfabético.
- [x] Limitar el tamaño de página en la API. `?limit=abc` da error 500 y no hay
  un máximo.

### 5.4 · Pegar acordes sobre la letra (L)

- **Hoy:** solo se acepta ChordPro. Lo habitual es tener los acordes en una línea
  y la letra debajo.
- **Hacer:** detectar ese formato al pegar y ofrecer convertirlo, con la vista
  previa para revisar antes de aceptar.

### 5.5 · ChordPro estándar (M)

- **Hoy:** `{title:}`, `{artist:}`, `{key:}` o `{start_of_chorus}` cuentan como
  error e impiden guardar
  ([chordpro.ts:29](../src/domain/musica/chordpro.ts#L29)).
- **Hacer:** usar las tres primeras para rellenar el formulario, traducir las de
  sección y avisar, sin bloquear, de las demás.

---

## Bloque 6 · Pulido

### Navegación (S)

- [x] "← Buscar" vuelve a la búsqueda y la página en que se estaba. Hoy la pierde.
- [x] Desde el visor, un enlace a la canción y sus demás versiones.
- [x] Cambiar de página en los resultados crea historial, para que "atrás"
  funcione ([Buscador.tsx:83](../src/components/buscador/Buscador.tsx#L83)).
- [x] "Cerrar sesión" en el menú del avatar. Hoy solo está en Ajustes.
- [x] Unir Preferencias con Ajustes: hoy es una página para un solo interruptor.
- [x] Dar a quien entra sin cuenta un acceso claro al catálogo. Sin sesión, el
  encabezado no muestra "Buscar" y la portada solo enlaza una palabra del título.

### Información (S)

- [x] Distinguir las versiones por autor y, si se quiere, una nota breve
  ("acústica", "en vivo"). Hoy son "Versión 1" y "Versión 2". Fijar también su
  orden, para que el número no cambie.
- [x] Poner el título "Mis aportes" en Perfil. La confirmación de aportar envía ahí
  con ese nombre y no aparece.
- [x] Título de pestaña con el nombre de la canción y el artista, también al
  compartir el enlace. Hoy es siempre "Canción" o "Versión".

### Textos (S)

- [x] Quitar los mensajes internos: el de administrador en Perfil, el de
  `GET /auth/me` en
  [ExigeSesion.tsx:48](../src/components/ui/ExigeSesion.tsx#L48) y
  `FalloAlCrearCancion` en
  [Aportar.tsx:605](../src/components/aportar/Aportar.tsx#L605). Este último
  explica un fallo que ya se arregló, así que se puede borrar.
- [x] Página 404 propia y en español.
- [x] En Aportar, "A la derecha ves cómo va quedando" no es cierto en móvil: la
  vista previa sale debajo.

---

## Bloque 7 · Deuda técnica

- [x] **Tres tests en rojo**, anteriores a este plan:
  - Dos en `PantallaDeLogin.test.tsx` buscan textos que ya no están en la pantalla:
    actualizar los tests.
  - Uno en `canciones/[id]/versiones/route.test.ts` espera un 400 donde la API
    responde 500: decidir cuál es el correcto. Aportar a una canción que no existe
    debería dar 404.
- [x] Crear `.env.example`. El plan del MVP lo da por hecho, pero no está en el
  repositorio.
- [x] Reemplazar el README de plantilla por los pasos reales para arrancar.
- [x] Unificar los errores de la API (B.0).
- [x] Añadir los índices de base de datos pendientes (B.1).

## Más adelante

Ideas que conviene dejar hasta cerrar los bloques 2 a 5: listas de canciones para
ensayos y conciertos, cejilla, impresión o PDF, diagramas de acordes, notación
Do-Re-Mi y uso sin conexión.

Recuperar la contraseña por correo queda fuera por ahora: el proyecto no tiene
servicio de envío. Mientras tanto, quien la olvida pierde el acceso a su cuenta.

## Cómo verificar cada bloque

```bash
pnpm test:run
pnpm exec tsc --noEmit
pnpm lint
```

Además, probar siempre el recorrido **sin sesión** y **en ancho de móvil**: son
los dos casos donde se escondían los fallos más graves de esta revisión.
