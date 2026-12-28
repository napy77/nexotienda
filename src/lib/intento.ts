/**
 * La clave de este intento de compra.
 *
 * Alguien aprieta "Hacer el pedido", se corta la señal y no llega la respuesta: no sabe
 * si el pedido entró, y aprieta de nuevo. Con la misma clave, NexoPOS reconoce que es el
 * mismo intento y devuelve el pedido que ya había entrado, en vez de crear otro.
 *
 * Se guarda en el navegador y no solo en memoria porque lo primero que hace cualquiera
 * cuando algo no anda es recargar. **Se tira recién cuando el pedido entró.** Un rechazo
 * no la gasta, así que no hay que cambiarla para corregir algo y volver a mandar.
 */
const VIDA = 60 * 60_000;

const lugar = (slug: string) => `nexotienda:intento:${slug}`;

export function claveDelIntento(slug: string): string {
  try {
    const v = JSON.parse(window.localStorage.getItem(lugar(slug)) ?? 'null');
    if (typeof v?.clave === 'string' && Date.now() - v.t < VIDA) return v.clave;
  } catch {}
  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  const clave = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    window.localStorage.setItem(lugar(slug), JSON.stringify({ clave, t: Date.now() }));
  } catch {}
  return clave;
}

export function cerrarIntento(slug: string): void {
  try {
    window.localStorage.removeItem(lugar(slug));
  } catch {}
}
