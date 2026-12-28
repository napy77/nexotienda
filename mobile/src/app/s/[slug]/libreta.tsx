import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { longDate, money } from '@compartido/format';
import type { MerchantAccount, Store } from '@compartido/nexopos/types';
import { ConTienda } from '@/components/ConTienda';
import { IrALaTienda } from '@/components/IrALaTienda';
import { BarraSesion, EntrarConClubPay } from '@/components/Sesion';
import { Aviso, Cargando, Contacto, Falla, Panel, SinActualizar } from '@/components/ui';
import { useCuenta } from '@/lib/cuenta';
import { c } from '@/lib/estilo';

export default function PantallaLibreta() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return (
    <ConTienda slug={slug} titulo="Mi libreta" sinCarrito sinPrecios>
      {(store) => <Libreta store={store} />}
    </ConTienda>
  );
}

/**
 * La libreta con este comercio, igual que en la web: cuánto debo y cuánto puedo cargar. El
 * detalle está en ClubPay; repetirlo es arriesgarse a mostrar dos deudas distintas (P6).
 */
function Libreta({ store }: { store: Store }) {
  const { sesion, abriendo, cuenta, fallo, recargar } = useCuenta(store.slug);
  const [tirando, setTirando] = useState(false);
  const volver = `/s/${store.slug}/libreta`;

  if (!cuenta || abriendo) return fallo ? <Falla recargar={recargar} /> : <Cargando />;
  const { account } = cuenta;
  // La sesión vale pero NexoPOS no contestó. No es "no tenés libreta".
  if (!account && sesion) return <Falla recargar={recargar} />;

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}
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
      {fallo && <SinActualizar recargar={recargar} que="Tu cuenta puede haber cambiado." />}
      <BarraSesion store={store} />
      {!account ? (
        <Aviso
          titulo="Acá no tenés la libreta abierta"
          texto={`Si ya tenés libreta con ${store.name}, entrá con tu cuenta de ClubPay. Si todavía no, se abre en el mostrador, hablando con ellos.`}
        >
          <EntrarConClubPay store={store} volver={volver} />
          <Contacto store={store} />
        </Aviso>
      ) : !account.creditEnabled && !((account.balanceCents ?? 0) > 0) ? (
        <Aviso
          titulo={`Todavía no tenés libreta con ${store.name}`}
          texto="Se abre en el mostrador, hablando con ellos. Mientras tanto podés comprar pagando de otra forma."
        >
          <Contacto store={store} />
        </Aviso>
      ) : (
        <Cuenta store={store} account={account} />
      )}
      <IrALaTienda slug={store.slug} nombre={store.name} />
    </ScrollView>
  );
}

function Cuenta({ store, account }: { store: Store; account: MerchantAccount }) {
  const debe = account.balanceCents;
  return (
    <>
      <View>
        <Text accessibilityRole="header" style={s.titulo}>
          Tu libreta con {store.name}
        </Text>
        {account.closingDay !== undefined && (
          <Text style={s.texto}>
            Cierra el {account.closingDay} de cada mes
            {account.dueDay !== undefined && ` y vence el ${account.dueDay}`}.
          </Text>
        )}
      </View>

      {/* Si el dato no vino, no se muestra la línea (P6). */}
      {debe !== undefined && (
        <View style={s.tarjeta}>
          <Text style={s.rotulo}>
            {debe > 0 ? `Le debés a ${store.name}` : 'Tu cuenta está al día'}
          </Text>
          <Text style={s.numero}>{money(debe)}</Text>
          {debe > 0 && account.currentPeriod?.dueDate && (
            <Text style={s.texto}>
              El período en curso vence el {longDate(account.currentPeriod.dueDate)}.
            </Text>
          )}
          {debe > 0 && (
            <Text style={s.texto}>
              Para pagar, entrá a <Text style={{ fontWeight: '700' }}>ClubPay</Text> → Mis comercios →{' '}
              {store.name}. Ahí elegís tarjeta, débito o Mercado Pago.
            </Text>
          )}
        </View>
      )}

      {/* `null` es sin límite, y ahí no se dice nada: "$0" sería al revés de la verdad (D32). */}
      {account.creditEnabled && account.availableCents !== null && (
        <Panel tono="verde">
          <Text style={[s.rotulo, { color: '#065f46' }]}>Disponible para comprar</Text>
          <Text style={[s.numero, { color: c.verdeFuerte }]}>{money(account.availableCents)}</Text>
        </Panel>
      )}

      {account.creditPaused && (
        <Panel tono="ambar">
          <Text style={{ fontSize: 14, fontWeight: '700', color: c.ambarFuerte }}>
            Para seguir comprando en la libreta, hablá con {store.name}.
          </Text>
          <Text style={{ fontSize: 14, color: c.ambarFuerte }}>
            Podés seguir comprando pagando de otra forma.
          </Text>
        </Panel>
      )}

      <Panel tono="gris">
        <Text style={s.texto}>
          El detalle de tus compras y tus pagos con {store.name} está en ClubPay, en Mis comercios.
          Acá ves lo que necesitás para comprar.
        </Text>
      </Panel>
      <Contacto store={store} />
    </>
  );
}

const s = StyleSheet.create({
  titulo: { fontSize: 22, lineHeight: 27, fontWeight: '900', color: c.negro },
  texto: { fontSize: 14, lineHeight: 20, color: c.texto2 },
  tarjeta: {
    gap: 6,
    backgroundColor: c.blanco,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.borde,
    padding: 16,
  },
  rotulo: { fontSize: 13, fontWeight: '700', color: c.texto3 },
  numero: { fontSize: 30, fontWeight: '900', color: c.negro },
});
