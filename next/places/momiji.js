// Momiji Pass: a gravel climb through red maples on a cold morning. Layout in momiji-layout.js, everything you see in momiji-look.js.
import { createMomijiLayout } from './momiji-layout.js';

export function createPlace() {
  const layout = createMomijiLayout();
  return { ...layout, id: 'momiji', name: 'Momiji Pass', feel: 'rally', wet: false, daylight: '#dfe2ec', routes: [{ id: 'stage', name: 'Full climb', length: layout.finishS, laps: false }],
    async build({ scene, renderer, say }) { return (await import('./momiji-look.js')).buildMomiji(scene, renderer, layout, say); } };
}
