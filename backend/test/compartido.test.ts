import { puebloCercano } from '../../compartido/cerca';
import { rubrosDe, rubrosQueHay } from '../../compartido/rubros';
import { tokenDeClubPay } from '../../compartido/identidad';
/** Las reglas que comparten la web y la app. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cambiarCantidad, enElTope, subtotalCents, type CartLine } from '../../compartido/carrito';
import { openState } from '../../compartido/horario';
import type { Availability, Product, Store } from '../../compartido/nexopos/types';

test('el horario es el argentino, corra donde corra', () => {
  const store = {
    isOpenNow: false,
    schedule: [1, 2, 3, 4, 5, 6].flatMap((day) => [
      { day, from: '08:30', to: '13:00' },
      { day, from: '17:00', to: '21:30' },
    ]),
  } as unknown as Store;
  const a = (hora: string) => openState(store, new Date(`${hora}-03:00`));

  // Lunes 28/12/2026.
  assert.deepEqual(a('2026-12-28T07:00:00'), { kind: 'cerrado', abreLabel: 'Abre hoy a las 08:30', abreEn: 'en 2 horas' });
  assert.deepEqual(a('2026-12-28T14:00:00'), { kind: 'cerrado', abreLabel: 'Abre hoy a las 17:00', abreEn: 'en 3 horas' });
  // Las 22 de acá ya son el martes en UTC.
  assert.deepEqual(a('2026-12-28T22:00:00'), { kind: 'cerrado', abreLabel: 'Abre mañana a las 08:30', abreEn: 'en 11 horas' });
  assert.deepEqual(a('2027-01-02T22:00:00'), { kind: 'cerrado', abreLabel: 'Abre el lunes a las 08:30', abreEn: 'en 1 día' });
});

test('del carrito no se puede pedir más de lo que hay', () => {
  const de = (id: string, availability: Availability) => ({ id, priceCents: 1000, availability }) as Product;
  const tres = de('a', { policy: 'stock', onHand: 3 });
  const sinDato = de('b', { policy: 'unknown' });
  let lines: CartLine[] = [];
  for (let i = 0; i < 5; i++) lines = cambiarCantidad(lines, tres, 1);
  assert.equal(lines[0].quantity, 3);
  assert.ok(enElTope(lines, tres));

  // Sin dato no hay tope: uno inventado sería peor que ninguno (P6).
  for (let i = 0; i < 30; i++) lines = cambiarCantidad(lines, sinDato, 1);
  assert.equal(lines[1].quantity, 30);
  assert.equal(subtotalCents(lines), 33_000);

  assert.equal(cambiarCantidad([], de('c', { policy: 'stock', onHand: 0 }), 1).length, 0);
  for (let i = 0; i < 3; i++) lines = cambiarCantidad(lines, tres, -1);
  assert.deepEqual(lines.map((l) => l.product.id), ['b']);
});

test('en la dirección del comercio solo cuenta el token de ClubPay', () => {
  assert.equal(tokenDeClubPay('A'.repeat(43)), 'A'.repeat(43));
  for (const t of [null, '', 'promo', 'A'.repeat(42), 'A'.repeat(44), `${'A'.repeat(42)}/`]) {
    assert.equal(tokenDeClubPay(t), null);
  }
});

test('el pueblo sale de la distancia, y lejos de todos no se adivina', () => {
  const morrison = { slug: 'morrison', lat: -32.593, lon: -62.833 };
  const bellVille = { slug: 'bell-ville', lat: -32.626, lon: -62.689 };
  const sinDato: { slug: string; lat?: number; lon?: number } = { slug: 'sin-dato' };
  const towns = [bellVille, sinDato, morrison];
  assert.equal(puebloCercano(towns, { lat: -32.6, lon: -62.82 })?.slug, 'morrison');
  assert.equal(puebloCercano(towns, { lat: -32.62, lon: -62.7 })?.slug, 'bell-ville');
  assert.equal(puebloCercano(towns, { lat: -34.55, lon: -58.48 }), null);
  assert.equal(puebloCercano([sinDato], { lat: -32.6, lon: -62.82 }), null);
});

test('los rubros de NexoPOS se juntan en pocos grupos, y solo los que hay', () => {
  for (const [texto, ...ids] of [
    // La lista de Nexo B2B.
    ['Almacén / Kiosco', 'almacen'], ['Restaurante / Bar', 'comida'], ['Supermercado / Minimarket', 'super'],
    ['Ferretería', 'ferreteria'], ['Farmacia / Perfumería', 'farmacia'], ['Indumentaria', 'ropa'],
    ['Electrónica', 'tecnologia'], ['Librería / Papelería', 'libreria'], ['Juguetería', 'jugueteria'], ['Otro', 'otros'],
    // Y lo que puede venir igual.
    ['Supermercado & Carnicería', 'super', 'carniceria'], ['Hogar y electrodomésticos', 'hogar'],
    ['Comida para mascotas', 'mascotas'], ['Gomería', 'otros'], [null, 'otros'],
  ]) assert.deepEqual(rubrosDe(texto).map((r) => r.id), ids, String(texto));
  assert.deepEqual(
    rubrosQueHay([{ category: 'Gomería' }, { category: 'Kiosco' }, { category: 'Súper' }]).map((r) => r.id),
    ['super', 'almacen', 'otros'],
  );
});
