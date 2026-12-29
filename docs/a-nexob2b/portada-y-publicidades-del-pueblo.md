# La portada y las publicidades de cada pueblo

> **Para el equipo de Nexo B2B.** De NexoTienda, 29 de diciembre de 2026. Este archivo se manda tal
> cual.
>
> Pedido de Germán. No cambia nada de lo que ya existe.

## Para qué

La app de NexoTienda abre ahora en una portada del pueblo: los rubros con íconos, los comercios con su
logo, las ofertas y un lugar para publicidades. Los pueblos, los slugs y las altas de comercios y
mayoristas se manejan en Nexo B2B, así que estos datos y la venta de las publicidades van ahí.

## Qué les pedimos

**1. En la ficha de cada pueblo**, tres datos opcionales:

| Dato | Para qué |
|---|---|
| Latitud y longitud | La app abre directo en el pueblo donde está la persona. Hoy lo sacamos de un servicio del Estado, que no sirve si hay dos localidades con el mismo nombre en la provincia |
| Foto apaisada, de unos 1200 × 550 | El banner de arriba |
| Publicidades | Ver abajo |

**2. Cargar publicidades por pueblo.** De cada una:

| Dato | Detalle |
|---|---|
| Quién la contrató | Un comercio o un mayorista |
| En qué pueblos sale | Uno o varios |
| Desde y hasta cuándo | Vencida, deja de salir sola |
| Orden | El de la pantalla |
| Imagen | Apaisada, de unos 1200 × 550, publicada con un enlace `https` |
| Título | Qué dice la imagen, para quien usa lector de pantalla |
| Comercio al que lleva | El `slug`. Opcional: sin él, la imagen no se toca |

**3. Pasárselo a NexoPOS**, que es de donde lee la tienda. NexoTienda no se conecta con ustedes.
Nosotros lo leemos en `GET /v1/towns` de NexoPOS con estos nombres; les pedimos que los mantengan:

```jsonc
{
  "slug": "morrison",
  "lat": -32.5929,
  "lon": -62.8333,
  "bannerUrl": "https://…",
  "ads": [
    {
      "id": "12",
      "imageUrl": "https://…",
      "title": "Semana de fiestas en Delfín",
      "storeSlug": "supermercado-delfin-minorista"
    }
  ]
}
```

**Si un dato no está, el campo no viene.**

## Las reglas de la pantalla

- Siempre dicen «Publicidad».
- Pagar no cambia el orden de los comercios ni el de los resultados de búsqueda.
- No se elige qué publicidad ve cada persona, ni les contamos quién la vio.
- **Avísennos antes de vender la primera**: hay que declararlo en Google Play y en la App Store, y
  ajustar la política de privacidad, sobre todo si es de un mayorista.

## Preguntas

1. **¿Nos pasan la lista completa de rubros de comercio?** Los agrupamos por el texto («Supermercado /
   Minimarket» va a «Súper»), y así ninguno cae en «Otros».
2. ¿Por qué camino prefieren pasarle esto a NexoPOS?
