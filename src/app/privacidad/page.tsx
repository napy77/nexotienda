import type { Metadata } from 'next';
import { ELIMINAR_CUENTA } from '@compartido/legales';

export const metadata: Metadata = {
  title: 'Privacidad · NexoTienda',
  description: 'Qué datos usa NexoTienda, para qué y cómo pedir que se borren.',
};

const CORREO = 'privacidad@clubpay.com.ar';

/** Vale para la web y para la app. Si cambia lo que se guarda, cambia acá y en las fichas
 *  de las tiendas de aplicaciones (`docs/PUBLICACION.md`). */
export default function Privacidad() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12 text-[15px] leading-relaxed text-neutral-700">
      <h1 className="text-3xl font-black tracking-tight text-neutral-900">Política de privacidad</h1>
      <p className="mt-2 text-sm text-neutral-500">
        De la web y la app de NexoTienda. Última actualización: 29 de diciembre de 2026.
      </p>

      <Parte titulo="Quién es responsable">
        <p>
          NexoTienda es de Linware, con domicilio en Morrison, Provincia de Córdoba, República
          Argentina. Por cualquier duda sobre tus datos, escribinos a <Correo />.
        </p>
        <p>
          Cada tienda es de un comercio. El comercio es responsable de los datos que recibe con tus
          pedidos y de lo que anota en tu libreta. Nosotros le damos la plataforma.
        </p>
      </Parte>

      <Parte titulo="Qué datos usamos y para qué">
        <Lista
          items={[
            [
              'Mirar las tiendas',
              'No hace falta una cuenta ni darnos ningún dato. Lo que buscás se usa para mostrarte los resultados.',
            ],
            [
              'Hacer un pedido',
              'Tu nombre, tu teléfono, tu correo si lo dejás, la dirección si pedís envío, y lo que compraste. Los recibe el comercio para prepararlo, entregarlo y avisarte cómo va.',
            ],
            [
              'Entrar con ClubPay',
              'ClubPay nos dice quién sos: tu nombre, tu teléfono, tu correo y si los validaste. No vemos tu contraseña. Con eso te mostramos tus pedidos y, si el comercio te lleva una, tu libreta.',
            ],
            [
              'Pagar con Mercado Pago',
              'Pagás en la página de Mercado Pago. No vemos ni guardamos los datos de tu tarjeta.',
            ],
            [
              'Avisos en el teléfono',
              'Solo si los aceptás. Guardamos un código que identifica al teléfono y qué pedidos sigue, sin tu nombre.',
            ],
            [
              'Cámara',
              'Solo para leer códigos de barras. La imagen se procesa en tu teléfono: no se guarda ni se manda.',
            ],
            [
              'Funcionamiento del servicio',
              'Como cualquier página, nuestros servidores registran la dirección de internet desde la que te conectás. Lo usamos para cuidar el servicio y encontrar fallas.',
            ],
          ]}
        />
      </Parte>

      <Parte titulo="Qué queda en tu teléfono o en tu navegador">
        <p>
          El carrito, lo que solés llevar, los datos que escribiste para no pedírtelos otra vez y la
          sesión abierta en cada comercio. Se borran al desinstalar la app o al limpiar los datos del
          navegador. La sesión, también al tocar «Salir».
        </p>
      </Parte>

      <Parte titulo="Qué no hacemos">
        <ul className="list-disc space-y-1 pl-5">
          <li>No vendemos tus datos.</li>
          <li>No mostramos publicidad de terceros ni usamos herramientas de seguimiento.</li>
          <li>No accedemos a tus contactos ni a tus fotos.</li>
          <li>
            No guardamos ni recibimos tu ubicación. Si le das permiso, la app la usa en tu teléfono para
            saber en qué pueblo estás, y de ahí no sale.
          </li>
          <li>Ningún comercio ve lo que comprás o debés en otro.</li>
        </ul>
      </Parte>

      <Parte titulo="Con quién se comparten">
        <Lista
          items={[
            ['El comercio', 'Los datos de tu pedido y, si tenés, los de tu libreta con ese comercio.'],
            [
              'NexoPOS y ClubPay',
              'También son de Linware. NexoPOS es el sistema donde el comercio recibe los pedidos. ClubPay es la cuenta con la que entrás.',
            ],
            ['Mercado Pago', 'Lo necesario para cobrar tu compra, si pagás por ahí.'],
            [
              'Expo, Google y Apple',
              'El código de tu teléfono, el nombre del comercio, el código del pedido y el texto del aviso, para entregártelo. No van importes ni productos.',
            ],
            [
              'Sitios de fotos de productos',
              'Algunas fotos se cargan desde otros sitios, que ven tu dirección de internet como cualquier página que visitás.',
            ],
            ['Autoridades', 'Lo que exija un requerimiento legal válido.'],
          ]}
        />
        <p>Algunos de estos servicios procesan la información fuera de la Argentina.</p>
      </Parte>

      <Parte titulo="Cuánto tiempo se guardan">
        <p>
          Qué teléfono sigue un pedido se borra 30 días después de que el pedido termina, y como mucho
          a los 90 días. El código de un teléfono que dejó de usar la app se borra al año. Tus pedidos
          y tu libreta quedan en los registros del comercio, por el tiempo que necesite o que le exija
          la ley.
        </p>
      </Parte>

      <Parte titulo="Cómo borrar tus datos o tu cuenta">
        <p>
          NexoTienda no tiene cuentas propias: la tuya es la de ClubPay. Podés{' '}
          <a className="font-medium text-blue-700 underline" href={ELIMINAR_CUENTA}>
            eliminarla acá
          </a>
          . Lo que un comercio ya recibió con tus pedidos hay que pedírselo a él; si no te responde,
          escribinos y te ayudamos.
        </p>
        <p>
          Podés pedir ver, corregir o borrar tus datos, según la Ley 25.326, escribiendo a <Correo />.
          Respondemos los pedidos de acceso dentro de los 10 días corridos y los de corrección o
          borrado dentro de los 5 días hábiles. La Agencia de Acceso a la Información Pública, que
          controla esa ley, atiende los reclamos de quien crea que no se cumplió.
        </p>
      </Parte>

      <Parte titulo="Menores">
        <p>NexoTienda está dirigida a mayores de 18 años.</p>
      </Parte>

      <Parte titulo="Cambios">
        <p>Si esta política cambia, publicamos la nueva acá, con su fecha.</p>
      </Parte>
    </main>
  );
}

function Parte({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-9 space-y-3">
      <h2 className="text-lg font-bold text-neutral-900">{titulo}</h2>
      {children}
    </section>
  );
}

function Lista({ items }: { items: [string, string][] }) {
  return (
    <dl className="space-y-3">
      {items.map(([que, detalle]) => (
        <div key={que}>
          <dt className="font-semibold text-neutral-900">{que}</dt>
          <dd>{detalle}</dd>
        </div>
      ))}
    </dl>
  );
}

function Correo() {
  return (
    <a className="font-medium text-blue-700 underline" href={`mailto:${CORREO}`}>
      {CORREO}
    </a>
  );
}
