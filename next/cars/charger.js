// Gus's Charger is two models: the regular car, and the one with the supercharger through the hood. Which one, and which dashboard is in it, comes
// from the style: the Houston career says `blower` (the last engine is fitted) and `dash` (the walnut one is bought). Everywhere else it is the blown
// car with the chrome dash. Any other car: nothing to choose.
export function variant(id, style) {
  if (id !== 'charger') return {};
  return { body: style?.blower === false ? 'charger67' : 'charger', dash: style?.dash === 'walnut' ? 'walnut' : 'chrome' };
}
