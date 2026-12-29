import { ChevronRight, LocateFixed, MapPin } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Town } from '@compartido/nexopos/types';
import { api } from '@/lib/api';
import { useDatos } from '@/lib/datos';
import { c } from '@/lib/estilo';
import { buscarPueblo, type Busqueda } from '@/lib/ubicacion';
import { Aviso, Boton, Cargando, Falla } from './ui';

const NO_SE_PUDO: Record<Exclude<Busqueda['como'], 'encontrado'>, string> = {
  lejos: 'No encontramos comercios con tienda cerca de donde estás. Elegí un pueblo de la lista.',
  sin_permiso: 'Sin tu ubicación no sabemos en qué pueblo estás. Elegilo de la lista.',
  sin_ubicacion: 'No pudimos saber dónde estás. Fijate si tenés la ubicación prendida, o elegí de la lista.',
};

export function ElegirPueblo({
  onElegir,
  detectar,
}: {
  onElegir: (t: Town) => void;
  /** Buscar el pueblo sin que lo pida: es la primera vez que se abre la app. */
  detectar: boolean;
}) {
  const { datos: pueblos, fallo, recargar } = useDatos('pueblos', () => api.listTowns());
  const [buscando, setBuscando] = useState(detectar);
  const [resultado, setResultado] = useState<Busqueda | null>(null);
  const sigue = useRef(true);
  useEffect(() => {
    sigue.current = true;
    return () => {
      sigue.current = false;
    };
  }, []);

  const buscar = useCallback(
    async (towns: Town[]) => {
      setBuscando(true);
      const r = await buscarPueblo(towns, true);
      if (!sigue.current) return;
      if (r.como === 'encontrado') {
        onElegir(r.town);
        return;
      }
      setResultado(r);
      setBuscando(false);
    },
    [onElegir],
  );

  const yaBusco = useRef(!detectar);
  useEffect(() => {
    if (yaBusco.current || !pueblos) return;
    yaBusco.current = true;
    if (pueblos.length > 0) void buscar(pueblos);
    else setBuscando(false);
  }, [pueblos, buscar]);

  if (!pueblos) return fallo ? <Falla recargar={recargar} /> : <Cargando />;

  const bloqueado = resultado?.como === 'sin_permiso' && resultado.bloqueado;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
      <Text accessibilityRole="header" style={s.titulo}>
        ¿En qué pueblo comprás?
      </Text>
      {pueblos.length === 0 ? (
        <Aviso
          titulo="Todavía no hay comercios"
          texto="Cuando los comercios publiquen su tienda, vas a poder elegir tu pueblo acá."
        />
      ) : buscando ? (
        <View style={s.buscando}>
          <ActivityIndicator color={c.texto2} />
          <Text style={s.chico}>Buscando el pueblo donde estás…</Text>
        </View>
      ) : (
        <>
          <Boton
            tono="negro"
            icono={LocateFixed}
            onPress={() => (bloqueado ? void Linking.openSettings() : void buscar(pueblos))}
          >
            {bloqueado ? 'Activar la ubicación en los Ajustes' : 'Usar mi ubicación'}
          </Boton>
          {resultado && resultado.como !== 'encontrado' && (
            <Text style={s.chico}>{NO_SE_PUDO[resultado.como]}</Text>
          )}
        </>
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
  buscando: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  chico: { flexShrink: 1, fontSize: 14, lineHeight: 20, color: c.texto2 },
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
