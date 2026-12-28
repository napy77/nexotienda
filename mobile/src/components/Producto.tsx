import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { Barcode, Check, ChefHat, HelpCircle, Minus, Plus, Sparkles } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { availabilityLabel, isBuyable } from '@compartido/disponibilidad';
import { descuento, money } from '@compartido/format';
import type { Availability, Product, Store } from '@compartido/nexopos/types';
import { useCarrito } from '@/lib/carrito';
import { c } from '@/lib/estilo';
import { Boton } from './ui';

const TONO = {
  ok: { color: c.texto3 },
  warn: { color: c.ambar, fontWeight: '500' },
  off: { color: c.rojoTexto, fontWeight: '500' },
  unknown: { color: c.texto3, fontStyle: 'italic' },
} as const;

export function Disponibilidad({ de }: { de: Availability }) {
  const { text, tone } = availabilityLabel(de);
  const Icono = de.policy === 'declared' ? ChefHat : de.policy === 'unknown' ? HelpCircle : null;
  return (
    <View style={s.disponibilidad}>
      {Icono && <Icono size={12} color={TONO[tone].color} />}
      <Text style={[{ fontSize: 12 }, TONO[tone]]}>{text}</Text>
    </View>
  );
}

export function Precio({ product, grande }: { product: Product; grande?: boolean }) {
  return (
    <View style={{ marginTop: grande ? 12 : 6 }}>
      {descuento(product) !== null && (
        <Text style={[s.precioViejo, grande && { fontSize: 16 }]}>
          {money(product.listPriceCents!)}
        </Text>
      )}
      <Text>
        <Text style={[s.precio, grande && { fontSize: 30, fontWeight: '900' }]}>
          {money(product.priceCents)}
        </Text>
        <Text style={{ fontSize: grande ? 14 : 12, color: c.texto3 }}> / {product.unit}</Text>
      </Text>
    </View>
  );
}

/** De dónde viene el dato del producto: del catálogo o del propio comercio (D1). */
export function Origen({ product, store, largo }: { product: Product; store: Store; largo?: boolean }) {
  const propio = product.origin !== 'canonico';
  const Icono = propio ? Sparkles : Barcode;
  return (
    <View style={[s.origen, propio && s.origenPropio]}>
      <Icono size={largo ? 13 : 10} color={propio ? c.ambar : c.texto3} />
      <Text
        numberOfLines={1}
        style={[s.origenTexto, largo && { fontSize: 12 }, propio && { color: '#92400e', fontWeight: '700' }]}
      >
        {propio
          ? `Hecho en ${store.name}`
          : largo
            ? `Catálogo Nexo B2B${product.ean ? `  ${product.ean}` : ''}`
            : 'Nexo B2B'}
      </Text>
    </View>
  );
}

/** Agregar, o cuántos van. El mismo control en la tarjeta y en la ficha. */
export function Agregar({ product, slug, grande }: { product: Product; slug: string; grande?: boolean }) {
  const carrito = useCarrito(slug);
  const cuantos = carrito.cantidadDe(product.id);

  if (!isBuyable(product.availability)) {
    return (
      <View style={s.noHay}>
        <Text style={{ fontSize: 13, fontWeight: '600', color: c.texto3 }}>
          {grande ? 'No disponible por ahora' : 'No disponible'}
        </Text>
      </View>
    );
  }
  if (cuantos === 0) {
    return (
      <Boton icono={Plus} onPress={() => void carrito.sumar(product, 1)}>
        {grande ? 'Agregar al carrito' : 'Agregar'}
      </Boton>
    );
  }
  const tope = carrito.enElTope(product);
  return (
    <View>
      <View style={s.cantidad}>
        <Paso signo="menos" onPress={() => void carrito.sumar(product, -1)} />
        <View style={{ flexShrink: 1, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            {!grande && <Check size={12} color="#1e3a8a" />}
            <Text style={s.cantidadTexto}>{grande ? `${cuantos} en el carrito` : cuantos}</Text>
          </View>
          {/* Adentro del control: abajo agrandaba la tarjeta y corría la de al lado. */}
          {tope && !grande && <Text style={{ fontSize: 10, color: '#1e3a8a' }}>No hay más</Text>}
        </View>
        <Paso signo="mas" disabled={tope} onPress={() => void carrito.sumar(product, 1)} />
      </View>
      {tope && grande && <Text style={s.tope}>Es todo lo que hay</Text>}
    </View>
  );
}

export function Paso({
  signo,
  onPress,
  disabled,
}: {
  signo: 'mas' | 'menos';
  onPress: () => void;
  disabled?: boolean;
}) {
  const mas = signo === 'mas';
  const Icono = mas ? Plus : Minus;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={mas ? 'Sumar uno' : 'Sacar uno'}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={[s.paso, mas && { backgroundColor: c.azul }, disabled && { opacity: 0.4 }]}
    >
      <Icono size={16} color={mas ? c.blanco : c.azulFuerte} />
    </Pressable>
  );
}

export const Tarjeta = memo(function Tarjeta({
  product,
  store,
  enOferta,
}: {
  product: Product;
  store: Store;
  /** En una fila de campaña el descuento va en una cinta y no en la esquina. */
  enOferta?: boolean;
}) {
  const baja = descuento(product);
  return (
    <View style={s.tarjeta}>
      <Link href={{ pathname: '/s/[slug]/producto/[id]', params: { slug: store.slug, id: product.id } }} asChild>
        <Pressable accessibilityRole="link" accessibilityLabel={product.name}>
          <View style={s.foto}>
            {product.imageUrl ? (
              <Image
                source={product.imageUrl}
                contentFit="contain"
                recyclingKey={product.id}
                style={{ width: '100%', height: '100%' }}
              />
            ) : (
              <Text style={{ fontSize: 12, color: c.texto3 }}>Sin foto</Text>
            )}
            {product.packTag ? <Text style={s.pack}>{product.packTag}</Text> : null}
            {baja && !enOferta ? <Text style={s.baja}>-{baja}%</Text> : null}
            <View style={[s.origenEn, baja && enOferta ? { bottom: 28 } : null]}>
              <Origen product={product} store={store} />
            </View>
            {baja && enOferta ? <Text style={s.cinta}>{baja}% DE DESCUENTO</Text> : null}
          </View>
          {product.brand ? (
            <Text numberOfLines={1} style={s.marca}>
              {product.brand}
            </Text>
          ) : null}
          <Text numberOfLines={2} style={s.nombre}>
            {product.name}
          </Text>
          <Precio product={product} />
          <Disponibilidad de={product.availability} />
        </Pressable>
      </Link>
      <View style={s.pie}>
        <Agregar product={product} slug={store.slug} />
      </View>
    </View>
  );
});

const s = StyleSheet.create({
  disponibilidad: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  precio: { fontSize: 19, fontWeight: '700', color: c.negro },
  precioViejo: { fontSize: 12, color: c.texto3, textDecorationLine: 'line-through' },
  origen: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderWidth: 1,
    borderColor: c.borde,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  origenPropio: { backgroundColor: c.ambarClaro, borderColor: '#fde68a' },
  origenTexto: { flexShrink: 1, fontSize: 10, fontWeight: '600', color: c.texto2 },
  origenEn: { position: 'absolute', left: 6, right: 6, bottom: 6 },
  noHay: { minHeight: 44, borderRadius: 8, backgroundColor: c.gris2, alignItems: 'center', justifyContent: 'center' },
  cantidad: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: c.azulBorde,
    backgroundColor: c.azulClaro,
    borderRadius: 8,
    paddingHorizontal: 5,
  },
  cantidadTexto: { fontSize: 14, fontWeight: '700', color: '#1e3a8a' },
  tope: { fontSize: 11, color: c.texto3, textAlign: 'center', marginTop: 4 },
  paso: {
    width: 34,
    height: 34,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.blanco,
  },
  tarjeta: {
    flex: 1,
    justifyContent: 'space-between',
    backgroundColor: c.blanco,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.borde,
    padding: 10,
  },
  foto: {
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: 8,
    backgroundColor: c.gris,
    marginBottom: 8,
  },
  pack: {
    position: 'absolute',
    top: 4,
    left: 4,
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: 'rgba(23,23,23,0.85)',
    color: c.blanco,
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  baja: {
    position: 'absolute',
    top: 4,
    right: 4,
    overflow: 'hidden',
    borderRadius: 4,
    backgroundColor: c.rojo,
    color: c.blanco,
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  cinta: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: c.rojo,
    color: c.blanco,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
    paddingVertical: 4,
  },
  marca: { fontSize: 11, fontWeight: '500', letterSpacing: 0.5, color: c.texto3, textTransform: 'uppercase' },
  nombre: { minHeight: 36, fontSize: 13, lineHeight: 18, fontWeight: '600', color: c.texto },
  pie: { marginTop: 10, borderTopWidth: 1, borderTopColor: c.gris2, paddingTop: 8 },
});
