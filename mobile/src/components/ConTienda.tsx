import { Redirect, Stack } from 'expo-router';
import { BadgeCheck, Clock, MapPin } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Store } from '@compartido/nexopos/types';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/datos';
import { c } from '@/lib/estilo';
import { BotonCarrito } from './BotonCarrito';
import { Aviso, Cargando, Contacto, Falla, SinActualizar } from './ui';

/**
 * Lo que hacen todas las pantallas de una tienda antes de mostrar lo suyo: resolver el
 * comercio, seguirlo si cambió de dirección y mostrar el cartel si no publicó.
 */
export function ConTienda({
  slug,
  titulo,
  sinCarrito,
  sinPrecios,
  children,
}: {
  slug: string;
  /** Si falta, el nombre del comercio. */
  titulo?: string;
  sinCarrito?: boolean;
  /** No muestra precios vigentes: avisa ella de lo suyo si no se pudo actualizar. */
  sinPrecios?: boolean;
  children: (store: Store) => ReactNode;
}) {
  const { datos, fallo, recargar } = useDatos(`tienda:${slug}`, () => api.resolveHost(slug));

  if (datos === undefined) return fallo ? <Falla recargar={recargar} /> : <Cargando />;
  if (datos?.kind === 'moved') {
    return <Redirect href={{ pathname: '/s/[slug]', params: { slug: datos.slug } }} />;
  }
  if (datos?.kind !== 'store') {
    return (
      <View style={{ padding: 16 }}>
        <Stack.Screen options={{ title: '' }} />
        <Aviso titulo="No encontramos esta tienda" texto="Fijate si el enlace está completo." />
      </View>
    );
  }

  const { store } = datos;
  const vende = store.storefrontPublished;
  return (
    <>
      <Stack.Screen
        options={{
          title: titulo ?? store.name,
          headerRight: vende && !sinCarrito ? () => <BotonCarrito slug={slug} /> : undefined,
        }}
      />
      {fallo && !sinPrecios && <SinActualizar recargar={recargar} />}
      {vende ? children(store) : <SinTienda store={store} />}
    </>
  );
}

/** Comercio con cartel pero sin tienda publicada (D16): lo que sabemos, sin catálogo vacío. */
function SinTienda({ store }: { store: Store }) {
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <View style={s.tarjeta}>
        <View style={s.renglon}>
          <Text accessibilityRole="header" style={s.nombre}>
            {store.name}
          </Text>
          {store.verified && <BadgeCheck size={20} color={c.azul} />}
        </View>
        <Text style={s.texto}>{store.category}</Text>
        <View style={{ marginVertical: 20, gap: 8 }}>
          <View style={s.renglon}>
            <MapPin size={16} color={c.tenue} />
            <Text style={[s.texto, { flex: 1 }]}>{store.address}</Text>
          </View>
          {store.openingHours ? (
            <View style={s.renglon}>
              <Clock size={16} color={c.tenue} />
              <Text style={[s.texto, { flex: 1 }]}>{store.openingHours}</Text>
            </View>
          ) : null}
        </View>
        <Text style={s.nota}>
          {store.name} todavía no publicó su tienda online. Si tenés cuenta corriente con ellos, la
          ves igual desde ClubPay.
        </Text>
        <Contacto store={store} />
        {!store.verified && (
          <Text style={{ fontSize: 12, color: c.texto3, marginTop: 14 }}>
            Estos datos no fueron confirmados por el comercio.
          </Text>
        )}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  tarjeta: { backgroundColor: c.blanco, borderRadius: 16, borderWidth: 1, borderColor: c.borde, padding: 24 },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nombre: { flexShrink: 1, fontSize: 23, fontWeight: '900', color: c.negro },
  texto: { fontSize: 14, lineHeight: 20, color: c.texto2 },
  nota: {
    overflow: 'hidden',
    borderRadius: 8,
    backgroundColor: c.gris,
    padding: 14,
    fontSize: 14,
    lineHeight: 20,
    color: c.texto2,
    marginBottom: 16,
  },
});
