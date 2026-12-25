// The 5 races Gus drew on the map. Each corner is [street, street, [x, z] hint for which crossing].
export const RACES = {
  sprint: { name: 'Houston Sprint', laps: 1, open: true,
    via: [['Milam Street', 'Prairie Street', [-595, -421]], ['Prairie Street', 'Main Street', [-422, -302]], ['Main Street', 'Rusk Street', [-598, -47]], ['Rusk Street', 'San Jacinto Street', [-435, 66]], ['San Jacinto Street', 'McKinney Street', [-550, 232]], ['McKinney Street', 'Avenida de Las Americas', [-28, 477]], ['Avenida de Las Americas', 'Rusk Street', [32, 390]], ['Rusk Street', 'Chartres Street', [229, 526]], ['Chartres Street', 'Preston Street', [461, 187]], ['Preston Street', 'Saint Emanuel Street', [542, 242]]] },
  market: { name: 'Market Square Circuit', laps: 3, open: false, start: [-450, -442],
    via: [['Travis Street', 'Capitol Street', [-632, -192]], ['Capitol Street', 'Main Street', [-552, -137]], ['Main Street', 'Texas Avenue', [-494, -221]], ['Texas Avenue', 'Main Street', [-483, -213]], ['Main Street', 'Capitol Street', [-541, -129]], ['Capitol Street', 'San Jacinto Street', [-378, -17]], ['San Jacinto Street', 'Prairie Street', [-260, -191]], ['Prairie Street', 'La Branch Street', [-10, -17]], ['La Branch Street', 'Preston Street', [46, -100]], ['Preston Street', 'Crawford Street', [131, -42]], ['Crawford Street', 'Congress Street', [187, -125]], ['Congress Street', 'Austin Street', [22, -240]], ['Austin Street', 'Franklin Street', [77, -323]], ['Franklin Street', 'Travis Street', [-342, -613]]] },
  circuit: { name: 'Downtown Circuit', laps: 3, open: false, start: [-407, -158],
    via: [['Fannin Street', 'Lamar Street', [-691, 257]], ['Lamar Street', 'La Branch Street', [-358, 488]], ['La Branch Street', 'McKinney Street', [-301, 404]], ['McKinney Street', 'Avenida de Las Americas', [-28, 477]], ['Avenida de Las Americas', 'Texas Avenue', [142, 218]], ['Texas Avenue', 'Crawford Street', [12, 129]], ['Crawford Street', 'Preston Street', [131, -42]], ['Preston Street', 'Caroline Street', [-120, -214]], ['Caroline Street', 'Franklin Street', [-6, -381]], ['Franklin Street', 'San Jacinto Street', [-88, -437]], ['San Jacinto Street', 'Preston Street', [-203, -273]], ['Preston Street', 'Fannin Street', [-284, -331]]] },
  dallas: { name: 'Dallas Street Circuit', laps: 3, open: false, start: [-542, 481],
    via: [['Caroline Street', 'Capitol Street', [-295, 40]], ['Capitol Street', 'Main Street', [-541, -129]], ['Main Street', 'Walker Street', [-656, 37]], ['Walker Street', 'Fannin Street', [-577, 92]], ['Fannin Street', 'Dallas Street', [-748, 340]], ['Dallas Street', 'Caroline Street', [-580, 455]]] },
  eado: { name: 'EaDo Circuit', laps: 3, open: false, start: [-17, -7],
    via: [['La Branch Street', 'Texas Avenue', [-73, 70]], ['Texas Avenue', 'Chartres Street', [347, 353]], ['Chartres Street', 'Ruiz Street', [693, -146]], ['Ruiz Street', 'Frontage Road', [610, -203]], ['Frontage Road', 'North Hamilton Street', [592, -183]], ['North Hamilton Street', 'Commerce Street', [549, -121]], ['Commerce Street', 'Jackson Street', [383, -234]], ['Jackson Street', 'Franklin Street', [329, -153]], ['Franklin Street', 'Austin Street', [77, -323]], ['Austin Street', 'Preston Street', [-37, -158]], ['Preston Street', 'La Branch Street', [46, -100]]] },
};

// Free Roam includes the East End. The original five above also run on the smaller career test map.
export const STREET_RACES = {
  ...RACES,
  cross: { name: 'Crosstown Run', laps: 1, open: true,
    via: [['Polk Street', 'San Jacinto Street', [-722, 481]], ['San Jacinto Street', 'Capitol Street', [-378, -17]], ['Capitol Street', 'La Branch Street', [-129, 154]], ['La Branch Street', 'Franklin Street', [158, -267]], ['Franklin Street', 'Chartres Street', [578, 20]], ['Chartres Street', 'Preston Street', [461, 187]], ['Preston Street', 'Bastrop Street', [708, 356]]] },
  canal: { name: 'Canal Express', laps: 1, open: true,
    via: [['Navigation Boulevard', 'Canal Street', [973, -53]], ['Canal Street', 'North Milby Street', [2176, 793]], ['North Milby Street', 'Navigation Boulevard', [2416, 436]]] },
  congress: { name: 'Congress Dash', laps: 1, open: true,
    via: [['Louisiana Street', 'Congress Street', [-564, -644]], ['Congress Street', 'Fannin Street', [-229, -412]], ['Fannin Street', 'Texas Avenue', [-402, -158]], ['Texas Avenue', 'Hamilton Street', [261, 296]], ['Hamilton Street', 'Franklin Street', [492, -38]], ['Franklin Street', 'La Branch Street', [158, -267]]] },
  rusk: { name: 'Rusk to Prairie', laps: 1, open: true,
    via: [['Chartres Street', 'Rusk Street', [229, 526]], ['Rusk Street', 'Caroline Street', [-353, 123]], ['Caroline Street', 'Texas Avenue', [-238, -43]], ['Texas Avenue', 'Fannin Street', [-402, -158]], ['Fannin Street', 'Prairie Street', [-342, -246]], ['Prairie Street', 'Louisiana Street', [-678, -477]]] },
  skyline: { name: 'Skyline Sprint', laps: 1, open: true,
    via: [['Bastrop Street', 'Preston Street', [708, 356]], ['Preston Street', 'Hamilton Street', [377, 130]], ['Hamilton Street', 'Franklin Street', [492, -38]], ['Franklin Street', 'La Branch Street', [158, -267]], ['La Branch Street', 'Capitol Street', [-129, 154]], ['Capitol Street', 'San Jacinto Street', [-378, -17]], ['San Jacinto Street', 'Dallas Street', [-665, 397]]] },
  prairie: { name: 'Prairie Circuit', laps: 3, open: false, start: [-260, -260],
    via: [['Travis Street', 'Prairie Street', [-513, -364]], ['Prairie Street', 'San Jacinto Street', [-260, -191]], ['San Jacinto Street', 'Congress Street', [-145, -354]], ['Congress Street', 'Louisiana Street', [-564, -644]], ['Louisiana Street', 'Texas Avenue', [-738, -391]], ['Texas Avenue', 'Travis Street', [-574, -277]]] },
  lamar: { name: 'Lamar Loop', laps: 3, open: false, start: [-630, 174],
    via: [['Fannin Street', 'Lamar Street', [-691, 257]], ['Lamar Street', 'San Jacinto Street', [-606, 313]], ['San Jacinto Street', 'McKinney Street', [-550, 232]], ['McKinney Street', 'Caroline Street', [-467, 289]], ['Caroline Street', 'Capitol Street', [-295, 40]], ['Capitol Street', 'Fannin Street', [-461, -74]]] },
  commerce: { name: 'Commerce Circuit', laps: 3, open: false, start: [165, -385],
    via: [['San Jacinto Street', 'Commerce Street', [-33, -519]], ['Commerce Street', 'Chartres Street', [635, -60]], ['Chartres Street', 'Franklin Street', [578, 20]], ['Franklin Street', 'La Branch Street', [158, -267]], ['La Branch Street', 'Congress Street', [100, -185]], ['Congress Street', 'San Jacinto Street', [-145, -354]]] },
  avenida: { name: 'Avenida Loop', laps: 3, open: false, start: [-182, 240],
    via: [['Caroline Street', 'Texas Avenue', [-238, -43]], ['Texas Avenue', 'Avenida de Las Americas', [142, 218]], ['Avenida de Las Americas', 'Capitol Street', [83, 301]], ['Capitol Street', 'Crawford Street', [-45, 212]], ['Crawford Street', 'Rusk Street', [-104, 296]], ['Rusk Street', 'Caroline Street', [-353, 123]]] },
  chartres: { name: 'Chartres Circuit', laps: 3, open: false, start: [438, 218],
    via: [['Chartres Street', 'Rusk Street', [229, 526]], ['Rusk Street', 'La Branch Street', [-187, 238]], ['La Branch Street', 'Texas Avenue', [-73, 70]], ['Texas Avenue', 'Hamilton Street', [261, 296]], ['Hamilton Street', 'Franklin Street', [492, -38]], ['Franklin Street', 'Chartres Street', [578, 20]]] },
};

// Solo drift trials use the same road planner and checkpoints, with no rivals.
export const DRIFTS = {
  switch: { name: 'Capitol Drift', laps: 1, open: true,
    via: [['Franklin Street', 'Milam Street', [-423, -669]], ['Milam Street', 'Capitol Street', [-715, -249]], ['Capitol Street', 'San Jacinto Street', [-378, -17]], ['San Jacinto Street', 'Walker Street', [-493, 150]], ['Walker Street', 'Fannin Street', [-577, 92]], ['Fannin Street', 'Dallas Street', [-748, 340]]] },
  zigzag: { name: 'Eastside Drift', laps: 1, open: true,
    via: [['McKinney Street', 'Chartres Street', [109, 694]], ['Chartres Street', 'Preston Street', [461, 187]], ['Preston Street', 'Hamilton Street', [377, 130]], ['Hamilton Street', 'Texas Avenue', [261, 296]], ['Texas Avenue', 'Crawford Street', [12, 129]], ['Crawford Street', 'Walker Street', [-161, 377]]] },
  slide: { name: 'Texas Drift', laps: 1, open: true,
    via: [['Caroline Street', 'Walker Street', [-411, 207]], ['Walker Street', 'Fannin Street', [-577, 92]], ['Fannin Street', 'Texas Avenue', [-402, -158]], ['Texas Avenue', 'Louisiana Street', [-738, -391]], ['Louisiana Street', 'Congress Street', [-564, -644]]] },
};
