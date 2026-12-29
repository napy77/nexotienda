/**
 * El rubro de un comercio, para agrupar los de un pueblo.
 *
 * NexoPOS manda el rubro como texto («Almacén / Kiosco»). Acá se junta en unos pocos grupos con
 * nombre corto. Un comercio puede tener más de uno: «Supermercado & Carnicería» está en los dos. El
 * orden es el de la pantalla. Lo que no se reconoce va a «Otros»: la lista la edita Nexo B2B.
 */
const RUBROS = [
  ['super', 'Súper', /super|minimarket|autoservicio|minimercado/],
  ['farmacia', 'Farmacias', /farmac|perfumer/],
  ['carniceria', 'Carnicerías', /carnic|poller|granja|pescader/],
  ['verduleria', 'Verdulerías', /verdul|fruter|dietetica/],
  ['panaderia', 'Panaderías', /panad|confiter|pasteler/],
  ['helados', 'Helados', /helad/],
  ['comida', 'Comidas', /rotiser|pizzer|restau|comida(?! para)|hamburg|empanad|pastas|cafeter/],
  ['bebidas', 'Bebidas', /vinot|bebida|cervecer/],
  ['almacen', 'Almacén y kiosco', /almacen|kiosco|quiosco|despensa|drugstore|polirrubro/],
  ['ferreteria', 'Ferreterías', /ferret|corralon|pinturer|materiales/],
  ['hogar', 'Hogar', /hogar|muebl|electrodom|bazar|colchon/],
  ['ropa', 'Ropa y calzado', /indument|ropa|calzad|zapat|mercer|boutique/],
  ['mascotas', 'Mascotas', /mascota|veterin|forraj/],
  ['libreria', 'Librerías', /librer|papeler/],
  ['jugueteria', 'Jugueterías', /juguet/],
  ['tecnologia', 'Tecnología', /celular|tecnolog|computac|informatic|electron/],
] as const;

export type RubroId = (typeof RUBROS)[number][0] | 'otros';

export interface Rubro {
  id: RubroId;
  nombre: string;
}

const OTROS: Rubro = { id: 'otros', nombre: 'Otros' };

/** Los rubros de un comercio. Siempre hay al menos uno. */
export function rubrosDe(category: string | null | undefined): Rubro[] {
  const t = (category ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const son = RUBROS.filter(([, , patron]) => patron.test(t)).map(([id, nombre]) => ({ id, nombre }));
  return son.length > 0 ? son : [OTROS];
}

/** Los rubros que **hay** en esos comercios. Uno vacío sería una puerta a ningún lado. */
export function rubrosQueHay(stores: readonly { category: string }[]): Rubro[] {
  const hay = new Set(stores.flatMap((s) => rubrosDe(s.category).map((r) => r.id)));
  const lista: Rubro[] = RUBROS.filter(([id]) => hay.has(id)).map(([id, nombre]) => ({ id, nombre }));
  return hay.has('otros') ? [...lista, OTROS] : lista;
}
