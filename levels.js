// cols and rows: size of town. police: when each car turns up, in seconds.
// reach: how many roads away the next drop may be.
export const levels = [
  { name: 'Corner shop', cols: 3, rows: 2, seed: 24, missing: 0, traffic: 10, drops: 2, reach: [3, 5], police: [9], cash: 900, leak: 6 },
  { name: 'Post office', cols: 3, rows: 3, seed: 14, missing: 1, traffic: 16, drops: 3, reach: [3, 5], police: [7], cash: 4000, leak: 25 },
  { name: 'Jeweller', cols: 4, rows: 3, seed: 31, missing: 2, traffic: 24, drops: 3, reach: [3, 6], police: [7, 22], cash: 18000, leak: 110 },
  { name: 'Casino', cols: 4, rows: 3, seed: 40, missing: 2, traffic: 28, drops: 4, reach: [4, 6], police: [6, 14], cash: 60000, leak: 320 },
  { name: 'Museum', cols: 5, rows: 3, seed: 19, missing: 3, traffic: 36, drops: 4, reach: [4, 7], police: [6, 12, 30], cash: 150000, leak: 800 },
  { name: 'Central bank', cols: 5, rows: 4, seed: 10, missing: 4, traffic: 48, drops: 5, reach: [4, 8], police: [6, 10, 20, 40], cash: 1000000, leak: 4500 },
];
