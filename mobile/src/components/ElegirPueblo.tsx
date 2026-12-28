import { ChevronRight, MapPin } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Town } from '@compartido/nexopos/types';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/datos';
import { c } from '@/lib/estilo';
import { Aviso, Cargando, Falla } from './ui';

export function ElegirPueblo({ onElegir }: { onElegir: (t: Town) => void }) {
  const { datos: pueblos, fallo, recargar } = useDatos('pueblos', () => api.listTowns());
  if (!pueblos) return fallo ? <Falla recargar={recargar} /> : <Cargando />;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
      <Text accessibilityRole="header" style={s.titulo}>
        ¿En qué pueblo comprás?
      </Text>
      {pueblos.length === 0 && (
        <Aviso
          titulo="Todavía no hay comercios"
          texto="Cuando los comercios publiquen su tienda, vas a poder elegir tu pueblo acá."
        />
      )}
      {pueblos.map((t) => (
        <Pressable
          key={t.slug}
          accessibilityRole="button"
          onPress={() => onElegir(t)}
          style={({ pressed }) => [s.fila, pressed && { opacity: 0.7 }]}
        >
          <MapPin size={20} color={c.texto3} />
          <View style={{ flex: 1 }}>
            <Text style={s.nombre}>{t.name}</Text>
            <Text style={{ fontSize: 13, color: c.texto3 }}>
              {[t.province, `${t.storeCount} ${t.storeCount === 1 ? 'comercio' : 'comercios'}`]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <ChevronRight size={20} color={c.tenue} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  titulo: { fontSize: 26, fontWeight: '900', color: c.negro, marginVertical: 12 },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: c.blanco,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.borde,
    padding: 16,
  },
  nombre: { fontSize: 16, fontWeight: '700', color: c.negro },
});
