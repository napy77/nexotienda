import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { openLabel, openState } from '@compartido/horario';
import type { Store } from '@compartido/nexopos/types';
import { c } from '@/lib/estilo';

/** Las dos primeras iniciales, para el comercio que no cargó su logo. */
const iniciales = (nombre: string) =>
  nombre.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');

export function Logo({ store, lado }: { store: Pick<Store, 'name' | 'logoUrl'>; lado: number }) {
  const forma = { width: lado, height: lado, borderRadius: lado * 0.2 };
  return store.logoUrl ? (
    <Image source={store.logoUrl} style={[s.logo, forma]} contentFit="cover" />
  ) : (
    <View style={[s.logo, s.sinLogo, forma]}>
      <Text style={{ fontSize: lado * 0.34, fontWeight: '900', color: c.negro }}>
        {iniciales(store.name)}
      </Text>
    </View>
  );
}

/** Los comercios por su logo, de a tres por renglón. */
export function GrillaDeLogos({ stores }: { stores: Store[] }) {
  const router = useRouter();
  return (
    <View style={s.grilla}>
      {stores.map((x) => {
        const { text, tone } = openLabel(openState(x));
        return (
          <Pressable
            key={x.id}
            accessibilityRole="link"
            accessibilityLabel={`${x.name}. ${x.storefrontPublished ? text : 'Todavía no vende online'}`}
            onPress={() => router.push({ pathname: '/s/[slug]', params: { slug: x.slug } })}
            style={({ pressed }) => [s.celda, pressed && { opacity: 0.7 }]}
          >
            <Logo store={x} lado={96} />
            <Text numberOfLines={2} style={s.nombre}>
              {x.name.trim()}
            </Text>
            <Text numberOfLines={1} style={[s.estado, x.storefrontPublished && tone === 'ok' && { color: '#047857' }]}>
              {x.storefrontPublished ? text : 'Sin tienda online'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  logo: { borderWidth: 1, borderColor: c.borde, backgroundColor: c.blanco },
  sinLogo: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.amarillo, borderColor: c.amarillo },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 },
  celda: { width: '33.33%', alignItems: 'center', gap: 5, paddingHorizontal: 4 },
  nombre: { fontSize: 13, fontWeight: '700', color: c.negro, textAlign: 'center' },
  estado: { fontSize: 11, color: c.texto3 },
});
