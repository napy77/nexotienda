import { BookOpenCheck, TriangleAlert, UserCheck } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Store } from '@compartido/nexopos/types';
import { dejarDeSeguir } from '@/lib/avisos';
import { useCuenta } from '@/lib/cuenta';
import { c } from '@/lib/estilo';
import { entrar, salir } from '@/lib/sesion';
import { Boton } from './ui';

/** Va a ClubPay a entrar o crear la cuenta, y vuelve a la pantalla de donde salió. */
export function EntrarConClubPay({
  store,
  volver,
  children = 'Entrar con ClubPay',
}: {
  store: Store;
  /** La ruta de esta pantalla. */
  volver: string;
  children?: string;
}) {
  const { cuenta, abriendo } = useCuenta(store.slug);
  return (
    <Boton
      icono={UserCheck}
      disabled={!cuenta || abriendo}
      onPress={() => cuenta && void entrar(store, cuenta.clubpayWeb, volver).catch((err) => console.warn('[nexotienda] no se pudo abrir ClubPay', err))}
    >
      {abriendo ? 'Abriendo tu sesión…' : children}
    </Boton>
  );
}

/**
 * De quién es la sesión abierta y cómo se cierra. **Los teléfonos se comparten**: sin esto,
 * el que agarra el de la casa ve la deuda de otro y nadie sabe que quedó abierta.
 */
export function BarraSesion({
  store,
  volver,
}: {
  store: Store;
  /** La ruta de esta pantalla. Sin esto no se ofrece entrar: ya hay otro botón que lo hace. */
  volver?: string;
}) {
  const { sesion, cuenta, aviso, abriendo } = useCuenta(store.slug);

  if (aviso && !abriendo) {
    return (
      <View style={[s.barra, { backgroundColor: c.ambarClaro, borderColor: c.ambarBorde }]}>
        <View style={s.renglon}>
          <TriangleAlert size={16} color={c.ambar} />
          <Text style={[s.texto, { color: c.ambarFuerte }]}>
            <Text style={s.fuerte}>
              {aviso === 'caduca' ? 'Tu sesión se cerró acá. ' : 'No pudimos abrir tu sesión. '}
            </Text>
            {aviso === 'caduca'
              ? `Volvé a entrar con tu cuenta de ClubPay. Si no te deja, hablá con ${store.name}.`
              : aviso === 'vencio'
                ? 'El enlace dura dos minutos. Probá entrar de nuevo.'
                : 'Fijate si tenés señal y probá entrar de nuevo.'}
          </Text>
        </View>
        {volver && <EntrarConClubPay store={store} volver={volver} />}
      </View>
    );
  }

  if (!sesion) return null;
  const conLibreta = cuenta?.account?.creditEnabled;
  return (
    <View style={[s.barra, s.renglon, { backgroundColor: c.verdeClaro, borderColor: c.verdeBorde }]}>
      <BookOpenCheck size={16} color="#047857" />
      <Text style={[s.texto, { color: c.verdeFuerte }]}>
        {conLibreta ? 'Libreta de ' : 'Entraste como '}
        <Text style={s.fuerte}>{cuenta?.displayName || sesion.nombre}</Text>
        {conLibreta ? ` abierta en ${store.name}` : ` en ${store.name}`}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Salir de la cuenta"
        hitSlop={8}
        onPress={() => {
          salir(store.slug);
          void dejarDeSeguir(store.slug);
        }}
        style={s.salir}
      >
        <Text style={{ fontSize: 13, fontWeight: '700', color: c.verdeFuerte }}>Salir</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  barra: { gap: 10, borderRadius: 10, borderWidth: 1, padding: 12 },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  texto: { flex: 1, fontSize: 14, lineHeight: 19 },
  fuerte: { fontWeight: '700' },
  salir: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.verdeBorde,
    backgroundColor: c.blanco,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
});
