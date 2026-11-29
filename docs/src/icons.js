const paths = {
  sail: '<path d="M12.3 2.5 4 15.5h8.3zM15 5l5 10.5h-5z"/><path d="M2 18h20l-3 3H6z"/>',
  wind: '<path d="M3 8h11a2.5 2.5 0 1 0-2.4-3M2 12h17a2.5 2.5 0 1 0-2.4-3M5 16h9a2.5 2.5 0 1 1-2.4 3"/>',
  sliders:
    '<path d="M3 6h8m4 0h6M3 12h2m4 0h12M3 18h12m4 0h2"/><circle cx="13" cy="6" r="2"/><circle cx="7" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  waves: '<path d="M2 7q3-3 6 0t6 0t6 0M2 12q3-3 6 0t6 0t6 0M2 17q3-3 6 0t6 0t6 0"/>',
  flag: '<path d="M5 21V3m0 1c5-3 9 3 15 0v9c-5 3-10-3-15 0"/>',
  library: '<rect x="3" y="5" width="6" height="15" rx="1"/><path d="M12 5v15m3-15 4-1 3 15-4 1z"/>',
  chart: '<path d="M4 3v17h17M7 15l4-6 4 4 6-8"/>',
  save: '<path d="M3 4h14l4 4v12H3z"/><path d="M7 4v5h9V4M7 20v-7h10v7"/>',
  play: '<path d="m8 4 12 8-12 8z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  rewind: '<path d="M5 5v14m13 0L7 12l11-7z"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  box: '<path d="M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.2"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  target: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  timeline:
    '<path d="M3 5h11m-6 7h13M3 19h13"/><circle cx="16" cy="5" r="2"/><circle cx="6" cy="12" r="2"/><circle cx="18" cy="19" r="2"/>',
  crew: '<circle cx="10" cy="7" r="3.3"/><path d="M3 20v-2a7 7 0 0 1 14 0v2M16 4a3 3 0 0 1 0 6m3 3q3 1 3 6"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  disk: '<path d="M3 6h18v12H3zM8 21h8m-4-3v3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9a2.7 2.7 0 1 1 4.1 2.4c-1.2.7-1.6 1.4-1.6 2.5M12 17h.01"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  trash: '<path d="M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-13h-7z"/>',
  hist: '<path d="M3 10a9 9 0 1 1 1 7M2 4v6h6m4-4v6l5 2"/>',
  route:
    '<circle cx="5" cy="18" r="2"/><circle cx="19" cy="5" r="2"/><path d="M7 18h7a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h7"/>',
};
export const icon = (name, size = 18) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
  (paths[name] || '') +
  '</svg>';
