import { controls } from './scenarios.js';

// Positive and negative directions follow the corresponding slider.
export const trimKeys = [
  ['M', 'main', 'Cazar', 'Largar'],
  ['F', 'jib', 'Cazar', 'Largar'],
  ['S', 'spi', 'Cazar', 'Largar'],
  ['T', 'traveler', 'A estribor', 'A babor'],
  ['V', 'vang', 'Tensar', 'Soltar'],
  ['P', 'outhaul', 'Tensar', 'Soltar'],
  ['C', 'cunningham', 'Tensar', 'Soltar'],
  ['D', 'mainHalyard', 'Tensar', 'Soltar'],
  ['B', 'backstay', 'Tensar', 'Soltar'],
  ['J', 'jibCar', 'A proa', 'A popa'],
  ['H', 'jibHalyard', 'Tensar', 'Soltar'],
  ['E', 'jibHoist', 'Desplegar', 'Enrollar'],
  ['A', 'tack', 'Cazar', 'Largar'],
  ['I', 'hoist', 'Izar', 'Arriar'],
  ['O', 'sprit', 'Sacar', 'Recoger'],
];

export function trimShortcut(event) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
  const entry = trimKeys.find(([letter]) => letter === event.key.toUpperCase());
  if (entry) return { key: entry[1], delta: event.shiftKey ? -5 : 5 };
}

export function shortcutTable() {
  return (
    '<div class="dialog-body"><p>Cada pulsación mueve el control cinco puntos. En regata, los ajustes se ejecutan mientras navegas. Las flechas izquierda y derecha cambian el rumbo objetivo 5°.</p><table class="data-table"><thead><tr><th>Control</th><th>Tecla</th><th>Con Mayús</th></tr></thead><tbody>' +
    trimKeys
      .map(
        ([letter, key, up, down]) =>
          '<tr><th scope="row">' +
          controls[key][0] +
          '</th><td><kbd>' +
          letter +
          '</kbd> ' +
          up +
          '</td><td><kbd>⇧ ' +
          letter +
          '</kbd> ' +
          down +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table></div>'
  );
}
