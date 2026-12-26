// Everything about MSB-1 that the shared viewer needs to know. Positions are in station metres.
export const PIPES = ['conveyors_shared', 'conveyors_production', 'conveyors_storage', 'conveyors_thrusters'];
export const SYSTEMS = [
  { id: 'all', label: 'Whole station', text: 'The two solar fins turn to follow the sun while the station stays still. Pick a system to see it on its own.' },
  { id: 'power', label: 'Power', nodes: ['batteries', 'power', 'solar_a', 'solar_b'], text: '382 batteries, 20 hydrogen engines and one large reactor, with 192 solar panels on two fins that follow the sun.' },
  { id: 'storage', label: 'Storage', nodes: ['storage', ...PIPES], links: ['docking', 'production', 'gas'], text: '21 large cargo containers, linked by conveyors to the docks and the production tower. Orange blocks are other systems on the same pipes.' },
  { id: 'production', label: 'Production', nodes: ['production', 'nanobots', ...PIPES], links: ['storage'], text: '16 refineries and 16 assemblers with 108 upgrade modules, plus 31 build-and-repair blocks.' },
  { id: 'air', label: 'Life support', nodes: ['gas', 'health', ...PIPES], text: '60 O2/H2 generators, seven hydrogen tanks and two oxygen tanks, with the medical room, refill station and survival kit.' },
  { id: 'docking', label: 'Docking', nodes: ['docking', 'thrusters', ...PIPES], links: ['storage'], text: 'Four docking ports for refuelling and moving cargo, and seven large hydrogen thrusters.' },
  { id: 'defence', label: 'Defence', nodes: ['defences', ...PIPES], links: ['storage', 'gas', 'thrusters'], text: '46 turrets, each linked to the cargo containers by conveyors. Orange blocks are other systems on the same pipes.' },
  { id: 'hub', label: 'Rooms', text: 'The rooms inside the station, on six levels. Pick a level, then a room to go to it.' },
];
export const NODE_NAMES = new Set(['hull', 'glass', 'solar_a', 'solar_b', 'batteries', 'power', 'storage', 'production', 'gas', 'health', 'nanobots', 'docking', 'thrusters', 'furniture', 'defences', 'other', ...PIPES]);
export const CAPTION = 'MSB-1';
// The two solar fins. In the blueprint each turns on one advanced rotor whose axis runs along x, with no angle limits.
// built: the way the panels face in the model files before any turning (the saved blueprint has them elsewhere), from straight up towards +z. The sun's path is an oval: long is
// its reach along z, which the fins can follow, and wide its reach along x, which they cannot. seconds: once round.
export const FINS = { nodes: ['solar_a', 'solar_b'], built: Math.atan2(0.6378, 0.7702), peak: 30.72, long: 1.5, wide: 1 / Math.sqrt(3), start: Math.PI / 6, seconds: 100 };
// A picture for the three screens on the top floor. To change it, replace the image file. at: middle of the screen, size: width and height in metres.
export const SCREENS = {
  image: 'msb/boards.jpg', dark: '#0b1420', glow: 1.15,
  places: [{ at: [-3.75, 30, -11.0], size: [4.9, 2.4] }, { at: [0, 30, -11.0], size: [2.4, 2.4] }, { at: [3.75, 30, -11.0], size: [4.9, 2.4] }],
};
// Air vents, from the blueprint
export const VENTS = [[5,-15,22.5],[-37.5,0,-10],[37.5,0,10],[0,25,-7.5],[5,2.5,-5],[5,7.5,-5],[5,12.5,-5]];
// Left, right, front and rear are as seen from the cockpit.
// Rooms, from the walls and furniture in the blueprint. The inside view is the station's own model, cut open at each level.
// look: a smaller box for the camera to frame, when the room itself is much taller than what is worth seeing
const room = (name, min, max, dir, look) => ({ name, min, max, dir, look });
export const INSIDE = {
  open: 'Rooms: look inside', without: ['solar_a', 'solar_b', 'defences'], min: [-45, -38.75, -61.25], max: [45, 43.75, 61.25],
  // On every level the shell (walls, windows, ceilings and the lights fixed to them) is cut one block above the floor, and
  // everything placed inside is shown up to the ceiling. keep: blocks in the shell's groups that count as contents. also: blocks
  // elsewhere that count as shell. tall: joined blocks that reach above their level. inside and outside: the same two lists for the blocks that Light joins into one mesh, as boxes.
  // floor and inner: a level's floor, and how high its contents go when that is above top. walls: where the shell stops, if not one block up: just above the block joint keeps the tops of floors raised by one block.
  shell: {
    nodes: ['hull', 'glass'], keep: /RailingStraight|Catwalk|Stairs|Ladder|Door|Truss/, also: /light/i,
    inside: [[[6.25,-31.25,6.25],[8.75,-28.75,8.75]],[[6.25,-26.25,11.25],[8.75,-23.75,13.75]],[[6.25,-33.75,3.75],[8.75,-31.25,6.25]],[[6.25,-28.75,8.75],[8.75,-26.25,11.25]],[[3.75,-33.75,-3.75],[6.25,-31.25,-1.25]],[[3.75,-33.75,1.25],[6.25,-31.25,3.75]],[[-1.25,-36.25,-3.75],[1.25,-33.75,-1.25]],[[3.75,28.75,-13.75],[6.25,31.25,-11.25]],[[1.25,28.75,-13.75],[3.75,31.25,-11.25]],[[-1.25,28.75,-13.75],[1.25,31.25,-11.25]],[[-3.75,28.75,-13.75],[-1.25,31.25,-11.25]],[[-6.25,28.75,-13.75],[-3.75,31.25,-11.25]],[[-6.25,28.75,-8.75],[-3.75,31.25,-6.25]],[[-3.75,28.75,-8.75],[-1.25,31.25,-6.25]],[[-1.25,28.75,-8.75],[1.25,31.25,-6.25]],[[1.25,28.75,-8.75],[3.75,31.25,-6.25]],[[3.75,28.75,-8.75],[6.25,31.25,-6.25]]],
    tall: [[[-8.75, -36.25, 10], [-6.25, -21.25, 12.5]]], // the radio antenna
    outside: [[[8.75,26.25,-1.25],[11.25,28.75,1.25]],[[-11.25,26.25,-1.25],[-8.75,28.75,1.25]],[[-36.25,26.25,-1.25],[-33.75,28.75,1.25]],[[33.75,26.25,-1.25],[36.25,28.75,1.25]],[[-1.25,-31.25,-3.75],[1.25,-28.75,-1.25]],[[-1.25,-31.25,1.25],[1.25,-28.75,3.75]]],
  },
  decks: [
    { top: 41.25, label: 'Control', floor: 31.25, walls: 31.3, look: { min: [-7.5, 28.75, -11.25], max: [7.5, 32.5, 1.25], dir: [0.1, 0.62, 1] } },
    { top: 28.75, label: 'Entry', floor: 23.75 }, { top: 3.75, label: 'Medical', floor: -1.25, inner: 6.25 }, { top: -8.75, label: 'Main', floor: -13.75, inner: -3.75 },
    { top: -18.75, label: 'Bunks', floor: -26.25 }, { top: -28.75, label: 'Reactor', floor: -36.25, walls: -33.7 },
  ],
  rooms: [
    room('Control room', [-6.25, 23.75, -21.25], [6.25, 41.25, -8.75], [0.2, 0.85, 1]),
    room('Display boards', [-6.25, 28.75, -11.25], [6.25, 41.25, -8.75], [0.06, 0.66, 1], { min: [-6.25, 28.75, -11.25], max: [6.25, 31.25, -8.75], fill: 0.66 }),
    room('Upper gallery', [-6.25, 31.25, -6.25], [6.25, 41.25, 6.25], [0.35, 1.2, 0.9]),
    room('Entry hall', [-6.25, 23.75, -6.25], [6.25, 28.75, 6.25], [0.35, 1.3, 0.8]),
    room('Left airlock', [-41.25, 23.75, -3.75], [-31.25, 28.75, 3.75], [0.5, 1.3, 0.8]),
    room('Right airlock', [31.25, 23.75, -3.75], [41.25, 28.75, 3.75], [-0.5, 1.3, 0.8]),
    room('Medical bay', [-41.25, -1.25, -11.25], [-33.75, 3.75, 11.25], [0.9, 1.4, 0.3]),
    room('Front lounge', [-3.75, -13.75, -48.75], [3.75, -8.75, -28.75], [0.9, 1.4, 0.3]),
    room('Rear lounge', [-3.75, -13.75, 28.75], [3.75, -8.75, 48.75], [0.9, 1.4, 0.3]),
    room('Front production hall', [-8.75, -16.25, -23.75], [8.75, -8.75, -8.75], [0.4, 1.4, 0.9]),
    room('Rear production hall', [-8.75, -16.25, 8.75], [8.75, -8.75, 23.75], [0.4, 1.4, 0.9]),
    room('Left cargo pod', [-41.25, -13.75, -11.25], [-33.75, -8.75, 11.25], [0.9, 1.1, 0.5]),
    room('Right cargo pod', [33.75, -13.75, -11.25], [41.25, -8.75, 11.25], [-0.9, 1.1, 0.5]),
    room('Crew bunks', [-3.75, -26.25, 6.25], [8.75, -18.75, 16.25], [0.8, 1.3, 0.5]),
    room('Reactor room', [-8.75, -36.25, -8.75], [8.75, -28.75, 13.75], [0.6, 1.4, 0.6]),
  ],
};
export const ROOM_TEXT = {
  'Control room': 'Control room: the station’s cockpit at the top of the tower, with windows on three sides and three display boards hung behind it.',
  'Display boards': 'Display boards: three screens across the hall, facing the upper gallery.',
  'Upper gallery': 'Upper gallery: a railed floor above the entry hall, looking out at the display boards under the glass roof.',
  'Entry hall': 'Entry hall: doors from both airlock corridors, screens and a survival kit.',
  'Left airlock': 'Left airlock: sliding doors between the left docking port and the corridor to the tower.',
  'Right airlock': 'Right airlock: sliding doors between the right docking port and the corridor to the tower.',
  'Medical bay': 'Medical bay: a medical room and couches, with windows at both ends.',
  'Front lounge': 'Front lounge: couches along the windows, on the way to the front docking port.',
  'Rear lounge': 'Rear lounge: couches along the windows, on the way to the rear docking port.',
  'Front production hall': 'Front production hall: refineries on one side, assemblers on the other, and status screens.',
  'Rear production hall': 'Rear production hall: refineries, assemblers and the refill station.',
  'Left cargo pod': 'Left cargo pod: nine large cargo containers, surrounded by reinforced metal to protect the contents from potential threats.',
  'Right cargo pod': 'Right cargo pod: nine large cargo containers, surrounded by reinforced metal to protect the contents from potential threats.',
  'Crew bunks': 'Crew bunks: twelve beds stacked in three tiers. With humming machinery and a nuclear reactor next door, it’s not a pleasant place to sleep. It’s probably worse than bunking on an oil rig.',
  'Reactor room': 'Reactor room: the large reactor, with build-and-repair blocks along the walls.',
};
