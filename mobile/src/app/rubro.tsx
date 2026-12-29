import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { rubrosDe } from '@compartido/rubros';
import { GrillaDeLogos } from '@/components/Comercios';
import { Aviso, Cargando, Falla, SinActualizar } from '@/components/ui';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/datos';

/** Los comercios de un rubro en un pueblo. */
export default function PantallaRubro() {
  const { pueblo, id, nombre } = useLocalSearchParams<{ pueblo: string; id: string; nombre: string }>();
  const { datos: stores, fallo, recargar } = useDatos(`pueblo:${pueblo}`, () => api.listTownStores(pueblo));
  const son = stores?.filter((x) => rubrosDe(x.category).some((r) => r.id === id));
  return (
    <>
      <Stack.Screen options={{ title: nombre ?? '' }} />
      {!son ? (
        fallo ? <Falla recargar={recargar} /> : <Cargando />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          {fallo && <SinActualizar recargar={recargar} que="Los horarios pueden haber cambiado." />}
          <View style={{ padding: 16, paddingTop: 24 }}>
            {son.length > 0 ? (
              <GrillaDeLogos stores={son} />
            ) : (
              <Aviso titulo="No encontramos comercios de este rubro" />
            )}
          </View>
        </ScrollView>
      )}
    </>
  );
}
