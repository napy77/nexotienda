import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { c } from '@/lib/estilo';

export interface Chip {
  key: string;
  label: string;
  activo: boolean;
  onPress: () => void;
}

/** Los mismos que la web: doce a la vista y el resto a pedido. El elegido siempre se ve. */
const A_LA_VISTA = 12;

export function Chips({ items }: { items: Chip[] }) {
  const [todos, setTodos] = useState(false);
  const visibles =
    todos || items.length <= A_LA_VISTA + 2
      ? items
      : items.filter((it, i) => i < A_LA_VISTA || it.activo);
  const faltan = items.length - visibles.length;

  return (
    <View style={s.fila}>
      {visibles.map((it) => (
        <Pressable
          key={it.key}
          accessibilityRole="button"
          accessibilityState={{ selected: it.activo }}
          onPress={it.onPress}
          style={[s.chip, it.activo && s.activo]}
        >
          <Text style={[s.texto, it.activo && { color: c.blanco }]}>{it.label}</Text>
        </Pressable>
      ))}
      {faltan > 0 && (
        <Pressable accessibilityRole="button" onPress={() => setTodos(true)} style={s.mas}>
          <Text style={s.texto}>Ver los {faltan} restantes</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: c.blanco,
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  activo: { backgroundColor: c.negro, borderColor: c.negro },
  texto: { fontSize: 13, fontWeight: '600', color: c.texto2 },
  mas: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: c.tenue,
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
});
