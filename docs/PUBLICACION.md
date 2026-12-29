# Publicar la app

La etapa 5. Qué está hecho, qué hace Germán en cada tienda y los textos listos para copiar.

## Antes de publicar

| Qué | Estado |
|---|---|
| Identificador `app.nexotienda`, versión 1.0.0, perfiles en `mobile/eas.json` | Hecho |
| Política de privacidad: `https://nexotienda.app/privacidad` | Escrita. La tiene que leer y aprobar Germán |
| Eliminar la cuenta: `https://clubpay.com.ar/eliminar-cuenta` | Es de ClubPay y ya existe. Está al pie de la app y de la web |
| Avisos en Android | Hecho |
| Avisos en iPhone | La clave la crea la primera compilación |
| Enlaces que abren la app | Hecho en la app y en la web. Falta cargar dos datos (abajo) |
| **Capturas de pantalla** | **Faltan.** Conviene una tienda con fotos cargadas, y permiso del comercio |
| **Ícono definitivo** | **Falta.** El de ahora es provisorio |
| **Entrar con Apple en `/entrar` de ClubPay** | **Falta confirmar.** Apple lo suele pedir si se entra con Google |
| Login de verdad, desde la app | Probado en Android el 29/12. Falta el iPhone |
| **Mercado Pago de verdad, desde la app** | **Falta probar** |

El login no se pide todavía (`TIENDA_PIDE_LOGIN`, desde el 15/1). Publicar antes sirve para la
prueba interna, no para el público.

## Android

La versión para probar en un teléfono, sin tienda, se compila en esta máquina:

```bash
cd mobile && npx expo prebuild -p android && cd android && ./gradlew assembleRelease
```

Queda en `mobile/android/app/build/outputs/apk/release/app-release.apk`. Va firmada con una clave
de desarrollo: sirve para probar, no para la tienda. Para pasar después a la de Google Play hay
que desinstalarla.

Para Google Play:

1. El archivo de Firebase, que no está en el repo. Ya está cargado en Expo desde el 29/12:
   `npx eas-cli env:create --environment production --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility sensitive`
2. `cd mobile && npx eas-cli build -p android --profile production`. La
   firma es propia de NexoTienda, se creó el 29/12 y está guardada en Expo. Si se perdiera, Google
   deja cambiarla: es la de carga, no la definitiva.
3. En Play Console, crear la app «NexoTienda», gratuita, y subir el `.aab` a **Prueba interna**.
4. En **Integridad de la app → Firma de apps**, copiar la huella SHA-256 de la clave **de firma de
   la app** y cargarla en `ANDROID_HUELLAS` (abajo).

Una cuenta personal nueva de Play pide una prueba cerrada con varias personas durante dos semanas
antes de publicar. Una de empresa, no. `PENDIENTE DE VALIDAR` cuál es la nuestra.

## iPhone

1. `cd mobile && npx eas-cli build -p ios --profile production`. Pide entrar con la cuenta de Apple
   de la empresa, la misma de ClubPay. Decir que sí a crear el certificado, el perfil y la clave de
   avisos.
2. `npx eas-cli submit -p ios --latest`. Crea la app en App Store Connect y la sube a TestFlight.
3. Cargar el Team ID en `APPLE_EQUIPO` (abajo).

## Los enlaces de las tiendas

Van en `/opt/nexotienda/.env`, y después `sudo systemctl restart nexotienda`. No son secretos:

```
ANDROID_HUELLAS=AA:BB:…        # la SHA-256 de Play Console. Si hay más de una, con coma
APPLE_EQUIPO=XXXXXXXXXX        # el Team ID, de developer.apple.com → Membership
```

**Nunca la huella de la clave de desarrollo**: es pública y la tiene cualquiera.

Se comprueba con `curl https://nexotienda.app/.well-known/assetlinks.json` y
`curl https://nexotienda.app/.well-known/apple-app-site-association`. Sin cargar dan 404 y los
enlaces abren la web, como siempre. **Con esto, la app instalada desde Google Play se queda con los
enlaces sola: nadie tiene que tocar los Ajustes.** La app abre `/`, `/producto/…`, `/ofertas/…` y `/pedido/…`; el
resto queda en el navegador, porque es de quien entró por ahí.

## Los enlaces para instalarla, en la web

«Abrir en la app» ya se ve en la web. Los logos dicen «Próximamente» hasta cargar esto.

**Recién cuando la app esté publicada para todos**, no en la prueba interna: a los demás, Google Play
les da una página de error. En `/opt/nexotienda/.env`, y reiniciar:

```
APP_EN_PLAY=on
APP_EN_APPSTORE=1234567890     # el número de la app: apps.apple.com/ar/app/…/id1234567890
```

Van por separado: si sale primero la de Google, se prende solo esa. Al publicar conviene
cambiar los dibujos por los **logos oficiales** de cada tienda, que se bajan de sus páginas de marca.

## Ficha

**Nombre** (30): NexoTienda

**Descripción corta de Play** (80): Los comercios de tu pueblo: mirá qué tienen, pedí y seguí tu pedido.

**Subtítulo de App Store** (30): Los comercios de tu pueblo

**Descripción:**

> Los comercios de tu pueblo, en el teléfono.
>
> • Buscá un producto y mirá qué comercio lo tiene cargado.
> • Entrá a la tienda de cada uno: precios, ofertas y horarios.
> • Escaneá el código de barras de lo que se te terminó.
> • Hacé el pedido para retirar o, si el comercio reparte, para que te lo lleven.
> • Pagá al recibirlo o con Mercado Pago, según lo que acepte cada comercio.
> • Seguí el pedido y recibí un aviso cuando esté listo.
> • Si el comercio te lleva una libreta, mirá tus movimientos.
>
> Para mirar no hace falta cuenta. Para comprar entrás con ClubPay.
>
> Los precios, el stock y las entregas son de cada comercio.

**Palabras clave de App Store** (100): almacén,súper,pueblo,comercio,pedidos,ofertas,libreta,barrio,reparto,ferretería

**Categoría**: Compras. **Soporte**: `PENDIENTE DE VALIDAR`, falta definir una página o un correo.

## Seguridad de los datos (Play) y privacidad (Apple)

Sin publicidad ni seguimiento. Todo viaja cifrado. Se puede pedir el borrado.

| Dato | ¿Se junta? | Para qué | ¿Obligatorio? |
|---|---|---|---|
| Nombre, teléfono | Sí, ligado a la persona | Que funcione el pedido | Para comprar |
| Correo | Sí, ligado a la persona | Avisar del pedido | Opcional |
| Dirección | Sí, ligada a la persona | Entregar | Solo con envío |
| Compras | Sí, ligadas a la persona | Que funcione el pedido | Para comprar |
| Identificador del teléfono (avisos) | Sí | Mandar avisos | Opcional |
| Datos de pago | No: los toma Mercado Pago en su página | | |
| Ubicación | No: la app la usa en el teléfono para elegir el pueblo y no la manda a ningún lado. Google y Apple solo cuentan lo que sale del teléfono | | |
| Contactos, fotos, uso de la app | No | | |

**Para quien revisa la app**: hay que darle una cuenta de ClubPay de prueba y un comercio donde
pueda pedir sin molestar a nadie. `PENDIENTE DE VALIDAR` con ClubPay y NexoPOS.

**Anuncios**: hoy, contestar que no tiene. Cuando salga la primera publicidad paga, cambiarlo en las dos
tiendas.

**Público**: mayores de 18. **Clasificación por edad**: contestar que hay comercios que venden
alcohol.
