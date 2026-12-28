import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Clock, Moon, ShoppingBag, Trash2 } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { closedPolicy } from '@compartido/cerrado';
import { money } from '@compartido/format';
import { openState } from '@compartido/horario';
import type { Store } from '@compartido/nexopos/types';
import { ConTienda } from '@/components/ConTienda';
import { Paso } from '@/components/Producto';
import { Boton, Contacto } from '@/components/ui';
import { useCarrito } from '@/lib/carrito';
import { c } from '@/lib/estilo';

export default function PantallaCarrito() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return (
    <ConTienda slug={slug} titulo="Tu carrito" sinCarrito>
      {(store) => <Carrito store={store} />}
    </ConTienda>
  );
}

function Carrito({ store }: { store: Store }) {
  const router = useRouter();
  const carrito = useCarrito(store.slug);

  if (carrito.lines.length === 0) {
    return (
      <View style={s.vacio}>
        <ShoppingBag size={38} color={c.tenue} />
        <Text style={{ fontSize: 15, fontWeight: '600', color: c.texto }}>Todavía no pusiste nada</Text>
        <Boton
          onPress={() => router.dismissTo({ pathname: '/s/[slug]', params: { slug: store.slug } })}
        >
          Seguir mirando
        </Boton>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}>
      <Cerrado store={store} />

      <View style={s.tarjeta}>
        <Text style={s.comercio}>{store.name}</Text>
        {carrito.lines.map(({ product, quantity }) => (
          <View key={product.id} style={s.linea}>
            {product.imageUrl ? (
              <Image source={product.imageUrl} style={s.foto} contentFit="contain" />
            ) : null}
            <View style={{ flex: 1 }}>
              <Text numberOfLines={2} style={{ fontSize: 14, fontWeight: '600', color: c.negro }}>
                {product.name}
              </Text>
              <Text style={{ fontSize: 13, color: c.texto3, marginTop: 2 }}>
                {money(product.priceCents)} / {product.unit}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <View style={s.menos}>
                  <Paso signo="menos" onPress={() => void carrito.sumar(product, -1)} />
                </View>
                <Text style={s.cantidad}>{quantity}</Text>
                <Paso
                  signo="mas"
                  disabled={carrito.enElTope(product)}
                  onPress={() => void carrito.sumar(product, 1)}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Sacar ${product.name} del carrito`}
                  hitSlop={8}
                  onPress={() => void carrito.sacar(product.id)}
                  style={{ marginLeft: 8, padding: 8 }}
                >
                  <Trash2 size={18} color={c.texto3} />
                </Pressable>
              </View>
              {carrito.enElTope(product) && (
                <Text style={{ fontSize: 12, color: c.texto3, marginTop: 4 }}>Es todo lo que hay</Text>
              )}
            </View>
            <Text style={{ fontSize: 15, fontWeight: '700', color: c.negro }}>
              {money(product.priceCents * quantity)}
            </Text>
          </View>
        ))}
        <View style={s.total}>
          <Text style={{ fontSize: 15, color: c.texto2 }}>Productos</Text>
          <Text style={{ fontSize: 22, fontWeight: '900', color: c.negro }}>
            {money(carrito.subtotalCents)}
          </Text>
        </View>
      </View>

      {/* Etapa 3: acá va el pedido. */}
      <View style={[s.tarjeta, { padding: 16, gap: 12 }]}>
        <Text style={{ fontSize: 14, lineHeight: 20, color: c.texto2 }}>
          Todavía no se puede mandar el pedido desde la app. Lo que pusiste queda guardado en este
          teléfono.
        </Text>
        <Contacto store={store} />
      </View>
    </ScrollView>
  );
}

/** Lo mismo que dice la web: lo que se hace en el momento no se encarga con el comercio cerrado. */
function Cerrado({ store }: { store: Store }) {
  const carrito = useCarrito(store.slug);
  const estado = openState(store);
  const cierre = closedPolicy(estado, carrito.lines);
  if (cierre.kind === 'libre' || estado.kind !== 'cerrado') return null;

  if (cierre.kind === 'confirmar') {
    return (
      <View style={s.cerrado}>
        <View style={s.cerradoTitulo}>
          <Clock size={16} color={c.ambar} />
          <Text style={s.cerradoNombre}>{store.name} está cerrado ahora</Text>
        </View>
        <Text style={s.cerradoTexto}>
          {estado.abreEn ? `Abre ${estado.abreEn}` : 'Abre más tarde'}
          {estado.abreLabel ? ` (${estado.abreLabel.toLowerCase()})` : ''}. Si lo dejás encargado, lo
          van a ver al abrir.
        </Text>
      </View>
    );
  }

  const { items } = cierre;
  const uno = items.length === 1;
  return (
    <View style={s.cerrado}>
      <View style={s.cerradoTitulo}>
        <Moon size={16} color={c.ambar} />
        <Text style={s.cerradoNombre}>{store.name} está cerrado</Text>
      </View>
      <Text style={s.cerradoTexto}>
        {items.map((i) => i.name).join(', ')} {uno ? 'se hace' : 'se hacen'} en el momento, así que no
        se puede encargar para después. {estado.abreLabel ?? 'Volvé cuando abra'}.
      </Text>
      {carrito.lines.length > items.length && (
        <Boton tono="ambar" onPress={() => items.forEach((i) => void carrito.sacar(i.id))}>
          {uno ? 'Sacarlo' : 'Sacarlos'} y seguir con el resto
        </Boton>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  vacio: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  tarjeta: { backgroundColor: c.blanco, borderRadius: 12, borderWidth: 1, borderColor: c.borde },
  comercio: { fontSize: 14, fontWeight: '700', color: c.negro, padding: 16, paddingBottom: 4 },
  linea: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: c.gris2,
  },
  foto: { width: 60, height: 60, borderRadius: 8, backgroundColor: c.gris },
  menos: { borderRadius: 7, borderWidth: 1, borderColor: '#d4d4d4' },
  cantidad: { minWidth: 28, textAlign: 'center', fontSize: 15, fontWeight: '700', color: c.negro },
  total: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', padding: 16 },
  cerrado: {
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.ambarBorde,
    backgroundColor: c.ambarClaro,
    padding: 16,
  },
  cerradoTitulo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cerradoNombre: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: c.ambarFuerte },
  cerradoTexto: { fontSize: 14, lineHeight: 20, color: c.ambarFuerte },
});
