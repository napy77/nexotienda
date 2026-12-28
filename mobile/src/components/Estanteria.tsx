import { Link, type Href } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import type { Product, Store } from '@compartido/nexopos/types';
import { c } from '@/lib/estilo';
import { Tarjeta } from './Producto';

/** Título y una fila que se corre con el dedo. Sin productos no se dibuja. */
export function Estanteria({
  titulo,
  store,
  products,
  enOferta,
  hasta,
  href,
}: {
  titulo: string;
  store: Store;
  products: Product[];
  enOferta?: boolean;
  /** El descuento más alto de la tanda. Va con "hasta" adelante: es un techo. */
  hasta?: number;
  href?: Href;
}) {
  if (products.length === 0) return null;
  return (
    <View style={{ marginBottom: 28 }}>
      <View style={s.encabezado}>
        <Text accessibilityRole="header" style={s.titulo}>
          {titulo}
        </Text>
        {hasta !== undefined && hasta > 0 && <Text style={s.hasta}>hasta {Math.round(hasta)}%</Text>}
        {href && (
          <Link href={href} style={s.todas}>
            Ver todas ›
          </Link>
        )}
        <Text style={s.cuantos}>
          {products.length} {products.length === 1 ? 'producto' : 'productos'}
        </Text>
      </View>
      <FlatList
        horizontal
        data={products}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => (
          <View style={{ width: 178 }}>
            <Tarjeta product={item} store={store} enOferta={enOferta} />
          </View>
        )}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  encabezado: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  titulo: { fontSize: 18, fontWeight: '900', color: c.negro, flexShrink: 1 },
  hasta: {
    overflow: 'hidden',
    borderRadius: 4,
    backgroundColor: c.rojo,
    color: c.blanco,
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  todas: { fontSize: 14, fontWeight: '600', color: c.azulFuerte, paddingVertical: 8 },
  cuantos: { marginLeft: 'auto', fontSize: 12, color: c.texto3 },
});
