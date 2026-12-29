import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronDown, MapPin, ReceiptText, ScanBarcode } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Town, TownSearchHit } from '@compartido/nexopos/types';
import { rubrosQueHay } from '@compartido/rubros';
import { GrillaDeLogos } from '@/components/Comercios';
import { ElegirPueblo } from '@/components/ElegirPueblo';
import { EnElPueblo } from '@/components/EnElPueblo';
import { Estanteria } from '@/components/Estanteria';
import { Legales } from '@/components/Legales';
import { Banner, Publicidades, Rubros } from '@/components/PortadaPueblo';
import { Aviso, Buscador, Cargando, Falla, SinActualizar } from '@/components/ui';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/datos';
import { c } from '@/lib/estilo';
import { CLAVE_PUEBLO, guardar, leer } from '@/lib/guardado';
import { useSesiones } from '@/lib/sesion';
import { buscarPueblo } from '@/lib/ubicacion';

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

  // La primera vez se busca el pueblo; el que toca para cambiarlo, elige.
  const [cambiando, setCambiando] = useState(false);
  const elegir = useCallback((p: Pueblo) => {
    guardar(CLAVE_PUEBLO, { slug: p.slug, name: p.name });
    setPueblo({ slug: p.slug, name: p.name });
  }, []);

  if (pueblo === undefined) return <Cargando />;
  if (pueblo === null) {
    return (
      <>
        <Stack.Screen
          options={{ title: 'NexoTienda', headerTitle: undefined, headerRight: undefined }}
        />
        <ElegirPueblo onElegir={elegir} detectar={!cambiando} />
      </>
    );
  }
  return (
    <>
      <Stack.Screen
        options={{
          title: pueblo.name,
          headerTitle: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Estás en ${pueblo.name}. Cambiar de pueblo`}
              hitSlop={10}
              onPress={() => {
                setCambiando(true);
                setPueblo(null);
              }}
              style={s.lugar}
            >
              <MapPin size={18} color={c.negro} />
              <Text numberOfLines={1} style={s.lugarNombre}>
                {pueblo.name}
              </Text>
              <ChevronDown size={18} color={c.negro} />
            </Pressable>
          ),
          headerRight: () => <MisPedidos />,
        }}
      />
      <EnPueblo key={pueblo.slug} pueblo={pueblo} onElegir={elegir} />
    </>
  );
}

function MisPedidos() {
  const router = useRouter();
  const { abiertas } = useSesiones();
  if (abiertas.length === 0) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Mis pedidos"
      hitSlop={8}
      onPress={() => router.push('/pedidos')}
      style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
    >
      <ReceiptText size={22} color={c.negro} />
    </Pressable>
  );
}

/** Si el teléfono está en otro pueblo se ofrece, no se cambia solo. Nunca pide permiso acá. */
function OtroPueblo({ actual, towns, onElegir }: { actual: string; towns: Town[]; onElegir: (p: Pueblo) => void }) {
  const [otro, setOtro] = useState<Town | null>(null);
  const miro = useRef(false);
  useEffect(() => {
    if (miro.current) return;
    miro.current = true;
    void buscarPueblo(towns, false).then((r) => {
      if (r.como === 'encontrado' && r.town.slug !== actual) setOtro(r.town);
    });
  }, [towns, actual]);
  if (!otro) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => onElegir(otro)} style={s.otro}>
      <MapPin size={16} color={c.azulFuerte} />
      <Text style={s.otroTexto}>Parece que estás en {otro.name}. Tocá para ver sus comercios.</Text>
    </Pressable>
  );
}

/** Un buscador de existencias, no un marketplace (D11): la caja de búsqueda va primero. */
function EnPueblo({ pueblo, onElegir }: { pueblo: Pueblo; onElegir: (p: Pueblo) => void }) {
  const router = useRouter();
  const { datos: stores, fallo, recargar } = useDatos(`pueblo:${pueblo.slug}`, () =>
    api.listTownStores(pueblo.slug),
  );
  // Lo que acompaña: si no viene, la pantalla se ve igual sin eso.
  const { datos: towns, recargar: recargarPueblos } = useDatos('pueblos', () => api.listTowns());
  const { datos: ofertas, recargar: recargarOfertas } = useDatos(`ofertas:${pueblo.slug}`, () =>
    api.listTownOffers(pueblo.slug),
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

  const este = towns?.find((t) => t.slug === pueblo.slug);
  const conTienda = (ofertas ?? []).flatMap((o) => {
    const store = stores.find((x) => x.slug === o.storeSlug);
    return store ? [{ ...o, store }] : [];
  });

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
            await Promise.all([recargar(), recargarPueblos(), recargarOfertas()]);
            setTirando(false);
          }}
        />
      }
    >
      {fallo && <SinActualizar recargar={recargar} />}
      <View style={s.cabeza}>
        <View style={{ flex: 1 }}>
          <Buscador
            valor={texto}
            onCambio={setTexto}
            onBuscar={() => void buscar()}
            onBorrar={borrar}
            buscando={estado === 'buscando'}
            placeholder="¿Qué estás buscando?"
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Escanear un código de barras"
          onPress={() =>
            router.push({
              pathname: '/escanear',
              params: { pueblo: pueblo.slug, nombre: pueblo.name },
            })
          }
          style={s.escanear}
        >
          <ScanBarcode size={22} color={c.negro} />
        </Pressable>
      </View>
      {towns && <OtroPueblo actual={pueblo.slug} towns={towns} onElegir={onElegir} />}

      {estado === 'fallo' ? (
        <View style={s.parte}>
          <Aviso titulo="No pudimos buscar" texto="Fijate si tenés señal y probá de nuevo." />
        </View>
      ) : (
        hits && (
          <View style={s.parte}>
            <EnElPueblo hits={hits} pueblo={pueblo.name} />
          </View>
        )
      )}

      <View style={{ gap: 28, paddingTop: 16 }}>
        <Banner pueblo={pueblo.name} foto={este?.bannerUrl} stores={stores} />
        <Rubros
          rubros={rubrosQueHay(stores)}
          onElegir={({ id, nombre }) =>
            router.push({ pathname: '/rubro', params: { pueblo: pueblo.slug, id, nombre } })
          }
        />
        <View style={{ paddingHorizontal: 16, gap: 14 }}>
          <Text accessibilityRole="header" style={s.seccion}>
            Comercios de {pueblo.name}
          </Text>
          <GrillaDeLogos stores={stores} />
        </View>
        <Publicidades ads={este?.ads ?? []} />
        {conTienda.length > 0 && (
          <View>
            <Text accessibilityRole="header" style={[s.seccion, { paddingHorizontal: 16, marginBottom: 14 }]}>
              Ofertas en {pueblo.name}
            </Text>
            {conTienda.map(({ store, campaign, products }) => (
              <Estanteria
                key={`${store.id}-${campaign.id}`}
                titulo={`${store.name.trim()}: ${campaign.name}`}
                store={store}
                products={products}
                enOferta
                hasta={campaign.discountPercent}
                href={{ pathname: '/s/[slug]/ofertas/[id]', params: { slug: store.slug, id: campaign.id } }}
              />
            ))}
          </View>
        )}
        <View style={{ paddingHorizontal: 16 }}>
          <Legales />
        </View>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  lugar: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lugarNombre: { flexShrink: 1, fontSize: 18, fontWeight: '800', color: c.negro },
  cabeza: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: c.amarillo,
    paddingHorizontal: 16,
    paddingBottom: 14,
    paddingTop: 4,
  },
  escanear: {
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: c.blanco,
  },
  otro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.azulClaro,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  otroTexto: { flex: 1, fontSize: 14, fontWeight: '600', color: c.azulFuerte },
  parte: { padding: 16, paddingBottom: 0 },
  seccion: { fontSize: 20, fontWeight: '900', color: c.negro },
});
