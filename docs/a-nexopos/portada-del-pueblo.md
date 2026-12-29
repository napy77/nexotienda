# La portada de cada pueblo

> **Para el equipo de NexoPOS.** De NexoTienda, 29 de diciembre de 2026. Este archivo se manda tal
> cual.
>
> Pedido de Germán. Son campos nuevos y opcionales: sin ellos todo anda como hoy.

## Para qué

La app de NexoTienda abre ahora en una portada del pueblo: los rubros con íconos, los comercios con su
logo, las ofertas y un lugar para publicidades. Ya funciona con lo que mandan hoy. Faltan cuatro cosas
que solo ustedes pueden dar.

## Qué les pedimos

En cada pueblo de `GET /v1/towns`:

```jsonc
{
  "slug": "morrison",
  "name": "Morrison",
  "province": "Córdoba",
  "storeCount": 3,
  "lat": -32.5929,               // nuevo, opcional
  "lon": -62.8333,               // nuevo, opcional
  "bannerUrl": "https://…",      // nuevo, opcional
  "ads": [                       // nuevo, opcional
    {
      "id": "12",
      "imageUrl": "https://…",
      "title": "Semana de fiestas en Delfín",
      "storeSlug": "supermercado-delfin-minorista"
    }
  ]
}
```

1. **Dónde queda el pueblo** (`lat`, `lon`). La app lo usa para entrar directo al pueblo de la
   persona. Hoy lo sacamos de un servicio del Estado, que no sirve si hay dos localidades con el mismo
   nombre en la provincia.
2. **La foto del pueblo** (`bannerUrl`). Apaisada, de unos 1200 × 550.
3. **Las publicidades** (`ads`), ya filtradas por fecha y en el orden en que van.
   - `title` dice lo que muestra la imagen, para quien usa lector de pantalla.
   - `storeSlug` es el comercio al que lleva. Sin él, la imagen no se toca.
   - Solo comercios del pueblo. En pantalla siempre dicen «Publicidad».
   - Las imágenes, por enlace `https` y no metidas en la respuesta.
4. **El rubro de cada comercio** (`category`). Hoy lo agrupamos por el texto: «Supermercado /
   Minimarket» va a «Súper» y «Almacén / Kiosco» a «Almacén y kiosco». **¿Nos pasan la lista completa
   de rubros que se pueden elegir?** Así ninguno cae en «Otros».

**Si un dato no está, el campo no viene.** No hace falta mandarlo vacío.

## Dos datos para revisar con los comercios

- **Jure Hnos** no tiene logo cargado: en la app se ven sus iniciales.
- **Rivera Hogar** figura como «Almacén / Kiosco», así que aparece en ese rubro y no en «Hogar».
