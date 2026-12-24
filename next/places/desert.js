// The Desert: golden hour, packed sand, one stretch of tarmac. Layout in desert-layout.js, everything you see in desert-look.js.
import { createDesertLayout } from './desert-layout.js';

export function createPlace() {
  const layout = createDesertLayout();
  return { ...layout, id: 'desert', name: 'Desert', feel: 'rally', wet: false, daylight: '#ffd9b0', routes: [{ id: 'stage', name: 'Full stage', length: layout.finishS, laps: false }],
    async build({ scene, renderer, say }) { return (await import('./desert-look.js')).buildDesert(scene, renderer, layout, say); } };
}
