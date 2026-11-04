/** Original fictional road circuits. No official F1 circuits or trademarks. */
export const CIRCUITS = Object.freeze([
  {
    id: 'apex',
    name: 'APEX CIRCUIT',
    region: 'WOODLAND GRAND PRIX',
    description: 'Technical woodland loop with sweeping esses, fast exits, and a tight final sector.',
    landscape: 'woodland',
    sky: '#91b4d1', fog: '#a6bfd1', ground: '#b9d5b0', runoff: '#5b676a',
    trees: 164, hill: ['#50745e', '#5a7c65'],
    points: [
      [-245, -70], [-220, -140], [-155, -176], [-70, -164],
      [18, -168], [115, -179], [215, -137], [255, -73],
      [260, 3], [196, 47], [166, 109], [92, 148],
      [7, 141], [-66, 113], [-127, 153], [-208, 144],
      [-270, 86], [-286, -2]
    ]
  },
  {
    id: 'harbor',
    name: 'HARBOR SPRINT',
    region: 'COASTAL GRAND PRIX',
    description: 'Fast shoreline straights, harbor views, and a switchback before the final run.',
    landscape: 'coastal',
    sky: '#83c0de', fog: '#aad8df', ground: '#9ebba2', runoff: '#627c81',
    trees: 110, hill: ['#547f70', '#70968b'],
    points: [
      [-310, -65], [-264, -132], [-153, -145], [-43, -142],
      [72, -144], [190, -126], [289, -73], [319, 8],
      [280, 87], [182, 126], [98, 111], [30, 70],
      [-66, 76], [-128, 160], [-249, 177], [-329, 113],
      [-355, 23]
    ]
  },
  {
    id: 'canyon',
    name: 'CANYON CREST',
    region: 'DESERT GRAND PRIX',
    description: 'Dusty high-speed bends, challenging elevation illusion, and rocky desert scenery.',
    landscape: 'desert',
    sky: '#d0b1a0', fog: '#dcbca2', ground: '#c6a27e', runoff: '#987963',
    trees: 20, hill: ['#b27b5c', '#9e6e57'],
    points: [
      [-277, -85], [-244, -157], [-151, -209], [-40, -189],
      [22, -136], [123, -147], [205, -84], [300, -71],
      [345, 17], [304, 117], [206, 168], [96, 135],
      [16, 200], [-93, 184], [-153, 115], [-225, 120],
      [-313, 57]
    ]
  },
  {
    id: 'alpine',
    name: 'ALPINE RIDGE',
    region: 'MOUNTAIN GRAND PRIX',
    description: 'Mountain-ringed racing with rhythm corners and hard braking at sweeping hairpins.',
    landscape: 'alpine',
    sky: '#94b9d5', fog: '#b7cbd9', ground: '#9dbaa6', runoff: '#657c7b',
    trees: 130, hill: ['#738c85', '#627d7f'],
    points: [
      [-255, -65], [-214, -146], [-98, -173], [3, -167],
      [100, -202], [211, -175], [269, -110], [281, -7],
      [231, 66], [161, 114], [89, 97], [45, 166],
      [-55, 196], [-160, 163], [-240, 154], [-301, 80],
      [-310, -4]
    ]
  }
]);

export const DEFAULT_CIRCUIT_ID = 'apex';

export function getCircuit(id = DEFAULT_CIRCUIT_ID) {
  return CIRCUITS.find(circuit => circuit.id === id) || CIRCUITS[0];
}

/** Equal progress markers divide a circuit into three sectors. */
export const SECTOR_FRACTIONS = Object.freeze([0, 1 / 3, 2 / 3]);

export function circuitBounds(points) {
  if (!Array.isArray(points) || points.length < 3) throw new TypeError('A circuit needs at least three points');
  return {
    minX: Math.min(...points.map(p => p[0])),
    maxX: Math.max(...points.map(p => p[0])),
    minZ: Math.min(...points.map(p => p[1])),
    maxZ: Math.max(...points.map(p => p[1]))
  };
}
