import { Linking, StyleSheet, Text, View } from 'react-native';
import { ELIMINAR_CUENTA, PRIVACIDAD } from '@compartido/legales';
import { abrirEnNavegador } from '@/lib/navegador';
import { c } from '@/lib/estilo';

/** Al pie, igual que en la web. Las tiendas de aplicaciones piden que las dos estén a mano. */
export function Legales() {
  const abrir = (url: string) =>
    void abrirEnNavegador(url).catch(() => Linking.openURL(url).catch(() => {}));
  return (
    <View style={s.fila}>
      <Text accessibilityRole="link" onPress={() => abrir(PRIVACIDAD)} style={s.texto}>
        Privacidad
      </Text>
      <Text accessibilityRole="link" onPress={() => abrir(ELIMINAR_CUENTA)} style={s.texto}>
        Eliminar mi cuenta de ClubPay
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  fila: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 20 },
  texto: { paddingVertical: 10, fontSize: 13, color: c.texto2, textDecorationLine: 'underline' },
});
