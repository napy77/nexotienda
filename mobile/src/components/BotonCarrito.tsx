import { useRouter } from 'expo-router';
import { ShoppingCart } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCarrito } from '@/lib/carrito';
import { c } from '@/lib/estilo';

export function BotonCarrito({ slug }: { slug: string }) {
  const router = useRouter();
  const { unidades } = useCarrito(slug);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Carrito, ${unidades} ${unidades === 1 ? 'unidad' : 'unidades'}`}
      hitSlop={8}
      onPress={() => router.push({ pathname: '/s/[slug]/carrito', params: { slug } })}
      style={s.boton}
    >
      <ShoppingCart size={22} color={c.negro} />
      {unidades > 0 && (
        <View style={s.globo}>
          <Text style={s.numero}>{unidades}</Text>
        </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  boton: { width: 44, height: 40, alignItems: 'center', justifyContent: 'center' },
  globo: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.azul,
  },
  numero: { fontSize: 11, fontWeight: '700', color: c.blanco },
});
