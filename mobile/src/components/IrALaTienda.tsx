import { useRouter } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { c } from '@/lib/estilo';

/** Vuelve a la tienda si ya estaba abierta; si se llegó por el pueblo o un enlace, la abre. */
export function IrALaTienda({ slug, nombre }: { slug: string; nombre: string }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      hitSlop={6}
      onPress={() => router.dismissTo({ pathname: '/s/[slug]', params: { slug } })}
      style={{ alignSelf: 'flex-start', paddingVertical: 8 }}
    >
      <Text style={{ fontSize: 14, fontWeight: '600', color: c.azulFuerte }}>
        Ir a la tienda de {nombre}
      </Text>
    </Pressable>
  );
}
