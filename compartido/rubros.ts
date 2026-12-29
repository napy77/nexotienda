/**
 * El rubro de un comercio, para agrupar los de un pueblo.
 *
 * NexoPOS manda el rubro como texto («Almacén / Kiosco»). Acá se junta en unos pocos grupos con
 * nombre corto. El orden importa: gana el primero, así «Supermercado & Carnicería» es un súper.
 */
const RUBROS = [
  ['super', 'Súper', /super|minimarket|autoservicio|minimercado/],
  ['farmacia', 'Farmacias', /farmac|perfumer/],
  ['carniceria', 'Carnicerías', /carnic|poller|granja|pescader/],
  ['verduleria', 'Verdulerías', /verdul|fruter|dietetica/],
  ['panaderia', 'Panaderías', /panad|confiter|pasteler/],
  ['helados', 'Helados', /helad/],
  ['comida', 'Comidas', /rotiser|pizzer|restau|comida|hamburg|empanad|pastas|cafeter/],
  ['bebidas', 'Bebidas', /vinot|bebida|cervecer/],
  ['almacen', 'Almacén y kiosco', /almacen|kiosco|quiosco|despensa|drugstore|polirrubro/],
  ['ferreteria', 'Ferreterías', /ferret|corralon|pinturer|materiales/],
  ['hogar', 'Hogar', /hogar|muebl|electrodom|bazar|colchon/],
  ['ropa', 'Ropa y calzado', /indument|ropa|calzad|zapat|mercer|boutique/],
  ['mascotas', 'Mascotas', /mascota|veterin|forraj/],
  ['libreria', 'Librerías', /librer|jugueter|papeler/],
  ['tecnologia', 'Tecnología', /celular|tecnolog|computac|informatic|electron/],
] as const;

export type RubroId = (typeof RUBROS)[number][0] | 'otros';

export interface Rubro {
  id: RubroId;
  nombre: string;
}

const OTROS: Rubro = { id: 'otros', nombre: 'Otros' };

export function rubroDe(category: string | null | undefined): Rubro {
  const t = (category ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const r = RUBROS.find(([, , patron]) => patron.test(t));
  return r ? { id: r[0], nombre: r[1] } : OTROS;
}

/** Los rubros que **hay** en esos comercios. Uno vacío sería una puerta a ningún lado. */
export function rubrosDe(stores: readonly { category: string }[]): Rubro[] {
  const hay = new Set(stores.map((s) => rubroDe(s.category).id));
  const lista: Rubro[] = RUBROS.filter(([id]) => hay.has(id)).map(([id, nombre]) => ({ id, nombre }));
  return hay.has('otros') ? [...lista, OTROS] : lista;
}
