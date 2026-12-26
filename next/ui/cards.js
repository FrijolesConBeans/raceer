// Side profiles rendered from the showroom models, stacked in fleet.webp.
const fleet = ['kaze', 'suzume', 'tsubame', 'gt', 'c5', 'a80', 'm4', 'svj', 'charger', 'mustang', 'jeep'];
const symbols = {
  cup: 'M14 5H34V10Q34 26 24 26T14 10ZM14 8H6Q6 19 17 19M34 8H42Q42 19 31 19M24 26V33M16 34H32',
  road: 'M17 4L4 34M31 4L44 34M24 5V10M24 15V21M24 27V34',
  flag: 'M9 35V6L38 6V24H9M19 6V24M29 6V24M9 15H38M10 7L18 14M20 16L28 23M30 7L37 14',
  garage: 'M4 34V13L24 4L44 13V34H37V16H11V34ZM12 22H36M12 28H36',
  car: 'M4 28V20L9 17L15 8H33L39 17L44 20V28ZM9 17H39M9 22H15M33 22H39M8 28V32H14V28M34 28V32H40V28',
  motor: 'M9 14H15L18 10H30L34 14H37V20L43 16V30L37 27V32H20L15 27H9ZM19 5H29M24 5V10M4 17V26M4 22H9',
  turbo: 'M39 19A15 15 0 1 0 24 34H44V24H34M31 19A7 7 0 1 1 17 19A7 7 0 1 1 31 19M24 12L27 19L20 24',
  wheel: 'M40 19A16 16 0 1 0 8 19A16 16 0 1 0 40 19M35 19A11 11 0 1 0 13 19A11 11 0 1 0 35 19M24 8V19L15 26M24 19L33 26M13 16L24 19L35 16',
  shock: 'M24 2V8M17 8H31L16 13L32 18L16 23L31 28H17M24 28V36',
  gear: 'M11 7V31M24 7V31M37 7V19H11M8 6H14M21 6H27M34 6H40M8 32H14M21 32H27',
  bolt: 'M27 2L10 23H22L19 36L38 14H25Z',
  sliders: 'M5 10H14M21 10H43M5 28H27M34 28H43M14 6H21V14H14ZM27 24H34V32H27Z',
  back: 'M21 6L7 19L21 32M8 19H42',
  ticks: 'M7 7L19 19L7 31M21 7L33 19L21 31',
  drift: 'M4 33Q40 26 15 19T28 4M21 34Q52 26 31 18T43 4',
  disk: 'M8 4H34L40 10V34H8ZM16 4V15H31V4M16 34V23H32V34',
  gauge: 'M6 31A19 19 0 1 1 42 31M24 26L34 13M10 27H14M34 27H38M24 9V13',
  lamp: 'M20 5A14 14 0 0 0 20 33ZM20 5Q8 8 8 19T20 33M27 9L42 6M27 19H43M27 29L42 32',
  pipe: 'M4 22H26L31 15H40M4 30H28L33 23H40M40 12V26M44 12V26',
  cloud: 'M8 31Q2 24 9 19Q9 9 20 11Q28 3 35 12Q46 14 42 24Q41 31 33 31ZM14 35H30',
  paint: 'M10 26L29 7L38 16L19 35H10ZM24 12L33 21M34 4L41 11M5 8H13M9 4V12',
};
const types = [
  [/headlight|taillight|^lights/i,'lamp'], [/exhaust/i,'pipe'], [/tire smoke/i,'cloud'], [/ride height|stance/i,'shock'], [/panels|caliper|wheel color|lettering|smoke/i,'paint'], [/scoop|flare|canard|body kit/i,'car'],
  [/dash/i,'gauge'], [/back up|save code/i,'disk'], [/^back|cancel|look again|keep it/i,'back'], [/career/i,'cup'], [/drive|go$|time/i,'road'],
  [/drift/i,'drift'], [/race|event|sprint|circuit|laps/i,'flag'], [/garage/i,'garage'], [/engine|parts|cam/i,'motor'],
  [/turbo/i,'turbo'], [/gearbox/i,'gear'], [/tire|rim|wheel|brake/i,'wheel'], [/suspension/i,'shock'], [/nitrous|weight/i,'bolt'],
  [/paint|color|finish|tint|glow/i,'paint'], [/dealer|car|body|spoiler|skirt|splitter|diffuser/i,'car'], [/setting|feel|mobile/i,'sliders'],
];
export function artwork(row) {
  const art = document.createElement('i');
  art.className = 'art';
  art.setAttribute('aria-hidden', 'true');
  const index = fleet.indexOf(row.vehicle);
  if (index >= 0) {
    art.classList.add('profile');
    art.style.backgroundPositionY = index * 100 / (fleet.length - 1) + '%';
  } else if (row.swatch) {
    art.classList.add('sample');
    art.style.backgroundColor = row.swatch;
  } else {
    const key = types.find(([re]) => re.test(row.icon || row.label + ' ' + (row.tag || '')))?.[1] || 'ticks';
    art.innerHTML = '<svg viewBox="0 0 48 38" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="' + symbols[key] + '"/></svg>';
  }
  return art;
}
