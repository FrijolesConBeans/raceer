import { MARK } from './street.js';

// A short, replayable walk through the career. Each page lights up the real cards it talks about.
export function tour(app, show, finish) {
  const end = () => { app.save.set('houstonTour', true); finish(); };
  function page(i) {
    const pad = app.input.device === 'gamepad' || app.S.mobile === 'controller', phone = app.phone && !pad;
    const colors = [['Orange', 'Not won yet', '#ff7a2a'], ['Blue', MARK.next.tag, MARK.next.color], ['Green', 'All won', MARK.done.color], ['Red', MARK.retry.tag, MARK.retry.color], ['Purple', 'Drift trial', MARK.drift.color]];
    const steps = [
      ['Drive', pad ? 'RT for gas, LT to brake. Steer with the left stick.' : phone ? 'Choose Touch or Tilt under Mobile in Settings. Hold the gas pedal to move.' : 'Use W for gas, S to brake and A or D to steer.', [{ label: 'Drive', tag: 'Houston' }]],
      ['Events', (pad ? 'D-pad up opens the map. Press X' : phone ? 'Tap Map to plan a route. Tap Join' : 'M opens the map. Press Enter') + ' inside a race marker to enter.', [{ label: 'Events', tag: 'Every race and job' }]],
      ['Race colors', 'Orange: not won yet. Blue: a new race opened there. Green: all won. Red: try again. Purple: drift.', colors.map(([label, tag, swatch]) => ({ label, tag, swatch }))],
      ['Garage', 'On the map, G changes your car, D sells cars and P sells parts. Match three setup pieces to change handling.', [{ label: 'Garage', tag: 'G' }, { label: 'Dealership', tag: 'D' }, { label: 'Parts shop', tag: 'P' }]],
      ['Police', 'Hit a patrol car or exceed 60 mph within 100 m to start a chase. Stay clear for 10 seconds to escape.', []],
      ['Traffic', 'Other cars are out when you drive alone. Hitting one adds no heat.', [{ label: 'Settings', tag: 'Traffic: off to high' }]],
    ];
    const [title, note, cards] = steps[i], last = i === steps.length - 1, next = last ? end : () => page(i + 1);
    show(title, [
      { label: last ? 'Finish' : 'Next', icon: 'Drive', tag: (i + 1) + ' / ' + steps.length, go: next },
      ...cards.map(c => ({ ...c, lit: true, go: next })),
      ...(i ? [{ label: 'Previous', icon: 'Back', go: () => page(i - 1) }] : []),
      { label: 'Skip tutorial', icon: 'Back', go: end },
    ], { note, start: 0, deck: true, kind: 'tour', onBack: end, car: app.street.started ? app.street.car : 'kaze' });
  }
  page(0);
}
