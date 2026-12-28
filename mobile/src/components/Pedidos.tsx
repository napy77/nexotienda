import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { money } from '@compartido/format';
import type { OrderSummary } from '@compartido/nexopos/types';
import { estadoDe, fechaDelPedido } from '@compartido/pedido';
import { c } from '@/lib/estilo';
import { Etiqueta } from './ui';

/** Un pedido en «Mis pedidos». Con `tienda`, dice de qué comercio es. */
export function FilaPedido({
  slug,
  order: o,
  tienda,
}: {
  slug: string;
  order: OrderSummary;
  tienda?: string;
}) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() =>
        router.push({ pathname: '/s/[slug]/pedido/[code]', params: { slug, code: o.code } })
      }
      style={({ pressed }) => [s.fila, pressed && { opacity: 0.7 }]}
    >
      <View style={{ flex: 1, gap: 3 }}>
        {tienda && <Text style={{ fontSize: 15, fontWeight: '700', color: c.negro }}>{tienda}</Text>}
        <Text style={{ fontSize: 14, fontWeight: tienda ? '400' : '600', color: c.negro }}>
          {fechaDelPedido(o.createdAt)}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 13, color: c.texto3 }}>
          {o.code} · {o.slotLabel}
        </Text>
        <Etiqueta {...estadoDe(o)} />
      </View>
      <Text style={{ fontSize: 15, fontWeight: '700', color: c.negro }}>{money(o.totalCents)}</Text>
      <ChevronRight size={18} color={c.tenue} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: c.blanco,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.borde,
    padding: 14,
  },
});
