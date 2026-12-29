// Cockpit faces −Z. All bounds are in model metres.
export const CAPTION = 'Major Mega Ship Proto1_1';
export const FILL = 0.9;
export const PIPES = ['conveyors_shared'];
export const NODE_NAMES = new Set(['hull', 'glass', 'defences', 'batteries', 'power', 'jump', 'storage', 'production', 'gas', 'health', 'nanobots', 'docking', 'thrusters', 'furniture', 'other', ...PIPES]);
export const SYSTEMS = [
  { id: 'all', label: 'Whole ship', text: 'This 3,736-block prototype carries a factory down its centre and crew quarters in both wings. Pick a system or open Rooms to see how they fit together.' },
  { id: 'thrust', label: 'Thrusters', nodes: ['thrusters', ...PIPES], links: ['storage'], text: '100 hydrogen thrusters move the ship in six directions. The six large thrusters underneath work with 38 small ones to lift the ship.' },
  { id: 'power', label: 'Power', nodes: ['batteries', 'power', ...PIPES], links: ['storage'], text: 'Six hydrogen engines sit between the cargo containers. The 72 batteries wrap around the hold and extend into the wings.' },
  { id: 'storage', label: 'Storage', nodes: ['storage', 'docking', ...PIPES], links: ['gas', 'production'], text: 'Four large cargo containers sit behind 16 hydrogen tanks. Another six tanks fit between the rear thrusters. Orange blocks share the same conveyor network.' },
  { id: 'production', label: 'Production', nodes: ['production', 'nanobots', ...PIPES], links: ['storage'], text: 'Six industrial refineries process ore behind two rows of five assemblers. The machines carry 54 upgrade modules between them.' },
  { id: 'air', label: 'Life support', nodes: ['gas', 'health', ...PIPES], text: 'Seven generators turn ice into oxygen and hydrogen. The medical room and refill station are on the bridge, with three cryo chambers in each wing.' },
  { id: 'defence', label: 'Defence', nodes: ['defences', 'jump', ...PIPES], links: ['storage'], text: 'The 15 fixed weapons and 11 turrets share a conveyor network. The jump drive lets the ship escape combat.' },
  { id: 'hub', label: 'Rooms', text: 'Pick a level to open the hull, then choose a label to look around. Left and right follow the pilot’s view.' },
];

const room = (name, min, max, dir, look) => ({ name, min, max, dir, look });
export const INSIDE = {
  open: 'Rooms: look inside', without: ['thrusters', 'defences'], min: [-26.25, 3.75, -43.75], max: [26.25, 43.75, 41.25],
  shell: {
    nodes: ['hull', 'glass'], keep: /Railing|Catwalk|Ladder|Door|Truss|Passage/, also: /light/i,
    low: { blocks: /Shower|InsetBed/, level: 'Crew', cut: 18.2 },
    inside: [], outside: [], tall: [],
  },
  decks: [
    { top: 33.75, label: 'Refinery', floor: 23.75, look: { min: [-11.25, 23.75, 6.25], max: [11.25, 33.75, 31.25], dir: [0.4, 1.4, 0.85] } },
    { top: 28.75, label: 'Bridge', floor: 26.25, look: { min: [-11.25, 23.75, -38.75], max: [11.25, 28.75, 6.25], dir: [1, 1.7, 0.3] } },
    { top: 23.75, label: 'Hold', floor: 16.25, look: { min: [-11.25, 16.25, -41.25], max: [11.25, 23.75, 31.25], dir: [1, 1.65, 0.3] } },
    { top: 18.75, label: 'Crew', floor: 16.25, look: { min: [-26.25, 16.25, 6.25], max: [26.25, 18.75, 33.75], dir: [0.15, 1.85, 0.75] } },
  ],
  rooms: [
    room('Left refineries', [-8.75, 23.75, 8.75], [-1.25, 33.75, 28.75], [0.85, 1.7, 0.3]),
    room('Centre catwalk', [-1.25, 23.75, 11.25], [1.25, 33.75, 26.25], [0.08, 2, 0.75], { min: [-3.75, 23.75, 11.25], max: [3.75, 33.75, 26.25], fill: 0.9 }),
    room('Right refineries', [1.25, 23.75, 8.75], [8.75, 33.75, 28.75], [-0.85, 1.7, 0.3]),
    room('Flight controls', [-1.25, 26.25, -36.25], [1.25, 28.75, -31.25], [0.2, 1.45, -0.9], { min: [-3.75, 26.25, -36.25], max: [3.75, 28.75, -31.25], fill: 0.9 }),
    room('Medical bay', [1.25, 26.25, -33.75], [6.25, 28.75, -28.75], [-0.65, 1.5, 0.8]),
    room('Lab and refill station', [-6.25, 26.25, -31.25], [-1.25, 28.75, -28.75], [0.25, 1.5, 0.9]),
    room('Assembly hall', [-8.75, 23.75, -18.75], [8.75, 28.75, 6.25], [0.8, 1.55, 0.45]),
    room('Hydrogen storage', [-11.25, 16.25, -41.25], [11.25, 23.75, 3.75], [0.85, 1.35, 0.4]),
    room('Gas generators', [-8.75, 18.75, 6.25], [8.75, 23.75, 8.75], [0.25, 1.65, -0.9]),
    room('Cargo hold', [-8.75, 16.25, 11.25], [8.75, 23.75, 26.25], [0.35, 1.65, -0.7]),
    room('Repair bay', [-3.75, 18.75, 26.25], [3.75, 23.75, 31.25], [0.15, 1.8, 0.65]),
    room('Left washroom', [-23.75, 16.25, 6.25], [-18.75, 18.75, 8.75], [0.7, 1.8, 0.45]),
    room('Left bunks', [-16.25, 16.25, 8.75], [-11.25, 18.75, 21.25], [-1, 1.45, 0.25]),
    room('Left kitchen', [-23.75, 16.25, 21.25], [-16.25, 18.75, 31.25], [0.45, 1.55, 0.65]),
    room('Right washroom', [18.75, 16.25, 6.25], [23.75, 18.75, 8.75], [-0.7, 1.8, 0.45]),
    room('Right bunks', [11.25, 16.25, 8.75], [16.25, 18.75, 21.25], [1, 1.45, 0.25]),
    room('Right kitchen', [16.25, 16.25, 21.25], [23.75, 18.75, 31.25], [-0.45, 1.55, 0.65]),
  ],
};
export const ROOM_TEXT = {
  'Left refineries': 'Three industrial refineries stand four blocks high. The ladders between them lead up to the windows above.',
  'Centre catwalk': 'A narrow walkway runs between the two banks of refineries, with a sliding door at each end.',
  'Right refineries': 'The modules on the inner faces of the three refineries raise their processing speed and reduce power use.',
  'Flight controls': 'The pilot sits on the centreline, looking straight over the bow through a sloping windscreen.',
  'Medical bay': 'The medical room occupies four blocks to the pilot’s right, next to one of the two beds on the bridge.',
  'Lab and refill station': 'The lab equipment stands beside a suit refill station, opposite the medical room.',
  'Assembly hall': 'Five assemblers line each side of the central passage. A row of gyroscopes fits above the passage.',
  'Hydrogen storage': 'Sixteen large tanks fill the forward hull, with the foremost tank tucked under the tip of the bridge.',
  'Gas generators': 'Seven generators fit in a single row across the ship, between the forward tanks and the cargo hold.',
  'Cargo hold': 'Four large cargo containers sit in two pairs below the refinery hall. The hydrogen engines occupy the gap in the middle.',
  'Repair bay': 'Three build-and-repair blocks sit immediately behind the cargo hold, between the banks of batteries.',
  'Left washroom': 'A shower and toilet sit behind an offset door at the forward end of the left crew quarters.',
  'Left bunks': 'A corner desk faces a row of three cryo chambers. Two beds are built into the same wall.',
  'Left kitchen': 'The left wing has a kitchen, planter and food dispenser beside a counter overlooking the windows.',
  'Right washroom': 'A second shower and toilet mirror the pair in the left wing.',
  'Right bunks': 'Three cryo chambers and two beds run along the inner wall, with a medical station at the far end.',
  'Right kitchen': 'A second kitchen and counter sit beside the windows. The vending machine is at the back of the room.',
};
