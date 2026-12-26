// A short, replayable walk through the real Career cards. No changes to the player's save or car.
export function tour(app, show, finish) {
  const end = () => { app.save.set('houstonTour', true); finish(); };
  function page(i) {
    const pad = app.input.device === 'gamepad' || app.S.mobile === 'controller';
    const phone = app.phone && !pad;
    const steps = [
      ['Drive', pad ? 'RT for gas, LT to brake. Steer with the left stick.' : phone ? 'Choose Touch or Tilt under Mobile. Hold the gas pedal to move.' : 'Use W for gas, S to brake and A or D to steer.'],
      ['Events', (pad ? 'D-pad up opens the map. Press X' : phone ? 'Tap Map to plan a route. Tap Join' : 'M opens the map. Press Enter') + ' inside a race marker to enter.'],
      ['Race colors', 'Orange starts a location. Green means cleared. Blue means a new race opened there. Purple marks drifts.'],
      ['Garage', 'G changes your car, D sells cars and P sells parts. Match three setup pieces to change handling.'],
      ['Police', 'Hit a patrol car or exceed 60 mph within 100 m to start a chase. Stay clear for 10 seconds to escape.'],
      ['Traffic', 'Civilian cars appear on solo drives. Hitting one adds no heat. Change traffic density in Settings.'],
    ];
    const [title, note] = steps[i], last = i === steps.length - 1;
    show(title, [
      { label: last ? 'Finish' : 'Next', icon: title, tag: (i + 1) + ' / ' + steps.length, go: last ? end : () => page(i + 1) },
      ...(i ? [{ label: 'Previous', icon: 'Back', go: () => page(i - 1) }] : []),
      { label: 'Skip tutorial', go: end },
    ], { note, start: 0, deck: true, kind: 'tour', onBack: end, car: app.street.started ? app.street.car : 'kaze' });
  }
  page(0);
}
