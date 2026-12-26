// Everything about the MINAX that the shared viewer needs to know. Positions are in ship metres; the drills face -z.
export const PIPES = ['conveyors_shared'];
export const SYSTEMS = [
  { id: 'all', label: 'Whole ship', text: 'A mining ship with a wall of drills across its front. Pick a system to see it on its own, or open the rooms to look inside.' },
  { id: 'mining', label: 'Mining', nodes: ['drills', ...PIPES], links: ['storage', 'production'], text: '178 drills across the front, linked by conveyors to the cargo containers and refineries. Orange blocks are other systems on the same pipes.' },
  { id: 'thrust', label: 'Thrusters', nodes: ['thrusters', ...PIPES], links: ['storage'], text: '37 large and 25 small hydrogen thrusters. The small ones sit between the drills and help the ship back out of a tunnel.' },
  { id: 'power', label: 'Power', nodes: ['batteries', 'power'], text: '363 batteries, two large reactors and 8 hydrogen engines, with 22 solar panels along the top.' },
  { id: 'storage', label: 'Storage', nodes: ['storage', 'docking', ...PIPES], links: ['drills', 'production', 'gas'], text: '17 large cargo containers and 14 hydrogen tanks, with a docking port on each side. Orange blocks are other systems on the same pipes.' },
  { id: 'production', label: 'Production', nodes: ['production', 'nanobots', ...PIPES], links: ['storage'], text: 'Two refineries and four assemblers with 20 upgrade modules, plus three build-and-repair blocks.' },
  { id: 'air', label: 'Life support', nodes: ['gas', 'health', ...PIPES], text: '21 O2/H2 generators and three air vents, with the medical room, refill station and four cryo beds.' },
  { id: 'hub', label: 'Rooms', text: 'The rooms inside the ship, on four levels. Pick a level, then a room to go to it.' },
];
export const NODE_NAMES = new Set(['hull', 'glass', 'drills', 'batteries', 'power', 'storage', 'production', 'gas', 'health', 'nanobots', 'docking', 'thrusters', 'furniture', 'other', ...PIPES]);
export const CAPTION = 'MINAX';
// How far back the camera starts (0.74 if left out). Further than usual: the ship is long and its rear comes close to the camera.
export const FILL = 1;
/* The scene behind the whole ship, see mining.js. Thrusters and directions are from the blueprint: 9 large ones at the rear push forward;
   4 large ones in the middle and 25 small ones between the drills point at the rock, and brake or back out. The other 24 point sideways, up or down. */
const REAR = [[-7.5,15],[7.5,15],[0,15],[0,22.5],[7.5,22.5],[-7.5,22.5],[7.5,7.5],[-7.5,7.5],[0,7.5]], MIDDLE = [[7.5,7.5],[-7.5,7.5],[7.5,22.5],[-7.5,22.5]];
const FRONT = [[5,7.5],[-5,7.5],[0,7.5],[2.5,10],[-2.5,10],[2.5,5],[-2.5,5],[0,2.5],[-5,2.5],[5,2.5],[-7.5,5],[7.5,5],[7.5,10],[-7.5,10],[5,17.5],[-5,17.5],[7.5,20],[-7.5,20],[2.5,20],[-2.5,20],[5,22.5],[-5,22.5],[2.5,25],[-2.5,25],[0,22.5]];
export const MINING = {
  view: [0.9, 0.34, 0.62], // from the side, so both sets of flames and the rock show
  face: [0, 15, 21.25, -96.1], heads: /DrillHead/, // middle x and y of the drills, half their square, and the tips' z
  flames: [...REAR.map(([x, y]) => [x, y, 8, 2.7, 15, 1]), ...MIDDLE.map(([x, y]) => [x, y, -58, 3, 19, -1]), ...FRONT.map(([x, y]) => [x, y, -91, 1, 11, -1])],
};
// Air vents, from the blueprint
export const VENTS = [[2.5, 20, -35], [0, 17.5, -85], [0, 10, -47.5]];
// Left, right, front and rear are as seen from the cockpit. See ships/msb.js for what each setting does.
const room = (name, min, max, dir, look) => ({ name, min, max, dir, look });
export const INSIDE = {
  open: 'Rooms: look inside', without: ['drills', 'thrusters'], min: [-23.75, -6.25, -91.25], max: [23.75, 36.25, 11.25],
  shell: { nodes: ['hull', 'glass'], keep: /Railing|Catwalk|Stairs|Ladder|Door|Truss|Passage/, also: /light/i, low: { blocks: /Shower|Bathroom|Inset/, level: 'Living', cut: 15.7 }, inside: [], tall: [], outside: [] },
  decks: [
    { top: 26.25, label: 'Engines', floor: 21.25 }, { top: 21.25, label: 'Medical', floor: 18.75, look: { min: [1.25, 18.75, -88.75], max: [21.25, 21.25, -78.75], dir: [-0.4, 1.5, 0.9] } }, { top: 16.25, label: 'Living', floor: 13.75 }, { top: 11.25, label: 'Machinery', floor: 6.25 },
  ],
  rooms: [
    room('Medical bay', [8.75, 18.75, -86.25], [13.75, 21.25, -81.25], [-0.4, 1.5, 0.9], { min: [6.25, 18.75, -86.25], max: [16.25, 21.25, -81.25] }),
    room('Gas and engine deck', [-11.25, 21.25, -36.25], [11.25, 26.25, -23.75], [0.4, 1.3, 0.9]),
    room('Washroom', [-6.25, 13.75, -43.75], [-3.75, 16.25, -38.75], [0.9, 1.6, 0.3]),
    room('Bridge', [-8.75, 13.75, -86.25], [8.75, 16.25, -81.25], [0.2, 1.2, 0.9]),
    room('Long lounge', [-3.75, 13.75, -78.75], [3.75, 16.25, -51.25], [0.9, 1.4, 0.3]),
    room('Crew quarters', [-3.75, 13.75, -46.25], [6.25, 16.25, -38.75], [0.3, 1.4, 0.8]),
    room('Reactor room', [-11.25, 6.25, -46.25], [11.25, 11.25, -36.25], [0.3, 1.6, 0.8]),
    room('Production hall', [-11.25, 6.25, -36.25], [11.25, 11.25, -26.25], [0.3, 1.4, 0.8]),
  ],
};
export const ROOM_TEXT = {
  'Medical bay': 'Medical bay: the medical room, up the stairs from the bridge.',
  'Gas and engine deck': 'Gas and engine deck: O2/H2 generators and hydrogen engines, next to the cargo and hydrogen tanks.',
  Bridge: 'Bridge: the cockpit and two control stations right behind the drills, with four cryo beds and a refill station.',
  'Long lounge': 'Long lounge: couches along the windows of the corridor that joins the bridge to the rear of the ship.',
  'Crew quarters': 'Crew quarters: a kitchen, desk, bookshelves and an aquarium, between the two docking ports.',
  Washroom: 'Washroom: an open bathroom and a shower, side by side next to the crew quarters.',
  'Reactor room': 'Reactor room: two large reactors, one on each side.',
  'Production hall': 'Production hall: two refineries and four assemblers with their upgrade modules.',
};
