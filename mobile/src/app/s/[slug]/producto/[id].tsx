import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { money } from '@compartido/format';
import type { Store } from '@compartido/nexopos/types';
import { ConTienda } from '@/components/ConTienda';
import { IrALaTienda } from '@/components/IrALaTienda';
import { Agregar, Disponibilidad, Origen, Precio } from '@/components/Producto';
import { Aviso, Boton, Cargando, Falla, SinActualizar } from '@/components/ui';
import { api, enLaWeb } from '@/lib/api';
import { useDatos } from '@/lib/datos';
import { c } from '@/lib/estilo';

export default function PantallaProducto() {
  const { slug, id } = useLocalSearchParams<{ slug: string; id: string }>();
  return <ConTienda slug={slug}>{(store) => <Ficha store={store} id={id} />}</ConTienda>;
}

function Ficha({ store, id }: { store: Store; id: string }) {
  const router = useRouter();
  const { slug } = store;
  const {
    datos: product,
    fallo,
    recargar,
  } = useDatos(`producto:${slug}:${id}`, () => api.getProduct(slug, id));

  if (product === undefined) return fallo ? <Falla recargar={recargar} /> : <Cargando />;
  if (product === null) {
    return (
      <View style={{ padding: 16 }}>
        <Aviso
          titulo="Ese producto no está más en la tienda"
          texto={`Puede que ${store.name} lo haya sacado o se haya agotado.`}
        >
          <Boton onPress={() => router.dismissTo({ pathname: '/s/[slug]', params: { slug } })}>
            Ir a la tienda
          </Boton>
        </Aviso>
      </View>
    );
  }

  const compartir = () =>
    void Share.share({
      message: `${product.name} — ${money(product.priceCents)}\nEn ${store.name}, ${store.town}\n${enLaWeb(slug, `/producto/${encodeURIComponent(product.id)}`)}`,
    }).catch(() => {});

  return (
    <>
      {fallo && <SinActualizar recargar={recargar} />}
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 40, gap: 4 }}>
        <IrALaTienda slug={slug} nombre={store.name} />
        <View style={s.tarjeta}>
          <Fotos images={product.images} alt={product.name} />
          {product.brand ? <Text style={s.marca}>{product.brand}</Text> : null}
          <Text accessibilityRole="header" style={s.nombre}>
            {product.name}
          </Text>
          <Precio product={product} grande />
          <Disponibilidad de={product.availability} />
          {product.description ? <Text style={s.descripcion}>{product.description}</Text> : null}
          <View style={{ marginVertical: 18 }}>
            <Origen product={product} store={store} largo />
          </View>
          <Agregar product={product} slug={slug} grande />
          <View style={{ height: 10 }} />
          <Boton tono="blanco" icono={Share2} onPress={compartir}>
            Compartir
          </Boton>
        </View>
      </ScrollView>
    </>
  );
}

/** Una foto que no carga se saca de la lista. Si fallan todas queda "Sin foto". */
function Fotos({ images, alt }: { images: string[]; alt: string }) {
  const [rotas, setRotas] = useState<string[]>([]);
  const [elegida, setElegida] = useState<string>();
  const fotos = images.filter((u) => !rotas.includes(u));
  const actual = elegida && fotos.includes(elegida) ? elegida : fotos[0];
  const romper = (u: string) => setRotas((r) => [...r, u]);

  if (!actual) {
    return (
      <View style={[s.foto, { height: 160 }]}>
        <Text style={{ fontSize: 14, color: c.texto3 }}>Sin foto</Text>
      </View>
    );
  }
  return (
    <View style={{ marginBottom: 18 }}>
      <View style={[s.foto, { marginBottom: 0 }]}>
        <Image
          source={actual}
          accessibilityLabel={alt}
          contentFit="contain"
          onError={() => romper(actual)}
          style={{ width: '100%', height: '100%' }}
        />
      </View>
      {fotos.length > 1 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {fotos.map((u, i) => (
            <Pressable
              key={u}
              accessibilityRole="button"
              accessibilityLabel={`Ver foto ${i + 1} de ${fotos.length}`}
              accessibilityState={{ selected: u === actual }}
              onPress={() => setElegida(u)}
              style={[s.mini, u === actual && { borderColor: c.azul }]}
            >
              <Image
                source={u}
                contentFit="contain"
                onError={() => romper(u)}
                style={{ width: '100%', height: '100%' }}
              />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tarjeta: { backgroundColor: c.blanco, borderRadius: 12, borderWidth: 1, borderColor: c.borde, padding: 16 },
  foto: {
    height: 320,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: c.gris,
    padding: 16,
    marginBottom: 18,
  },
  mini: { width: 62, height: 62, borderRadius: 8, borderWidth: 2, borderColor: c.borde, backgroundColor: c.gris, padding: 3 },
  marca: { fontSize: 12, fontWeight: '500', letterSpacing: 0.6, color: c.texto3, textTransform: 'uppercase' },
  nombre: { fontSize: 23, lineHeight: 29, fontWeight: '900', color: c.negro, marginTop: 4 },
  descripcion: { fontSize: 14, lineHeight: 21, color: c.texto2, marginTop: 14 },
});
