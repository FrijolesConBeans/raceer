// Akagi: a club circuit just after a storm. Layout here, everything you see in akagi-look.js.
import { createAkagiLayout } from './akagi-layout.js';

export function createPlace() {
  const layout = createAkagiLayout();
  return { ...layout, id: 'akagi', name: 'Akagi', feel: 'rally', wet: true, routes: [{ id: 'lap', name: 'Full lap', length: layout.finishS, laps: true }],
    async build({ scene, renderer, say }) { return (await import('./akagi-look.js')).buildAkagi(scene, renderer, layout, say); } };
}
