import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { availabilityLabel } from '@compartido/disponibilidad';
import { money } from '@compartido/format';
import type { TownSearchHit } from '@compartido/nexopos/types';
import { c } from '@/lib/estilo';
import { Aviso } from './ui';

/** Quién lo tiene. Nunca se afirma que nadie lo tiene (P5). */
export function EnElPueblo({
  hits,
  pueblo,
  alAbrir,
}: {
  hits: TownSearchHit[];
  pueblo: string;
  /** Antes de ir a otra pantalla. El lector se cierra, así volver no cae en él. */
  alAbrir?: () => void;
}) {
  const router = useRouter();
  if (hits.length === 0) {
    return (
      <Aviso
        titulo={`No lo encontramos cargado en ${pueblo}`}
        texto="Puede que algún comercio lo tenga y no lo esté mostrando. Probá preguntando directamente."
      />
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={s.seccion}>
        {hits.length} {hits.length === 1 ? 'resultado' : 'resultados'}
      </Text>
      {hits.map(({ product, store }) => (
        <Pressable
          key={`${store.id}-${product.id}`}
          accessibilityRole="link"
          disabled={!store.storefrontPublished}
          onPress={() => {
            alAbrir?.();
            router.push({
              pathname: '/s/[slug]/producto/[id]',
              params: { slug: store.slug, id: product.id },
            });
          }}
          style={({ pressed }) => [s.fila, pressed && { opacity: 0.7 }]}
        >
          {product.imageUrl && (
            <Image source={product.imageUrl} style={s.foto} contentFit="contain" />
          )}
          <View style={{ flex: 1 }}>
            <Text numberOfLines={2} style={s.nombre}>
              {product.name}
            </Text>
            <Text style={s.chico}>
              {store.name} · {availabilityLabel(product.availability).text}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: c.negro }}>
              {money(product.priceCents)}
            </Text>
            {store.storefrontPublished && (
              <Pressable
                accessibilityRole="link"
                hitSlop={10}
                onPress={() => {
                  alAbrir?.();
                  router.push({ pathname: '/s/[slug]', params: { slug: store.slug } });
                }}
              >
                <Text style={s.enlace}>Ir a la tienda</Text>
              </Pressable>
            )}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  seccion: { fontSize: 13, fontWeight: '700', letterSpacing: 0.4, color: c.texto2, textTransform: 'uppercase' },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: c.blanco,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.borde,
    padding: 12,
  },
  foto: { width: 56, height: 56, borderRadius: 8, backgroundColor: c.gris },
  nombre: { fontSize: 14, fontWeight: '600', color: c.negro },
  chico: { fontSize: 12, color: c.texto3, marginTop: 2 },
  enlace: { fontSize: 12, fontWeight: '600', color: c.azulFuerte, marginTop: 6 },
});
