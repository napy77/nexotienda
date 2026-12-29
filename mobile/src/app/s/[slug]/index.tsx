import { useLocalSearchParams, useRouter } from 'expo-router';
import { BookMarked, ReceiptText, ScanBarcode } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Portada, Product, Store } from '@compartido/nexopos/types';
import { Chips } from '@/components/Chips';
import { ConTienda } from '@/components/ConTienda';
import { Estanteria } from '@/components/Estanteria';
import { Legales } from '@/components/Legales';
import { BarraSesion } from '@/components/Sesion';
import { Encabezado, Ventajas } from '@/components/Tienda';
import { Aviso, Buscador, Cargando, Contacto, Enlace, Falla, SinActualizar } from '@/components/ui';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/datos';
import { c } from '@/lib/estilo';
import { claveComprados, leer } from '@/lib/guardado';

export default function PantallaTienda() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <ConTienda slug={slug}>{(store) => <Tienda store={store} />}</ConTienda>;
}

function Tienda({ store }: { store: Store }) {
  const router = useRouter();
  const { slug } = store;
  const { datos: portada, fallo, recargar } = useDatos(`portada:${slug}`, () => api.getHome(slug));
  const [texto, setTexto] = useState('');
  const [tirando, setTirando] = useState(false);

  function buscar() {
    const q = texto.trim();
    if (q) router.push({ pathname: '/s/[slug]/gondola', params: { slug, q } });
  }

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={tirando}
          onRefresh={async () => {
            setTirando(true);
            await recargar();
            setTirando(false);
          }}
        />
      }
    >
      <Encabezado store={store} />
      {!portada ? (
        fallo ? (
          <Falla recargar={recargar} />
        ) : (
          <Cargando />
        )
      ) : (
        <>
          {fallo && <SinActualizar recargar={recargar} />}
          <View style={{ padding: 16, gap: 14 }}>
            <BarraSesion store={store} volver={`/s/${slug}`} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Enlace
                icono={ReceiptText}
                texto="Mis pedidos"
                onPress={() => router.push({ pathname: '/s/[slug]/pedidos', params: { slug } })}
              />
              <Enlace
                icono={BookMarked}
                texto="Mi libreta"
                onPress={() => router.push({ pathname: '/s/[slug]/libreta', params: { slug } })}
              />
            </View>
            <Ventajas store={store} campaigns={portada.campaigns} pasillos={portada.pasillos} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Buscador
                  valor={texto}
                  onCambio={setTexto}
                  onBuscar={buscar}
                  placeholder={`Buscar en ${store.name}…`}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Escanear un código de barras"
                onPress={() =>
                  router.push({ pathname: '/escanear', params: { slug, nombre: store.name } })
                }
                style={s.escanear}
              >
                <ScanBarcode size={22} color={c.negro} />
              </Pressable>
            </View>
            <Chips
              items={portada.pasillos.map((p) => ({
                key: p.id,
                label: p.name,
                activo: false,
                onPress: () =>
                  router.push({ pathname: '/s/[slug]/gondola', params: { slug, p: p.id } }),
              }))}
            />
          </View>
          <Estanterias store={store} portada={portada} />
        </>
      )}
      <View style={s.pie}>
        <Text style={{ fontSize: 13, color: c.texto2, textAlign: 'center' }}>
          {[store.name, store.address].filter(Boolean).join(' · ')}
        </Text>
        <Contacto store={store} />
        <Legales />
      </View>
    </ScrollView>
  );
}

/** Las mismas estanterías que la web, en el mismo orden. Solo existen si el dato existe. */
function Estanterias({ store, portada }: { store: Store; portada: Portada }) {
  const { campaigns, highlights, products, fallback, pasillos } = portada;
  const traer = useMemo(() => {
    const porId = new Map(products.map((p) => [p.id, p]));
    return (ids: string[]) =>
      ids.map((id) => porId.get(id)).filter((p): p is Product => p !== undefined);
  }, [products]);

  const masVendidos = traer(highlights.bestSellers).slice(0, 10);
  const masBuscados = traer(highlights.mostSearched).slice(0, 10);
  const vacia = campaigns.length === 0 && masVendidos.length === 0 && masBuscados.length === 0;

  return (
    <View style={{ paddingTop: 8 }}>
      {campaigns.map((x) => (
        <Estanteria
          key={x.id}
          titulo={x.name}
          store={store}
          products={traer(x.productIds)}
          enOferta
          hasta={x.discountPercent}
          href={{ pathname: '/s/[slug]/ofertas/[id]', params: { slug: store.slug, id: x.id } }}
        />
      ))}
      <Estanteria titulo="Los más vendidos" store={store} products={masVendidos} />
      <Estanteria titulo="Los más buscados" store={store} products={masBuscados} />
      <LoQueSolesLlevar store={store} />
      {vacia && <Estanteria titulo="Para empezar" store={store} products={fallback} />}

      {pasillos.length === 0 && fallback.length === 0 ? (
        <View style={{ paddingHorizontal: 16 }}>
          <Aviso
            titulo={`${store.name} todavía no cargó su catálogo`}
            texto="La tienda está abierta pero sin productos por ahora. Si necesitás algo, preguntales directamente."
          />
        </View>
      ) : (
        <Text style={{ textAlign: 'center', fontSize: 14, color: c.texto2, paddingHorizontal: 16 }}>
          Buscá lo que necesitás o elegí una góndola de acá arriba.
        </Text>
      )}
    </View>
  );
}

/** Lo que este teléfono ya compró acá. La lista no sale del teléfono. */
function LoQueSolesLlevar({ store }: { store: Store }) {
  const [products, setProducts] = useState<Product[]>([]);
  useEffect(() => {
    let vivo = true;
    void leer<string[]>(claveComprados(store.slug))
      .then((ids) => (ids?.length ? api.productsByIds(store.slug, ids) : []))
      .then((ps) => {
        if (vivo) setProducts(ps.slice(0, 12));
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [store.slug]);
  return <Estanteria titulo="Lo que solés llevar" store={store} products={products} />;
}

const s = StyleSheet.create({
  escanear: {
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: c.blanco,
  },
  pie: { marginTop: 32, marginHorizontal: 16, paddingTop: 20, gap: 14, borderTopWidth: 1, borderTopColor: '#d4d4d4' },
});
