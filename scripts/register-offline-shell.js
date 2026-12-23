// Only the exported production shell registers this worker. Native and Expo
// development builds are unaffected. Registration never requests location/data.
if (window.isSecureContext && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/hoplane-sw.js', { scope: '/', updateViaCache: 'none' })
      .catch(error => console.warn('Offline app shell unavailable:', error.message));
  }, { once: true });
}
