// app.json holds the settings. HOPLANE_STORE=1 makes the Google Play build: without driver
// tracking, so it asks for no background location. See docs/PLAY_STORE.md.
module.exports = ({ config }) => {
  if (process.env.HOPLANE_STORE !== "1") return config;
  return {
    ...config,
    android: {
      ...config.android,
      blockedPermissions: [
        "android.permission.ACCESS_BACKGROUND_LOCATION",
        "android.permission.FOREGROUND_SERVICE_LOCATION",
        // Libraries add these two; HopLane uses neither.
        "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
        "android.permission.SYSTEM_ALERT_WINDOW",
      ],
    },
    plugins: config.plugins.map((plugin) =>
      Array.isArray(plugin) && plugin[0] === "expo-location"
        ? ["expo-location", { ...plugin[1], isAndroidBackgroundLocationEnabled: false, isAndroidForegroundServiceEnabled: false }]
        : plugin,
    ),
  };
};
