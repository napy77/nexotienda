import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Apaga `/_next/image`, que pasa a contestar 404. No usamos `next/image`, y ese servicio
  // abre imágenes que elige cualquiera: tuvo fallas de ejecución remota (GHSA-2464-fhr4-w9xw).
  // Si algún día hace falta, que acepte solo nuestros sitios de fotos, nunca `**`.
  images: { unoptimized: true },
};

export default nextConfig;
