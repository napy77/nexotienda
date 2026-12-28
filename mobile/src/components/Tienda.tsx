import { Image } from 'expo-image';
import {
  BadgeCheck,
  BookOpenCheck,
  LayoutGrid,
  PackageCheck,
  ShoppingCart,
  Tag,
  Truck,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { openLabel, openState } from '@compartido/horario';
import type { Campaign, Pasillo, Store } from '@compartido/nexopos/types';
import { ventajas, type Ventaja } from '@compartido/ventajas';
import { c } from '@/lib/estilo';

/** Con foto y sin foto son dos diseños, no el mismo con un hueco (como en la web). */
export function Encabezado({ store }: { store: Store }) {
  const { text, tone } = openLabel(openState(store));
  const identidad = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 }}>
      {store.logoUrl ? (
        <Image source={store.logoUrl} style={s.logo} contentFit="cover" />
      ) : (
        <View style={[s.logo, s.sinLogo]}>
          <ShoppingCart size={20} color="#047857" />
        </View>
      )}
      <View style={{ flexShrink: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {store.category ? (
            <Text numberOfLines={1} style={s.rubro}>
              {store.category}
            </Text>
          ) : null}
          {store.verified && <BadgeCheck size={14} color={c.azul} />}
        </View>
        <Text numberOfLines={1} style={s.nombre}>
          {store.name}
        </Text>
      </View>
    </View>
  );
  const estado = (
    <View style={s.estado}>
      <View
        style={[
          s.punto,
          { backgroundColor: { ok: c.verde, off: c.tenue, unknown: '#fbbf24' }[tone] },
        ]}
      />
      <Text style={{ fontSize: 12, fontWeight: '500', color: c.texto2 }}>{text}</Text>
    </View>
  );

  if (!store.bannerUrl) {
    return (
      <View style={s.franja}>
        {identidad}
        {estado}
      </View>
    );
  }
  return (
    <View style={s.portada}>
      <Image source={store.bannerUrl} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.2)' }]} />
      <View style={s.placa}>{identidad}</View>
      <View style={{ position: 'absolute', right: 16, bottom: 14 }}>{estado}</View>
    </View>
  );
}

const ASPECTO: Record<Ventaja['key'], { Icono: LucideIcon; fondo: string; color: string }> = {
  reparto: { Icono: Truck, fondo: '#fffbeb', color: '#b45309' },
  retiro: { Icono: PackageCheck, fondo: '#eff6ff', color: '#1d4ed8' },
  libreta: { Icono: BookOpenCheck, fondo: '#ecfdf5', color: '#047857' },
  ofertas: { Icono: Tag, fondo: '#fef2f2', color: '#b91c1c' },
  catalogo: { Icono: LayoutGrid, fondo: '#eef2ff', color: '#4338ca' },
  pagos: { Icono: Wallet, fondo: '#f5f3ff', color: '#6d28d9' },
  verificado: { Icono: BadgeCheck, fondo: '#f0f9ff', color: '#0369a1' },
};

export function Ventajas(props: { store: Store; campaigns: Campaign[]; pasillos: Pasillo[] }) {
  const lista = ventajas(props);
  if (lista.length === 0) return null;
  return (
    <View style={s.ventajas}>
      {lista.map((v, i) => {
        const { Icono, fondo, color } = ASPECTO[v.key];
        return (
          <View key={v.key} style={[s.ventaja, i > 0 && { borderTopWidth: 1, borderTopColor: c.gris2 }]}>
            <View style={[s.icono, { backgroundColor: fondo }]}>
              <Icono size={22} color={color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: c.negro }}>{v.title}</Text>
              <Text style={{ fontSize: 12, lineHeight: 17, color: c.texto2, marginTop: 2 }}>{v.text}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  logo: { width: 40, height: 40, borderRadius: 8 },
  sinLogo: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#ecfdf5' },
  rubro: {
    flexShrink: 1,
    overflow: 'hidden',
    borderRadius: 4,
    backgroundColor: c.gris2,
    color: c.texto2,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  nombre: { fontSize: 17, fontWeight: '800', color: c.negro },
  estado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.borde,
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  punto: { width: 8, height: 8, borderRadius: 4 },
  franja: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: c.blanco,
    borderBottomWidth: 1,
    borderBottomColor: c.borde,
    padding: 16,
  },
  portada: { height: 180, backgroundColor: c.texto, overflow: 'hidden' },
  placa: {
    position: 'absolute',
    top: 16,
    left: 16,
    maxWidth: '88%',
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  ventajas: {
    backgroundColor: c.blanco,
    borderWidth: 1,
    borderColor: c.borde,
    borderRadius: 10,
    paddingHorizontal: 14,
  },
  ventaja: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  icono: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
