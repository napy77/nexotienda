const fs = require('node:fs');

/**
 * Lo de siempre está en app.json. Acá va solo el archivo de Firebase, que en Android hace
 * falta para los avisos y no se versiona. En EAS llega por variable; en una máquina, se deja
 * al lado de este archivo. Sin él la app compila igual, sin avisos en Android.
 */
module.exports = ({ config }) => {
  const google =
    process.env.GOOGLE_SERVICES_JSON ??
    (fs.existsSync(`${__dirname}/google-services.json`) ? './google-services.json' : undefined);
  return google ? { ...config, android: { ...config.android, googleServicesFile: google } } : config;
};
