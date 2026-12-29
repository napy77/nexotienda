# La app

Android y iPhone con Expo 57. Es la misma tienda que la web: las reglas están en
`../compartido/` y qué hay de cada lado, en `../docs/PARIDAD.md`.

```bash
npm install
npm run lint              # tsc
npx expo-doctor           # antes de cambiar dependencias
npm run ios               # compila y abre el simulador
npm run android           # necesita JAVA_HOME (17) y ANDROID_HOME
```

- Lee de `https://api.nexotienda.app`. Para otra API: `EXPO_PUBLIC_API_URL=http://localhost:3101`
  (en Android, además, `adb reverse tcp:3101 tcp:3101`). **No lleva ninguna clave.**
- Para entrar y pagar pasa por la web de la tienda. Para otra: `EXPO_PUBLIC_TIENDA_WEB=http://localhost:3100/s/{slug}`,
  y en la API, `TIENDA_WEB` con lo mismo.
- La sesión va en el llavero del teléfono. `../compartido/servidor/` no se importa nunca desde acá.
- **Avisos**: sin `extra.eas.projectId` en `app.json` la app no los ofrece. Cómo se crean las
  credenciales: `../docs/DEPLOYMENT.md`. Para probar el recorrido sin ellas:
  `EXPO_PUBLIC_AVISO_DE_PRUEBA='ExponentPushToken[prueba]'`, solo en desarrollo.
- `ios/` y `android/` los genera Expo y no se versionan. Lo nativo se cambia en `app.json`. Lo único
  nativo propio es `modules/otra-app`, que abre ClubPay en su app (DEC-024).
- Si CocoaPods falla por codificación: `export LANG=en_US.UTF-8`.
- Las dependencias se agregan con `npx expo install`, que elige la versión que va con Expo.
- El simulador de iPhone no tiene cámara. En Android, la cámara virtual lee un código puesto con
  `adb emu virtualscene-image wall <imagen>`.
- El ícono (`assets/`) es provisorio.
