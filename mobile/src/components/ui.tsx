import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { MessageCircle, Phone, RotateCcw, Search, X } from 'lucide-react-native';
import { TextInput } from 'react-native';
import { contactoDe } from '@compartido/contacto';
import type { Store } from '@compartido/nexopos/types';
import { c } from '@/lib/estilo';

export function Boton({
  children,
  onPress,
  icono: Icono,
  tono = 'azul',
  disabled,
}: {
  children: ReactNode;
  onPress: () => void;
  icono?: LucideIcon;
  tono?: 'azul' | 'negro' | 'blanco' | 'ambar';
  disabled?: boolean;
}) {
  const claro = tono === 'blanco';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.boton,
        {
          backgroundColor: { azul: c.azul, negro: c.negro, blanco: c.blanco, ambar: c.ambarFuerte }[tono],
          borderColor: claro ? '#d4d4d4' : 'transparent',
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        },
      ]}
    >
      {Icono && <Icono size={16} color={claro ? c.texto : c.blanco} />}
      <Text style={[s.botonTexto, claro && { color: c.texto }]}>{children}</Text>
    </Pressable>
  );
}

/** Una tarjeta blanca con algo para decir: vacío, terminado, no encontrado. */
export function Aviso({
  titulo,
  texto,
  children,
}: {
  titulo: string;
  texto?: string;
  children?: ReactNode;
}) {
  return (
    <View style={s.aviso}>
      <Text style={s.avisoTitulo}>{titulo}</Text>
      {texto && <Text style={s.avisoTexto}>{texto}</Text>}
      {children && <View style={{ marginTop: 16, alignItems: 'center' }}>{children}</View>}
    </View>
  );
}

export function Cargando() {
  return (
    <View style={s.centro} accessibilityLabel="Cargando">
      <ActivityIndicator color={c.texto2} />
    </View>
  );
}

/** Cuando no se pudo traer nada. Puede ser la señal del teléfono: no se afirma de quién es. */
export function Falla({ recargar }: { recargar: () => void }) {
  return (
    <View style={[s.centro, { paddingHorizontal: 32 }]}>
      <Text style={s.avisoTitulo}>No pudimos cargar esto</Text>
      <Text style={[s.avisoTexto, { marginBottom: 16 }]}>
        Fijate si tenés señal y probá de nuevo.
      </Text>
      <Boton tono="negro" icono={RotateCcw} onPress={recargar}>
        Probar de nuevo
      </Boton>
    </View>
  );
}

/** Se ve lo último que se trajo, pero pudo cambiar: se dice. */
export function SinActualizar({ recargar }: { recargar: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={recargar} style={s.franja}>
      <Text style={s.franjaTexto}>
        No pudimos actualizar. Los precios y el stock pueden haber cambiado. Tocá para probar de
        nuevo.
      </Text>
    </Pressable>
  );
}

export function Buscador({
  valor,
  onCambio,
  onBuscar,
  onBorrar,
  placeholder,
  oscuro,
  buscando,
}: {
  valor: string;
  onCambio: (v: string) => void;
  onBuscar: () => void;
  onBorrar?: () => void;
  placeholder: string;
  oscuro?: boolean;
  buscando?: boolean;
}) {
  return (
    <View style={[s.buscador, oscuro && s.buscadorOscuro]}>
      <Search size={18} color={c.tenue} />
      <TextInput
        value={valor}
        onChangeText={onCambio}
        onSubmitEditing={onBuscar}
        returnKeyType="search"
        autoCorrect={false}
        placeholder={placeholder}
        placeholderTextColor={oscuro ? c.tenue : c.texto3}
        style={[s.buscadorTexto, oscuro && { color: c.blanco }]}
      />
      {valor !== '' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Borrar la búsqueda"
          hitSlop={12}
          onPress={() => {
            onCambio('');
            onBorrar?.();
          }}
        >
          <X size={18} color={c.tenue} />
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={onBuscar}
        disabled={buscando}
        style={[s.buscadorBoton, oscuro && { backgroundColor: c.blanco }]}
      >
        <Text style={[s.buscadorBotonTexto, oscuro && { color: c.negro }]}>
          {buscando ? 'Buscando…' : 'Buscar'}
        </Text>
      </Pressable>
    </View>
  );
}

/** La salida cuando algo no cierra: que las dos personas hablen. */
export function Contacto({ store }: { store: Pick<Store, 'name' | 'phone' | 'whatsapp'> }) {
  const contacto = contactoDe(store);
  if (!contacto) return null;
  return (
    <Boton
      tono="blanco"
      icono={contacto.esWhatsapp ? MessageCircle : Phone}
      onPress={() => void Linking.openURL(contacto.href).catch(() => {})}
    >
      Hablar con {store.name}
    </Boton>
  );
}

const s = StyleSheet.create({
  boton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  botonTexto: { color: c.blanco, fontSize: 14, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  aviso: {
    backgroundColor: c.blanco,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.borde,
    padding: 28,
  },
  avisoTitulo: { fontSize: 15, fontWeight: '600', color: c.texto, textAlign: 'center' },
  avisoTexto: { fontSize: 14, lineHeight: 20, color: c.texto3, textAlign: 'center', marginTop: 4 },
  centro: { flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center' },
  franja: { backgroundColor: c.ambarClaro, padding: 12, borderBottomWidth: 1, borderColor: c.ambarBorde },
  franjaTexto: { color: c.ambarFuerte, fontSize: 13, textAlign: 'center' },
  buscador: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.blanco,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 10,
    paddingLeft: 12,
    paddingRight: 5,
  },
  buscadorOscuro: { backgroundColor: c.texto, borderColor: '#404040' },
  buscadorTexto: { flex: 1, minHeight: 46, fontSize: 16, color: c.negro },
  buscadorBoton: { backgroundColor: c.negro, borderRadius: 7, paddingHorizontal: 12, paddingVertical: 9 },
  buscadorBotonTexto: { color: c.blanco, fontSize: 13, fontWeight: '700' },
});
