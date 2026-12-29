import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { BadgeCheck, ReceiptText, ScanBarcode, Store as IconoComercio } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { openLabel, openState } from '@compartido/horario';
import type { Store, Town, TownSearchHit } from '@compartido/nexopos/types';
import { ElegirPueblo } from '@/components/ElegirPueblo';
import { EnElPueblo } from '@/components/EnElPueblo';
import { Legales } from '@/components/Legales';
import { Aviso, Boton, Buscador, Cargando, Enlace, Falla, SinActualizar } from '@/components/ui';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/datos';
import { c } from '@/lib/estilo';
import { CLAVE_PUEBLO, guardar, leer } from '@/lib/guardado';
import { useSesiones } from '@/lib/sesion';

type Pueblo = Pick<Town, 'slug' | 'name'>;

export default function Inicio() {
  // `undefined` es que todavía no se leyó; `null`, que no eligió ninguno.
  const [pueblo, setPueblo] = useState<Pueblo | null | undefined>();
  // Los trae el enlace de un pueblo, `morrison.nexotienda.app` (`lib/enlaces.ts`).
  const { slug, name } = useLocalSearchParams<{ slug?: string; name?: string }>();
  useEffect(() => {
    if (slug && name) {
      guardar(CLAVE_PUEBLO, { slug, name });
      setPueblo({ slug, name });
    } else {
      void leer<Pueblo>(CLAVE_PUEBLO).then(setPueblo);
    }
  }, [slug, name]);

  if (pueblo === undefined) return <Cargando />;
  if (pueblo === null) {
    return (
      <>
        <Stack.Screen options={{ title: 'NexoTienda', headerRight: undefined }} />
        <ElegirPueblo
          onElegir={(p) => {
            guardar(CLAVE_PUEBLO, { slug: p.slug, name: p.name });
            setPueblo({ slug: p.slug, name: p.name });
          }}
        />
      </>
    );
  }
  return (
    <>
      <Stack.Screen
        options={{
          title: pueblo.name,
          headerRight: () => (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setPueblo(null)}>
              <Text style={s.cambiar}>Cambiar</Text>
            </Pressable>
          ),
        }}
      />
      <EnPueblo key={pueblo.slug} pueblo={pueblo} />
    </>
  );
}

/** Un buscador de existencias, no un marketplace (D11): la caja de búsqueda va primero. */
function EnPueblo({ pueblo }: { pueblo: Pueblo }) {
  const router = useRouter();
  const { abiertas } = useSesiones();
  const { datos: stores, fallo, recargar } = useDatos(`pueblo:${pueblo.slug}`, () =>
    api.listTownStores(pueblo.slug),
  );
  const [texto, setTexto] = useState('');
  const [hits, setHits] = useState<TownSearchHit[] | null>(null);
  const [estado, setEstado] = useState<'quieto' | 'buscando' | 'fallo'>('quieto');
  const [tirando, setTirando] = useState(false);
  const ultima = useRef(0);

  async function buscar() {
    const q = texto.trim();
    if (!q) return;
    const esta = ++ultima.current;
    setEstado('buscando');
    try {
      const r = await api.searchTown(pueblo.slug, q);
      if (esta !== ultima.current) return;
      setHits(r.hits);
      setEstado('quieto');
    } catch {
      if (esta === ultima.current) setEstado('fallo');
    }
  }

  function borrar() {
    ultima.current++;
    setHits(null);
    setEstado('quieto');
  }

  if (!stores) return fallo ? <Falla recargar={recargar} /> : <Cargando />;

  // Sin comercios, una caja de búsqueda promete algo que no se puede cumplir.
  if (stores.length === 0) {
    return (
      <View style={{ padding: 16 }}>
        <Aviso
          titulo={`Todavía no hay comercios en ${pueblo.name}`}
          texto="Cuando los comercios del pueblo publiquen su tienda, vas a poder buscar acá quién tiene lo que necesitás."
        />
      </View>
    );
  }

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={tirando}
          onRefresh={async () => {
            setTirando(true);
            await recargar();
            setTirando(false);
          }}
        />
      }
    >
      {fallo && <SinActualizar recargar={recargar} />}
      <View style={s.cabeza}>
        <Text accessibilityRole="header" style={s.titulo}>
          ¿Quién lo tiene en {pueblo.name}?
        </Text>
        <Text style={s.bajada}>Buscá un producto y te decimos qué comercio lo tiene cargado.</Text>
        <Buscador
          oscuro
          valor={texto}
          onCambio={setTexto}
          onBuscar={() => void buscar()}
          onBorrar={borrar}
          buscando={estado === 'buscando'}
          placeholder="Campari, yerba, tornillos…"
        />
        <Boton
          tono="blanco"
          icono={ScanBarcode}
          onPress={() =>
            router.push({
              pathname: '/escanear',
              params: { pueblo: pueblo.slug, nombre: pueblo.name },
            })
          }
        >
          Escanear un código de barras
        </Boton>
      </View>

      <View style={{ padding: 16, gap: 24 }}>
        {abiertas.length > 0 && (
          <View style={{ flexDirection: 'row' }}>
            <Enlace
              icono={ReceiptText}
              texto="Mis pedidos"
              onPress={() => router.push('/pedidos')}
            />
          </View>
        )}
        {estado === 'fallo' ? (
          <Aviso titulo="No pudimos buscar" texto="Fijate si tenés señal y probá de nuevo." />
        ) : (
          hits && <EnElPueblo hits={hits} pueblo={pueblo.name} />
        )}

        <View style={{ gap: 8 }}>
          <Text accessibilityRole="header" style={s.seccion}>
            Comercios de {pueblo.name}
          </Text>
          {stores.every((x) => !x.storefrontPublished) && (
            <Text style={s.nota}>
              Ninguno vende online todavía. Podés pasar por el local o llamarlos.
            </Text>
          )}
          {stores.map((x) => (
            <Comercio key={x.id} store={x} />
          ))}
        </View>
        <Legales />
      </View>
    </ScrollView>
  );
}

function Comercio({ store }: { store: Store }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/s/[slug]', params: { slug: store.slug } })}
      style={({ pressed }) => [s.comercio, pressed && { opacity: 0.7 }]}
    >
      <IconoComercio size={18} color={c.tenue} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Text style={{ flexShrink: 1, fontSize: 15, fontWeight: '600', color: c.negro }}>
            {store.name}
          </Text>
          {store.verified && <BadgeCheck size={15} color={c.azul} />}
        </View>
        <Text style={s.chico}>
          {[store.category, openLabel(openState(store)).text].filter(Boolean).join(' · ')}
        </Text>
        {store.address ? <Text style={s.chico}>{store.address}</Text> : null}
        <Text
          style={[s.chico, store.storefrontPublished && { color: c.azulFuerte, fontWeight: '600' }]}
        >
          {store.storefrontPublished ? 'Ver tienda' : 'Todavía no vende online'}
        </Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  cambiar: { fontSize: 15, fontWeight: '600', color: c.negro, paddingHorizontal: 8 },
  cabeza: { backgroundColor: c.negro, padding: 16, paddingVertical: 28, gap: 12 },
  titulo: { fontSize: 28, fontWeight: '900', color: c.blanco },
  bajada: { fontSize: 14, lineHeight: 20, color: '#d4d4d4', marginBottom: 6 },
  seccion: { fontSize: 13, fontWeight: '700', letterSpacing: 0.4, color: c.texto2, textTransform: 'uppercase' },
  nota: { borderRadius: 8, overflow: 'hidden', backgroundColor: c.gris2, padding: 14, fontSize: 14, color: c.texto2 },
  comercio: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: c.blanco,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.borde,
    padding: 16,
  },
  chico: { fontSize: 13, color: c.texto3 },
});
