/*
 * Settings that must not live in git. app.json holds everything else.
 * GOOGLE_MAPS_ANDROID_KEY: the Google Maps key for Android (an EAS
 * environment variable); iPhone uses Apple Maps and needs no key.
 */
module.exports = ({ config }) => {
  const key = process.env.GOOGLE_MAPS_ANDROID_KEY;
  if (!key) return config;
  return {
    ...config,
    android: {
      ...config.android,
      config: { ...(config.android?.config ?? {}), googleMaps: { apiKey: key } },
    },
  };
};
