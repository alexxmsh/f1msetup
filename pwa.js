// Keep the live editing preview at /v2/ free of persistent caches.
if ('serviceWorker' in navigator && location.pathname.startsWith('/f1msetup/')) {
  navigator.serviceWorker.register('./service-worker.js', {updateViaCache:'none'})
    .catch(error => console.warn('Offline setup unavailable', error))
}
