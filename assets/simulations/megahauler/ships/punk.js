// The cockpit faces grid −Y with −Z up. In the viewer that becomes [x, −z, y] metres.
export const CAPTION = 'Punk Carrier';
export const FILL = 0.99;
export const PIPES = ['conveyors_shared'];
export const NODE_NAMES = new Set([
  'hull', 'glass', 'defences', 'batteries', 'power', 'storage', 'production',
  'gas', 'health', 'docking', 'thrusters', 'furniture', 'other', ...PIPES,
]);
export const SYSTEMS = [
  { id: 'all', label: 'Whole ship', text: 'The long deck ahead of the bridge has four docking ports. Look underneath for a fifth, or open the rooms to explore the carrier.' },
  { id: 'docking', label: 'Docking', nodes: ['docking', ...PIPES], links: ['storage'], text: 'All five connectors share the same conveyor network. Follow the pipes from the flight deck back to the cargo containers and tanks in orange.' },
  { id: 'thrust', label: 'Thrusters', nodes: ['thrusters', ...PIPES], links: ['storage'], text: 'Ten flat atmospheric thrusters lift the carrier. The 37 hydrogen thrusters provide thrust in all six directions, even in space.' },
  { id: 'power', label: 'Power', nodes: ['power', 'batteries'], text: 'Six solar panels sit above the crew decks. Four hydrogen engines and 35 batteries supply power below.' },
  { id: 'storage', label: 'Storage', nodes: ['storage', ...PIPES], links: ['docking', 'production', 'gas'], text: 'A large cargo container and 41 small ones share the pipes with six gas tanks. Orange marks the docks, production equipment and gas generators.' },
  { id: 'production', label: 'Production', nodes: ['production', ...PIPES], links: ['storage'], text: 'Two assemblers sit alongside a refinery. The eight yield modules cover the outside of this compact group.' },
  { id: 'air', label: 'Life support', nodes: ['gas', 'health', ...PIPES], links: ['storage'], text: 'Ten generators turn ice into oxygen and hydrogen. The green dot marks the ship’s single air vent, near the bunks.' },
  { id: 'defence', label: 'Defence', nodes: ['defences'], text: 'Eight interior turrets sit in pairs. None has a conveyor connection to the cargo containers.' },
  { id: 'hub', label: 'Rooms', text: 'Choose a deck, then a room. The two cockpits face the long flight deck. Left and right follow the pilot’s view.' },
];
export const VENTS = [[-7.5, 0, -2.5]];

const room = (name, min, max, dir) => ({ name, min, max, dir });
export const INSIDE = {
  open: 'Rooms: look inside', without: ['thrusters', 'defences'],
  min: [-13.75, -8.75, -43.75], max: [13.75, 13.75, 33.75],
  shell: {
    nodes: ['hull', 'glass'], keep: /Railing|Catwalk|Stairs|Door/, also: /Light|Neon/,
    low: { blocks: /Inset/, level: 'Lower', cut: -1.85 },
    inside: [], tall: [], outside: [],
  },
  decks: [
    { label: 'Upper', floor: 3.75, top: 6.25, look: { min: [-8.75, 3.75, -36.25], max: [8.75, 6.25, 28.75], dir: [1, 1.6, 0.46] } },
    { label: 'Main', floor: -1.25, top: 1.25, look: { min: [-11.25, -1.25, -36.25], max: [11.25, 1.25, 3.75], dir: [0.5, 1, 0.4] } },
    { label: 'Lower', floor: -3.75, top: -1.25, look: { min: [-8.75, -3.75, -43.75], max: [8.75, -1.25, -1.25], dir: [0.6, 1, 0.3] } },
  ],
  rooms: [
    room('Upper lounge', [-8.75, 3.75, -36.25], [8.75, 6.25, -28.75], [0.15, 1.45, 0.85]),
    room('Bridge walkway', [-3.75, 3.75, -28.75], [3.75, 6.25, -8.75], [0.95, 1.45, 0.3]),
    room('Aft catwalks', [-3.75, 3.75, -1.25], [3.75, 6.25, 28.75], [1, 1.5, 0.35]),
    room('Bridge', [-3.75, -1.25, -18.75], [3.75, 1.25, -11.25], [0.65, 1.45, 0.55]),
    room('Console lounge', [-3.75, -1.25, -26.25], [3.75, 1.25, -21.25], [0.45, 1.45, 0.9]),
    room('Kitchen and desks', [-11.25, -1.25, -36.25], [-6.25, 1.25, -23.75], [0.85, 1.45, 0.3]),
    room('Snack counter', [6.25, -1.25, -36.25], [11.25, 1.25, -26.25], [-0.85, 1.45, 0.3]),
    room('Production bay', [-3.75, -1.25, -6.25], [3.75, 1.25, 3.75], [0.7, 1.55, 0.45]),
    room('Medical bay', [1.25, -3.75, -41.25], [8.75, -1.25, -31.25], [-0.7, 1.45, 0.5]),
    room('Aquarium lounge', [-6.25, -3.75, -41.25], [1.25, -1.25, -36.25], [0.35, 1.6, 0.8]),
    room('Study', [-3.75, -3.75, -36.25], [3.75, -1.25, -28.75], [-0.4, 1.6, -0.7]),
    room('Left bunks', [-8.75, -3.75, -11.25], [-3.75, -1.25, -3.75], [0.4, 1.7, -0.8]),
    room('Right bunks', [3.75, -3.75, -11.25], [8.75, -1.25, -3.75], [-0.4, 1.7, -0.8]),
  ],
};
export const ROOM_TEXT = {
  'Upper lounge': 'Two pairs of couches face the railing, with a cash machine behind each pair.',
  'Bridge walkway': 'Two strips of catwalk run past a glass panel directly above the tandem cockpits.',
  'Aft catwalks': 'The walkways run along both sides of the cargo boxes above the hydrogen tanks and meet near the rear door.',
  Bridge: 'One cockpit sits directly behind the other. Both face forward towards the four docking ports.',
  'Console lounge': 'Five couch sections surround a console, with stairs on both sides.',
  'Kitchen and desks': 'A kitchen and a row of four desks line the left side of the ship.',
  'Snack counter': 'Across from the desks, two curved counter sections sit beside a food dispenser and a vending machine.',
  'Production bay': 'The two assemblers sit on the left of the refinery. The jump drive is immediately ahead of them.',
  'Medical bay': 'The medical room sits between the lockers and a suit refill station on the lower deck.',
  'Aquarium lounge': 'A pair of couches faces an aquarium and an entertainment corner beside the medical bay.',
  Study: 'A desk with two corner sections sits in front of a bookshelf at the foot of the stairs.',
  'Left bunks': 'Two beds fit into the walls on the left side of the jump drive.',
  'Right bunks': 'Two beds mirror the sleeping area on the other side of the jump drive.',
};
