import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { ApiError } from '@compartido/api/cliente';
import { FilaPedido } from '@/components/Pedidos';
import { Aviso, Cargando, Falla, Panel, SinActualizar } from '@/components/ui';
import { compra } from '@/lib/api';
import { useDatos } from '@/lib/datos';
import { c } from '@/lib/estilo';
import { salir, useSesiones, type Abierta } from '@/lib/sesion';

/**
 * Los últimos pedidos de todos los comercios donde se entró **desde este teléfono**.
 *
 * Los junta el teléfono y nadie más: se le pregunta a cada comercio por lo suyo, con su
 * propia sesión. De nuestro lado no hay ninguna pregunta que los cruce (P3).
 */
async function traer(abiertas: Abierta[]) {
  const partes = await Promise.all(
    abiertas.map(async (a) => {
      try {
        const { items } = await compra.misPedidos(a.slug, a.token);
        return { a, items, estado: 'bien' as const };
      } catch (err) {
        const cerrada = err instanceof ApiError && err.code === 'sesion_cerrada';
        return { a, items: [], estado: cerrada ? ('cerrada' as const) : ('fallo' as const) };
      }
    }),
  );
  // Si no contestó ninguno no hay nada para mostrar, y eso no es "no tenés pedidos".
  if (partes.length > 0 && partes.every((p) => p.estado === 'fallo')) {
    throw new Error('Ningún comercio contestó');
  }
  return partes;
}

export default function PantallaMisPedidos() {
  const { lista, abiertas } = useSesiones();
  const { datos, fallo, recargar } = useDatos(
    lista ? `pedidos:${abiertas.map((a) => a.desde).join()}` : null,
    () => traer(abiertas),
  );
  const [tirando, setTirando] = useState(false);

  const [cerradas, setCerradas] = useState<string[]>([]);
  useEffect(() => {
    const nuevas = (datos ?? []).filter((p) => p.estado === 'cerrada');
    if (nuevas.length === 0) return;
    setCerradas((antes) => [...antes, ...nuevas.map((p) => p.a.tienda)]);
    for (const p of nuevas) salir(p.a.slug, 'caduca');
  }, [datos]);

  const cabeza = <Stack.Screen options={{ title: 'Mis pedidos' }} />;
  if (!datos) {
    return (
      <>
        {cabeza}
        {fallo ? <Falla recargar={recargar} /> : <Cargando />}
      </>
    );
  }

  const pedidos = datos
    .flatMap((p) => p.items.map((o) => ({ o, a: p.a })))
    .sort((x, y) => Date.parse(y.o.createdAt) - Date.parse(x.o.createdAt));
  const faltan = datos.filter((p) => p.estado === 'fallo').map((p) => p.a.tienda);

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 10 }}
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
      {cabeza}
      {fallo && <SinActualizar recargar={recargar} que="Puede haber novedades." />}
      <Text style={{ fontSize: 14, lineHeight: 20, color: c.texto2, marginBottom: 4 }}>
        Los últimos que hiciste con tu cuenta en los comercios donde entraste desde este teléfono.
      </Text>
      {faltan.length > 0 && (
        <Panel tono="ambar">
          <Text style={{ fontSize: 14, lineHeight: 20, color: c.ambarFuerte }}>
            No pudimos traer los de {faltan.join(', ')}. Probá de nuevo en un momento.
          </Text>
        </Panel>
      )}
      {cerradas.length > 0 && (
        <Panel tono="ambar">
          <Text style={{ fontSize: 14, lineHeight: 20, color: c.ambarFuerte }}>
            Tu sesión se cerró en {cerradas.join(', ')}. Para ver esos pedidos, abrí la tienda y volvé
            a entrar.
          </Text>
        </Panel>
      )}
      {pedidos.length === 0 && faltan.length === 0 ? (
        <Aviso
          titulo="Acá no hay pedidos para mostrar"
          texto="Para ver los de un comercio, abrí su tienda y entrá con tu cuenta de ClubPay en Mis pedidos."
        />
      ) : (
        <View style={{ gap: 10 }}>
          {pedidos.map(({ o, a }) => (
            <FilaPedido key={`${a.slug}/${o.code}`} slug={a.slug} order={o} tienda={a.tienda} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}
