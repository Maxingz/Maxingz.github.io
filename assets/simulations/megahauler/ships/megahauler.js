// Everything about the MEGAHAULER that the shared viewer needs to know. Positions are in ship metres.
// "nodes" are the named groups inside megahauler.glb. "links" are other systems' blocks that the pipes run
// through, drawn in an orange tint. A pipe shows in every system it connects, so each view is one network.
export const PIPES = ['conveyors', 'conveyors_production', 'conveyors_air', 'conveyors_shared'];
// The painted hull is drawn worn, except inside these rooms: [min, max]
export const WORN = [[-13.8, 63.7, -13.8], [16.3, 71.3, 13.8]];
export const SYSTEMS = [
  { id: 'all', label: 'Whole ship', text: 'The ship slowly turns to point its solar panels at the sun. Pick a system to see it on its own, or open the main hub to look inside.' },
  { id: 'thrusters', label: 'Thrusters', nodes: ['thrusters', ...PIPES], links: ['storage', 'cargo', 'engine_tanks', 'engines', 'air', 'production'], text: '68 large and 32 small hydrogen thrusters, spaced far apart so a damaged one can’t take out the rest, and the lines that feed them. Orange blocks belong to other systems on the same lines, mainly the hydrogen tanks and generators.' },
  { id: 'batteries', label: 'Batteries', nodes: ['batteries', 'engines', 'solar', 'conveyors_air', 'conveyors_shared'], links: ['air', 'engine_tanks'], text: '24 batteries and 4 hydrogen engines, with solar panels on top of the ring for emergency charging. The orange tanks and generators supply the engines.' },
  { id: 'storage', label: 'Storage', nodes: ['storage', 'cargo', 'engine_tanks', ...PIPES], links: ['thrusters', 'engines', 'air', 'production'], text: '67 large hydrogen tanks for long trips and a large cargo container, linked by conveyors. Orange blocks are what they feed or pass through.' },
  { id: 'automation', label: 'Automation', nodes: ['production', 'conveyors_production', 'conveyors_shared'], links: ['cargo'], text: '4 refineries and 4 assemblers with 24 upgrade modules, the build-and-repair block, and the conveyors that link them to cargo.' },
  { id: 'air', label: 'Life support', nodes: ['air', 'conveyors_air', 'conveyors_shared'], faint: ['hub'], text: '12 O2/H2 generators, and the conveyors that carry breathable air to the vents. The glowing dots mark the vents, four of them in the crew quarters. The medical room and three medical stations are on the upper deck.' },
  { id: 'hub', label: 'Main hub', nodes: ['hub'], text: 'The living quarters at the centre of the ship, on two decks. Pick a room to go to it.' },
];
// Names from the ship's builder, on top of the rooms found in the blueprint
export const RENAMED = { 'Living room': 'Recreation room' };
export const ADDED = [
  { name: 'Airlock', min: [8.75, 63.75, -1.25], max: [16.25, 66.25, 1.25] }, // the only door pair with an airlock sign in the blueprint
  { name: 'Office', min: [-6.25, 63.75, -16.25], max: [6.25, 66.25, -6.25] },
  { name: 'Living room', min: [-6.25, 63.75, 11.25], max: [6.25, 66.25, 16.25] },
  { name: 'Greenhouse', min: [-3.75, 68.75, -13.75], max: [3.75, 71.25, -6.25], dir: [0.2, 0.8, -0.56] },
  { name: 'Locker room', min: [3.75, 68.75, -8.75], max: [8.75, 71.25, -1.25], dir: [0.6, 0.74, 0.2] },
  { name: 'Guest bunks', min: [-11.25, 68.75, -8.75], max: [-8.75, 71.25, -3.75] },
  { name: 'Recovery beds', min: [-3.75, 68.75, 11.25], max: [3.75, 71.25, 13.75] },
  { name: 'Kitchen', min: [6.25, 63.75, 1.25], max: [16.25, 66.25, 6.25], dir: [0.12, 0.8, 0.58] },
];
export const ROOM_TEXT = {
  'Recreation room': 'Recreation room: couches, an entertainment corner and a jukebox.',
  'Living room': 'Living room: couches and a vending machine just outside the barracks, a place to relax and socialize.',
  Greenhouse: 'Greenhouse: six planter boxes in two rows, one of them under the outer windows.',
  'Locker room': 'Locker room: lockers and gear racks beside the control center.',
  'Guest bunks': 'Guest bunks: a pair of bunks away from the main barracks.',
  'Recovery beds': 'Recovery beds: two beds next to the medical bay.',
  Kitchen: 'Kitchen: a second kitchen, with a desk and seating, beside the recreation room.',
  Airlock: 'Airlock: a sliding door and an inner door with a passage between them, leading outside.',
  Office: 'Office: office space with seven desks and bookshelves.',
  'Dining room': 'Dining room: kitchen, bar counter and a food dispenser.',
  Washroom: 'Washroom: shower and bathroom.',
  Barracks: 'Barracks: four beds and lockers.',
  Laboratory: 'Laboratory: lab desks, a microscope and a cryo vat.',
  'Medical bay': 'Medical bay: a medical room, a medical station and beds.',
  'Control center': 'Control center: the ship’s cockpit and console.',
};
export const ENGINE_TANKS = [[-7.5, 47.5, 0], [0, 47.5, -7.5], [0, 47.5, 7.5], [7.5, 47.5, 0]]; // from the blueprint, ship metres
// The medical room, the medical stations and the medical room's air ducts, cut out of the ship's own hub model
export const HEALTH = [
  [-3.75, 68.75, 6.25, 1.25, 71.25, 11.25], // medical room
  [-13.75, 68.75, -3.75, -11.25, 71.25, -1.25], [-13.75, 68.75, 1.25, -11.25, 71.25, 3.75], [-6.25, 68.75, 6.25, -3.75, 71.25, 8.75], // stations
  [-1.25, 66.25, 3.75, 1.25, 68.75, 8.75], [-1.25, 63.75, 3.75, 1.25, 66.25, 6.25], // ducts and the vent they start from
];
export const HEALTH_FROM = ['hub', 'air', 'conveyors', 'other'];
// Air vents, from the blueprint
export const VENTS = [[5, 65, 0], [-5, 65, 0], [0, 65, 5], [0, 65, -5], [0, 87.5, 0]];
export const NODE_NAMES = new Set(['hull', 'thrusters', 'conveyors', 'batteries', 'solar', 'storage', 'automation', 'production', 'engines', 'air', 'conveyors_production', 'conveyors_air', 'conveyors_shared', 'hub', 'other']);
export const CAPTION = 'Mega Hauler Ship';
export const MEND = true; // its High shapes were simplified, which left some wrong lighting on pipes (mendShape in high.js)
