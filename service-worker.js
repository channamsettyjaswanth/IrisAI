// Service Worker for Iris AI Progressive Web App
// Caches essential assets for offline functionality and handles install prompt

const CACHE_NAME = 'iris-ai-v1';
const PRECACHE_URLS = [
  './index.html',
  './style.css',
  './script.js',
  './manifest.json'
];

let deferredPrompt = null;

// Listen for the beforeinstallprompt event
window.addEventListener('beforeinstallprompt', (e) => {
  // Prevent Chrome from showing the mini-infowindow
  e.preventDefault();
  // Stash the event so it can be triggered later
  deferredPrompt = e;
  // Update UI notify the user they can install the PWA
  console.log('PWA install event triggered');
});

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => response || fetch(event.request))
  );
});

// Handle the install prompt when user clicks "Install"
function installPWA() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const choiceConfirm = window.confirm('The app would like to be installed on your home screen. OK?');
    if (choiceConfirm) {
      deferredPrompt.userChoice.then((choiceResult) => {
        if (choiceResult.outcome === 'accepted') {
          console.log('User accepted the PWA install');
        }
        deferredPrompt = null;
      });
    }
  }
}