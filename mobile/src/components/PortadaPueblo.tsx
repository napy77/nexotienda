import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import {
  Beef,
  BookOpen,
  Candy,
  Carrot,
  Croissant,
  Hammer,
  IceCreamCone,
  LayoutGrid,
  PawPrint,
  Pill,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sofa,
  Store as IconoComercio,
  ToyBrick,
  Utensils,
  Wine,
  type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Store, TownAd } from '@compartido/nexopos/types';
import type { Rubro, RubroId } from '@compartido/rubros';
import { c } from '@/lib/estilo';
import { Logo } from './Comercios';

const ALTO = 172;
const AIRE = 12;

/** Fichas anchas que se corren con el dedo, con los puntitos de cuántas hay. */
function Carrusel<T>({
  items,
  clave,
  dibujar,
}: {
  items: T[];
  clave: (x: T) => string;
  dibujar: (x: T, ancho: number) => ReactNode;
}) {
  const ancho = useWindowDimensions().width - 32;
  const [cual, setCual] = useState(0);
  return (
    <View style={{ gap: 10 }}>
      <FlatList
        horizontal
        data={items}
        keyExtractor={clave}
        renderItem={({ item }) => <>{dibujar(item, ancho)}</>}
        showsHorizontalScrollIndicator={false}
        snapToInterval={ancho + AIRE}
        decelerationRate="fast"
        contentContainerStyle={{ gap: AIRE, paddingHorizontal: 16 }}
        onMomentumScrollEnd={(e) => setCual(Math.round(e.nativeEvent.contentOffset.x / (ancho + AIRE)))}
      />
      {items.length > 1 && (
        <View style={s.puntos} accessible={false}>
          {items.map((x, i) => (
            <View key={clave(x)} style={[s.punto, i === cual && s.puntoActual]} />
          ))}
        </View>
      )}
    </View>
  );
}

/**
 * Lo primero que se ve: el pueblo y la foto de portada de sus comercios.
 *
 * La foto del pueblo todavía no la manda nadie; sin ella va su nombre, dibujado.
 */
export function Banner({ pueblo, foto, stores }: { pueblo: string; foto?: string; stores: Store[] }) {
  const router = useRouter();
  const conFoto = stores.filter((x) => x.storefrontPublished && x.bannerUrl);
  return (
    <Carrusel<Store | null>
      items={[null, ...conFoto]}
      clave={(x) => x?.id ?? 'pueblo'}
      dibujar={(x, ancho) =>
        x === null ? (
          <View style={[s.ficha, { width: ancho, backgroundColor: c.negro }]}>
            {foto ? (
              <>
                <Image source={foto} style={StyleSheet.absoluteFill} contentFit="cover" />
                <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
              </>
            ) : (
              <IconoComercio size={190} strokeWidth={1.2} color="#3a3a3a" style={s.adorno} />
            )}
            <View style={s.pueblo}>
              <Text style={s.puebloChico}>Los comercios de</Text>
              <Text numberOfLines={2} adjustsFontSizeToFit style={s.puebloNombre}>
                {pueblo}
              </Text>
            </View>
          </View>
        ) : (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Ir a ${x.name}`}
            onPress={() => router.push({ pathname: '/s/[slug]', params: { slug: x.slug } })}
            style={[s.ficha, { width: ancho }]}
          >
            <Image source={x.bannerUrl} style={StyleSheet.absoluteFill} contentFit="cover" />
            <View style={s.placa}>
              <Logo store={x} lado={40} />
              <Text numberOfLines={1} style={s.placaNombre}>
                {x.name.trim()}
              </Text>
            </View>
          </Pressable>
        )
      }
    />
  );
}

/** Las publicidades. Siempre dicen que lo son. */
export function Publicidades({ ads }: { ads: TownAd[] }) {
  const router = useRouter();
  if (ads.length === 0) return null;
  return (
    <Carrusel
      items={ads}
      clave={(a) => a.id}
      dibujar={(a, ancho) => (
        <Pressable
          accessibilityRole={a.storeSlug ? 'link' : 'image'}
          accessibilityLabel={['Publicidad', a.title].filter(Boolean).join('. ')}
          disabled={!a.storeSlug}
          onPress={() =>
            a.storeSlug && router.push({ pathname: '/s/[slug]', params: { slug: a.storeSlug } })
          }
          style={[s.ficha, { width: ancho }]}
        >
          <Image source={a.imageUrl} style={StyleSheet.absoluteFill} contentFit="cover" />
          <Text style={s.publicidad}>Publicidad</Text>
        </Pressable>
      )}
    />
  );
}

const ASPECTO: Record<RubroId, { Icono: LucideIcon; fondo: string; color: string }> = {
  super: { Icono: ShoppingBasket, fondo: '#dcfce7', color: '#15803d' },
  farmacia: { Icono: Pill, fondo: '#d1fae5', color: '#047857' },
  carniceria: { Icono: Beef, fondo: '#fee2e2', color: '#b91c1c' },
  verduleria: { Icono: Carrot, fondo: '#ffedd5', color: '#c2410c' },
  panaderia: { Icono: Croissant, fondo: '#fef3c7', color: '#b45309' },
  helados: { Icono: IceCreamCone, fondo: '#fce7f3', color: '#be185d' },
  comida: { Icono: Utensils, fondo: '#ffe4e6', color: '#be123c' },
  bebidas: { Icono: Wine, fondo: '#f3e8ff', color: '#7e22ce' },
  almacen: { Icono: Candy, fondo: '#fef9c3', color: '#a16207' },
  ferreteria: { Icono: Hammer, fondo: '#e2e8f0', color: '#334155' },
  hogar: { Icono: Sofa, fondo: '#e0e7ff', color: '#4338ca' },
  ropa: { Icono: Shirt, fondo: '#cffafe', color: '#0e7490' },
  mascotas: { Icono: PawPrint, fondo: '#ecfccb', color: '#4d7c0f' },
  libreria: { Icono: BookOpen, fondo: '#dbeafe', color: '#1d4ed8' },
  jugueteria: { Icono: ToyBrick, fondo: '#fee2e2', color: '#dc2626' },
  tecnologia: { Icono: Smartphone, fondo: '#e0f2fe', color: '#0369a1' },
  otros: { Icono: LayoutGrid, fondo: '#e5e5e5', color: '#404040' },
};

export function Rubros({ rubros, onElegir }: { rubros: Rubro[]; onElegir: (r: Rubro) => void }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}
    >
      {rubros.map((r) => {
        const { Icono, fondo, color } = ASPECTO[r.id];
        return (
          <Pressable
            key={r.id}
            accessibilityRole="button"
            onPress={() => onElegir(r)}
            style={({ pressed }) => [s.rubro, pressed && { opacity: 0.7 }]}
          >
            <View style={[s.rubroIcono, { backgroundColor: fondo }]}>
              <Icono size={38} color={color} strokeWidth={1.8} />
            </View>
            <Text numberOfLines={2} style={s.rubroNombre}>
              {r.nombre}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  ficha: { height: ALTO, borderRadius: 18, overflow: 'hidden', backgroundColor: c.texto },
  adorno: { position: 'absolute', right: -24, bottom: -34 },
  pueblo: { flex: 1, justifyContent: 'center', paddingHorizontal: 22 },
  puebloChico: { fontSize: 15, fontWeight: '600', color: c.blanco },
  puebloNombre: { fontSize: 40, fontWeight: '900', color: c.amarillo },
  placa: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    maxWidth: '88%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.95)',
    padding: 7,
    paddingRight: 14,
  },
  placaNombre: { flexShrink: 1, fontSize: 15, fontWeight: '800', color: c.negro },
  publicidad: {
    position: 'absolute',
    top: 10,
    right: 10,
    overflow: 'hidden',
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.65)',
    color: c.blanco,
    fontSize: 11,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  puntos: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  punto: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#c4c4c4' },
  puntoActual: { width: 20, backgroundColor: c.negro },
  rubro: { width: 96, alignItems: 'center', gap: 7 },
  rubroIcono: { width: 96, height: 84, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  rubroNombre: { fontSize: 13, fontWeight: '700', color: c.negro, textAlign: 'center' },
});
