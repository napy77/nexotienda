import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import type { OrderSummary, Store } from '@compartido/nexopos/types';
import { ConTienda } from '@/components/ConTienda';
import { IrALaTienda } from '@/components/IrALaTienda';
import { FilaPedido } from '@/components/Pedidos';
import { BarraSesion, EntrarConClubPay } from '@/components/Sesion';
import { Aviso, Boton, Cargando, Falla, SinActualizar } from '@/components/ui';
import { compra } from '@/lib/api';
import { useCuenta } from '@/lib/cuenta';
import { useDatos } from '@/lib/datos';
import { c } from '@/lib/estilo';
import type { Abierta } from '@/lib/sesion';

export default function PantallaPedidos() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return (
    <ConTienda slug={slug} titulo="Mis pedidos" sinCarrito sinPrecios>
      {(store) => <Pedidos store={store} />}
    </ConTienda>
  );
}

/** Los de este comercio, por la cuenta de la sesión: se ven igual en cualquier aparato. */
function Pedidos({ store }: { store: Store }) {
  const { lista, sesion, abriendo, cuenta, fallo, recargar } = useCuenta(store.slug);
  const volver = `/s/${store.slug}/pedidos`;

  if (!lista || abriendo) return <Cargando />;
  if (!sesion) {
    if (!cuenta) return fallo ? <Falla recargar={recargar} /> : <Cargando />;
    return (
      <View style={{ padding: 16, gap: 14 }}>
        <BarraSesion store={store} />
        <Aviso
          titulo="Entrá para ver tus pedidos"
          texto={`Vas a ver los que hiciste en ${store.name} con tu cuenta de ClubPay.`}
        >
          <EntrarConClubPay store={store} volver={volver} />
        </Aviso>
      </View>
    );
  }
  return <Lista key={sesion.desde} store={store} sesion={sesion} />;
}

function Lista({ store, sesion }: { store: Store; sesion: Abierta }) {
  const { datos, fallo, recargar } = useDatos(`pedidos:${store.slug}:${sesion.desde}`, () =>
    compra.misPedidos(store.slug, sesion.token),
  );
  // Lo que se trajo con «Ver los anteriores». La primera página se actualiza por su lado.
  const [mas, setMas] = useState<{ items: OrderSummary[]; cursor: string | null } | null>(null);
  const [trayendo, setTrayendo] = useState(false);
  const [falloMas, setFalloMas] = useState(false);
  const [tirando, setTirando] = useState(false);

  if (!datos) return fallo ? <Falla recargar={recargar} /> : <Cargando />;

  const cursor = mas ? mas.cursor : datos.nextCursor;
  // Un pedido nuevo corre la página: el mismo puede venir en las dos.
  const vistos = new Set(datos.items.map((o) => o.code));
  const items = [...datos.items, ...(mas?.items ?? []).filter((o) => !vistos.has(o.code))];

  async function anteriores() {
    if (!cursor) return;
    setTrayendo(true);
    setFalloMas(false);
    try {
      const p = await compra.misPedidos(store.slug, sesion.token, cursor);
      setMas((m) => ({ items: [...(m?.items ?? []), ...p.items], cursor: p.nextCursor }));
    } catch {
      setFalloMas(true);
    } finally {
      setTrayendo(false);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 10 }}
      refreshControl={
        <RefreshControl
          refreshing={tirando}
          onRefresh={async () => {
            setTirando(true);
            setMas(null);
            await recargar();
            setTirando(false);
          }}
        />
      }
    >
      {fallo && <SinActualizar recargar={recargar} que="Puede haber novedades." />}
      <BarraSesion store={store} />
      <Text style={{ fontSize: 14, color: c.texto2, marginVertical: 4 }}>
        Los que hiciste en {store.name} con tu cuenta.
      </Text>
      {items.length === 0 ? (
        <Aviso titulo="Todavía no hay pedidos hechos con esta cuenta." />
      ) : (
        items.map((o) => <FilaPedido key={o.code} slug={store.slug} order={o} />)
      )}
      {falloMas && (
        <Text style={{ fontSize: 14, color: c.rojoTexto }}>
          No pudimos traer los anteriores. Probá de nuevo en un momento.
        </Text>
      )}
      {cursor && (
        <Boton tono="blanco" disabled={trayendo} onPress={() => void anteriores()}>
          {trayendo ? 'Trayendo…' : 'Ver los anteriores'}
        </Boton>
      )}
      <IrALaTienda slug={store.slug} nombre={store.name} />
    </ScrollView>
  );
}
