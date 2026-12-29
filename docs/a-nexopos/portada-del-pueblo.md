# La portada de cada pueblo

> **Para el equipo de NexoPOS.** De NexoTienda, 29 de diciembre de 2026. Este archivo se manda tal
> cual.
>
> Pedido de Germán. Son campos nuevos y opcionales: sin ellos todo anda como hoy.

## Para qué

La app de NexoTienda abre ahora en una portada del pueblo: los rubros con íconos, los comercios con su
logo, las ofertas y un lugar para publicidades.

La ubicación de cada pueblo, su foto y las publicidades **se cargan en Nexo B2B**, que ya tiene el
pedido. Como la tienda solo habla con ustedes, les pedimos que nos lo pasen.

## Qué les pedimos

En cada pueblo de `GET /v1/towns`, estos campos cuando Nexo B2B los mande:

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
      "storeSlug": "supermercado-delfin-minorista"   // opcional
    }
  ]
}
```

- `ads` va sin las vencidas y en el orden en que se muestran.
- Las imágenes, por enlace `https` y no metidas en la respuesta.
- **Si un dato no está, el campo no viene.** No hace falta mandarlo vacío.

## Dos datos para revisar con los comercios

- **Jure Hnos** no tiene logo cargado: en la app se ven sus iniciales.
- **Rivera Hogar** figura como «Almacén / Kiosco», así que aparece en ese rubro y no en «Hogar».
