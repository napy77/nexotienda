import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { arbolDe, hijosEn, nodoEn } from '@compartido/arbol';
import type { Pasillo, Store } from '@compartido/nexopos/types';
import { Chips } from '@/components/Chips';
import { ConTienda } from '@/components/ConTienda';
import { Tarjeta } from '@/components/Producto';
import { Aviso, Boton, Buscador, Cargando, Falla } from '@/components/ui';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/datos';
import { c } from '@/lib/estilo';
import { useGondola } from '@/lib/gondola';

/** Una góndola con sus subrubros, o lo que se buscó. */
export default function PantallaGondola() {
  // `s` repetido es el camino adentro de la góndola, como en la web.
  const { slug, p, q, s: rama = [] } = useLocalSearchParams<{
    slug: string;
    p?: string;
    q?: string;
    s?: string | string[];
  }>();
  const ruta = [rama].flat().slice(0, 6);
  return (
    <ConTienda slug={slug}>
      {(store) => <Gondola store={store} p={p} ruta={ruta} q={q} />}
    </ConTienda>
  );
}

type Donde = { pasillo?: string; ruta: string[]; q: string };

function Gondola({
  store,
  p,
  ruta,
  q = '',
}: {
  store: Store;
  p?: string;
  ruta: string[];
  q?: string;
}) {
  const { slug } = store;
  const { datos: pasillos = [] } = useDatos<Pasillo[]>(`pasillos:${slug}`, () => api.listPasillos(slug));
  const [donde, setDonde] = useState<Donde>({ pasillo: p, ruta: p ? ruta : [], q });
  const [texto, setTexto] = useState(q);
  const { items, total, paso, seguir } = useGondola(slug, {
    pasillo: donde.pasillo,
    // Viaja solo el nodo más profundo: NexoPOS resuelve la rama.
    sub: donde.ruta.at(-1),
    q: donde.q || undefined,
  });

  const pasillo = pasillos.find((x) => x.id === donde.pasillo);
  const arbol = arbolDe(pasillo);
  const irA = (id: string) => {
    setTexto('');
    setDonde({ pasillo: id, ruta: [], q: '' });
  };

  // Un nivel por vez, y solo el del camino elegido.
  const niveles = pasillo
    ? Array.from({ length: donde.ruta.length + 1 }, (_, i) => {
        const prefijo = donde.ruta.slice(0, i);
        return { prefijo, hijos: hijosEn(arbol, prefijo) };
      }).filter((n) => n.hijos.length > 0)
    : [];

  // Puede faltar un momento: los productos llegan antes que la lista de góndolas.
  const nombre = donde.q || (nodoEn(arbol, donde.ruta)?.name ?? pasillo?.name);
  const primera = paso !== 'listo' && items.length === 0;
  const faltan = total - items.length;

  return (
    <FlatList
      data={items}
      numColumns={2}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => (
        <View style={{ flex: 1, maxWidth: '50%' }}>
          <Tarjeta product={item} store={store} />
        </View>
      )}
      columnWrapperStyle={{ gap: 12, paddingHorizontal: 16 }}
      contentContainerStyle={{ gap: 12, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={
        <View style={{ padding: 16, paddingBottom: 4, gap: 14 }}>
          <Buscador
            valor={texto}
            onCambio={setTexto}
            onBuscar={() => {
              const nueva = texto.trim();
              if (nueva) setDonde({ ruta: [], q: nueva });
            }}
            placeholder={`Buscar en ${store.name}…`}
          />
          <Chips
            items={pasillos.map((x) => ({
              key: x.id,
              label: x.name,
              activo: x.id === donde.pasillo,
              onPress: () => irA(x.id),
            }))}
          />
          {niveles.map(({ prefijo, hijos }) => (
            <View key={prefijo.join('/')} style={s.nivel}>
              <Chips
                items={[
                  {
                    key: '__todo',
                    label: `Todo ${nodoEn(arbol, prefijo)?.name ?? pasillo!.name}`,
                    activo: donde.ruta.length === prefijo.length,
                    onPress: () => setDonde({ ...donde, ruta: prefijo }),
                  },
                  ...hijos.map((h) => ({
                    key: h.id,
                    label: h.name,
                    activo: donde.ruta[prefijo.length] === h.id,
                    onPress: () => setDonde({ ...donde, ruta: [...prefijo, h.id] }),
                  })),
                ]}
              />
            </View>
          ))}
          {items.length > 0 && (
            <Text style={{ fontSize: 14, color: c.texto2 }}>
              {donde.q
                ? `${total} ${total === 1 ? 'resultado' : 'resultados'} para `
                : `${total} ${total === 1 ? 'producto' : 'productos'}${nombre ? ' en ' : ''}`}
              <Text style={{ fontWeight: '600', color: c.texto }}>{nombre}</Text>
            </Text>
          )}
        </View>
      }
      ListEmptyComponent={
        paso === 'fallo' ? (
          <Falla recargar={seguir} />
        ) : primera ? (
          <Cargando />
        ) : (
          <View style={{ paddingHorizontal: 16 }}>
            <Aviso
              titulo="No encontramos nada con eso"
              texto={
                store.showsOutOfStock
                  ? `Puede que ${store.name} lo tenga y todavía no lo haya subido. Preguntale.`
                  : `${store.name} muestra en la tienda solo lo que tiene ahora. Puede que lo consiga — preguntale.`
              }
            />
          </View>
        )
      }
      ListFooterComponent={
        items.length > 0 && faltan > 0 ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
            {paso === 'cargando' ? (
              <ActivityIndicator color={c.texto2} style={{ height: 44 }} />
            ) : (
              <Boton tono="blanco" onPress={seguir}>
                {paso === 'fallo' ? 'No pudimos traer más. Probar de nuevo' : `Ver más (${faltan} restantes)`}
              </Boton>
            )}
          </View>
        ) : null
      }
    />
  );
}

const s = StyleSheet.create({
  nivel: { borderTopWidth: 1, borderTopColor: '#d4d4d4', paddingTop: 12 },
});
