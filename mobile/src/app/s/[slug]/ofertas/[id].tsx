import { useLocalSearchParams, useRouter } from 'expo-router';
import { Share2 } from 'lucide-react-native';
import { FlatList, Share, Text, View } from 'react-native';
import type { Store } from '@compartido/nexopos/types';
import { ConTienda } from '@/components/ConTienda';
import { IrALaTienda } from '@/components/IrALaTienda';
import { Tarjeta } from '@/components/Producto';
import { Aviso, Boton, Cargando, Falla, SinActualizar } from '@/components/ui';
import { api, enLaWeb } from '@/lib/api';
import { useDatos } from '@/lib/datos';
import { c } from '@/lib/estilo';

export default function PantallaOfertas() {
  const { slug, id } = useLocalSearchParams<{ slug: string; id: string }>();
  return <ConTienda slug={slug}>{(store) => <Ofertas store={store} id={id} />}</ConTienda>;
}

function Ofertas({ store, id }: { store: Store; id: string }) {
  const router = useRouter();
  const { slug } = store;
  const { datos, fallo, recargar } = useDatos(`oferta:${slug}:${id}`, async () => {
    const campaign = (await api.listCampaigns(slug)).find((x) => x.id === id);
    if (!campaign) return null;
    return { campaign, products: await api.productsByIds(slug, campaign.productIds) };
  });

  if (datos === undefined) return fallo ? <Falla recargar={recargar} /> : <Cargando />;
  if (datos === null) {
    return (
      <View style={{ padding: 16 }}>
        <Aviso
          titulo="Esa promoción ya terminó"
          texto={`${store.name} puede tener otras. Date una vuelta por la tienda.`}
        >
          <Boton onPress={() => router.dismissTo({ pathname: '/s/[slug]', params: { slug } })}>
            Ir a la tienda
          </Boton>
        </Aviso>
      </View>
    );
  }

  const { campaign, products } = datos;
  const compartir = () =>
    void Share.share({
      message: `${campaign.name}\nEn ${store.name}, ${store.town}\n${enLaWeb(slug, `/ofertas/${encodeURIComponent(id)}`)}`,
    }).catch(() => {});

  return (
    <>
      {fallo && <SinActualizar recargar={recargar} />}
      <FlatList
        data={products}
        numColumns={2}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => (
          <View style={{ flex: 1, maxWidth: '50%' }}>
            <Tarjeta product={item} store={store} enOferta />
          </View>
        )}
        columnWrapperStyle={{ gap: 12, paddingHorizontal: 16 }}
        contentContainerStyle={{ gap: 12, paddingBottom: 40 }}
        ListHeaderComponent={
          <View style={{ padding: 16, paddingTop: 8, paddingBottom: 4, gap: 12 }}>
            <IrALaTienda slug={slug} nombre={store.name} />
            <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: '900', color: c.negro }}>
              {campaign.name}
            </Text>
            <Text style={{ fontSize: 14, color: c.texto2 }}>
              {products.length} {products.length === 1 ? 'producto' : 'productos'} en {store.name}
              {campaign.discountPercent > 0 &&
                `, con descuentos de hasta ${Math.round(campaign.discountPercent)}%`}
            </Text>
            <Boton tono="blanco" icono={Share2} onPress={compartir}>
              Compartir
            </Boton>
          </View>
        }
        ListEmptyComponent={
          <View style={{ paddingHorizontal: 16 }}>
            <Aviso
              titulo="No quedan productos de esta promoción"
              texto={`Puede que se hayan agotado. Preguntale a ${store.name}.`}
            />
          </View>
        }
      />
    </>
  );
}
