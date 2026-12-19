// Keep the live editing preview at /v2/ free of persistent caches.
if ('serviceWorker' in navigator && location.pathname.startsWith('/f1msetup/')) {
  navigator.serviceWorker.register('./service-worker.js', {updateViaCache:'none'})
    .then(registration => {
      const notice = document.getElementById('update-notice')
      const showWaiting = () => {
        if (registration.waiting && navigator.serviceWorker.controller) notice.hidden = false
      }
      showWaiting()
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing
        worker?.addEventListener('statechange', showWaiting)
      })
    })
    .catch(error => console.warn('Offline setup unavailable', error))
}
