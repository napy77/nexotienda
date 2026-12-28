import type { CatalogoPort, Portada } from './nexopos/types';

type Fuente = Pick<
  CatalogoPort,
  'listPasillos' | 'listCampaigns' | 'listHighlights' | 'productsByIds' | 'listProducts'
>;

/**
 * Arma la portada. Vive en un solo lugar para que la web y la app muestren lo mismo.
 *
 * Los ids de todas las estanterías van en una sola consulta, y solo se piden esos: la
 * portada no carga el catálogo.
 */
export async function portadaDe(fuente: Fuente, storeId: string): Promise<Portada> {
  const [pasillos, campaigns, highlights] = await Promise.all([
    fuente.listPasillos(storeId),
    fuente.listCampaigns(storeId),
    fuente.listHighlights(storeId),
  ]);
  const ids = [
    ...new Set([
      ...campaigns.flatMap((c) => c.productIds),
      ...highlights.bestSellers,
      ...highlights.mostSearched,
    ]),
  ];
  const [products, fallback] =
    ids.length > 0
      ? [await fuente.productsByIds(storeId, ids), []]
      : // Sin campañas ni estadística, una muestra. Doce, no siete mil.
        [[], (await fuente.listProducts(storeId, { limit: 12 })).items];
  return { pasillos, campaigns, highlights, products, fallback };
}
