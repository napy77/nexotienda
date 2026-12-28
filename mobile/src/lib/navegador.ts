import * as WebBrowser from 'expo-web-browser';

/**
 * Abre una página en el navegador del sistema, encima de la app.
 *
 * En Android va en una ventana aparte, que sigue ahí si la persona sale a buscar un código a
 * WhatsApp y vuelve. Y sin el intermediario de Expo: si Android había cerrado la app, el
 * intermediario muestra la página anterior en vez de esta.
 */
export const abrirEnNavegador = (url: string) =>
  WebBrowser.openBrowserAsync(url, {
    showTitle: true,
    dismissButtonStyle: 'close',
    useProxyActivity: false,
    showInRecents: true,
  });
