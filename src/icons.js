const icons = {
  sound: '<path d="M3 9h4l5-5v16l-5-5H3z" fill="currentColor"/><path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>',
  haptic:
    '<rect x="7.5" y="3.5" width="9" height="17" rx="1.5"/><path d="M4.5 7v10M1 9v6M19.5 7v10M23 9v6M11 17.5h2"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4.5 2.6Q12 12.5 12 14m0 3h.01"/>',
  full: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  next: '<path d="m8 4 8 8-8 8" stroke-width="3"/>',
  prev: '<path d="m16 4-8 8 8 8" stroke-width="3"/>',
  fast: '<path d="m5 5 6 7-6 7m8-14 6 7-6 7" stroke-width="3"/>',
  rank: '<path stroke="none" fill="currentColor" d="m12 1 11 8v5L12 6 1 14V9zm0 8 11 8v5l-11-8-11 8v-5z"/>',
  shield:
    '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 1 2 5v6q1 8 10 12 9-4 10-12V5zm0 4v14q6-3 6-9V7z"/>',
  speed:
    '<path d="M3 18a10 10 0 1 1 18 0H3zm9-5 5-6M5 13h1m1-5 1 1m4-4v1m6 7h1"/><circle cx="12" cy="14" r="2" fill="currentColor"/>',
  shell:
    '<path fill="currentColor" stroke="none" d="m5 14 9-9q3-3 9-4-1 6-4 9l-9 9zm-1 1 5 5-2 2-5-5z"/>',
  swords:
    '<path fill="currentColor" stroke="none" d="M2 1l5 2 12 13 2-2 2 2-3 3 3 3-2 2-3-3-3 2-2-2 3-2L3 7zm20 0-5 2-4 5 3 3 5-4zM8 13l-3 3-2-2-2 2 3 3-3 3 2 2 3-3 3 2 2-2-3-2 3-3z"/>',
  users:
    '<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 5 0 0 1 14 0v1zm13-15a3.5 3.5 0 0 1 0 6.8M18 15q4 1 4 5h-3"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  pause: '<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  zoom: '<circle cx="12" cy="12" r="8"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/>',
}
export function paintIcons() {
  for (const el of document.querySelectorAll('[data-icon]')) {
    el.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">' +
      icons[el.dataset.icon] +
      '</svg>'
    if (el.ariaLabel) el.title = el.ariaLabel
  }
}
export const silhouette = (i) => `<svg viewBox="0 0 82 40" fill="currentColor">
  <path d="M5 27h58l-9 9H13zm7 2 4 4h36l4-4z" fill-rule="evenodd"/>
  <path d="${['M4 25v-6l12-2h32l16 5v3zm10-10 3-9h22l8 5 31-2v4l-31 1-3 2z', 'M8 25v-6l15-3h21l16 7v2zm13-11 6-5h12l6 2 28-5v3l-28 5z', 'M2 25v-7l10-2h42l13 6v3zm9-10V6l10-2h21l6 4h32v5H49l-3 2z'][i]}"/>
</svg>`
