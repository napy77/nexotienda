import type { CatalogoPort, TownOffer } from '../../compartido/nexopos/types';

const FRESCAS_MS = 60_000;
const COMERCIOS = 30;
const A_LA_VEZ = 5;
const POR_CAMPANIA = 10;

/**
 * Las campañas vigentes de los comercios de un pueblo, con una muestra de sus productos.
 *
 * Son dos consultas por comercio, así que se guardan un minuto. Un comercio que no contesta queda
 * afuera y los demás se ven igual.
 */
export function ofertasDelPueblo(catalogo: CatalogoPort) {
  const memoria = new Map<string, { hasta: number; ofertas: Promise<TownOffer[]> }>();

  async function juntar(town: string): Promise<TownOffer[]> {
    const stores = (await catalogo.listTownStores(town))
      .filter((s) => s.storefrontPublished)
      .slice(0, COMERCIOS);
    const de: TownOffer[][] = stores.map(() => []);
    let i = 0;
    await Promise.all(
      Array.from({ length: A_LA_VEZ }, async () => {
        while (i < stores.length) {
          const n = i++;
          const { id, slug } = stores[n];
          try {
            const campaigns = (await catalogo.listCampaigns(id)).filter((c) => c.productIds.length);
            const ids = [...new Set(campaigns.flatMap((c) => c.productIds.slice(0, POR_CAMPANIA)))];
            const products = new Map((await catalogo.productsByIds(id, ids)).map((p) => [p.id, p]));
            de[n] = campaigns
              .map((campaign) => ({
                storeSlug: slug,
                campaign,
                products: campaign.productIds
                  .slice(0, POR_CAMPANIA)
                  .flatMap((x) => products.get(x) ?? []),
              }))
              .filter((o) => o.products.length > 0);
          } catch (e) {
            console.warn(`[nexotienda-api] sin las ofertas de ${slug}`, e);
          }
        }
      }),
    );
    return de.flat();
  }

  return (town: string): Promise<TownOffer[]> => {
    const ahora = Date.now();
    for (const [k, v] of memoria) if (v.hasta <= ahora) memoria.delete(k);
    let m = memoria.get(town);
    if (!m) {
      m = { hasta: ahora + FRESCAS_MS, ofertas: juntar(town) };
      m.ofertas.catch(() => memoria.delete(town));
      memoria.set(town, m);
    }
    return m.ofertas;
  };
}
