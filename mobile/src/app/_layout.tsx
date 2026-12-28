import Constants from 'expo-constants';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { esMasVieja, versionMinima } from '@/lib/api';
import { c } from '@/lib/estilo';

/** Quien entra por un enlace compartido tiene el inicio atrás: si no, no hay a dónde volver. */
export const unstable_settings = { anchor: 'index' };

export default function Layout() {
  const [vieja, setVieja] = useState(false);

  useEffect(() => {
    versionMinima()
      .then((minima) => setVieja(esMasVieja(Constants.expoConfig?.version ?? '0.0.0', minima)))
      // Sin señal no se sabe, y no saber no es razón para cerrarle la app a nadie.
      .catch(() => {});
  }, []);

  if (vieja) {
    return (
      <View style={s.vieja}>
        <Text style={s.titulo}>Hay una versión nueva</Text>
        <Text style={s.texto}>
          Esta ya no puede mostrarte bien las tiendas. Actualizá NexoTienda desde la tienda de
          aplicaciones de tu teléfono.
        </Text>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.amarillo },
          headerTintColor: c.negro,
          headerTitleStyle: { fontWeight: '800' },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: c.fondo },
          title: '',
        }}
      >
        <Stack.Screen
          name="escanear"
          options={{
            title: 'Escanear',
            presentation: 'modal',
            headerLeft: () => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
                hitSlop={8}
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
                style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={22} color={c.negro} />
              </Pressable>
            ),
          }}
        />
      </Stack>
    </>
  );
}

const s = StyleSheet.create({
  vieja: { flex: 1, justifyContent: 'center', padding: 32, backgroundColor: c.amarillo },
  titulo: { fontSize: 28, fontWeight: '900', color: c.negro },
  texto: { fontSize: 16, lineHeight: 23, color: c.texto, marginTop: 10 },
});
