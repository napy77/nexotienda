/**
 * «Ir a la tienda» desde ClubPay: `jure.nexotienda.app/abrir?t=…`
 *
 * Es `/entrar` con otro nombre, para que la app se lo pueda llevar. `/entrar` no puede: por ahí
 * vuelve también quien está comprando en el navegador, y su carrito está ahí (DEC-025).
 * Acá llega solo quien no tiene la app.
 */
export { GET } from '../entrar/route';
