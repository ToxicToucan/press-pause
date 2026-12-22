const palettes = [
  { sky: '#3D3462', glow: '#B8AFF5', near: '#1D1830', far: '#2C2549' },
  { sky: '#2C4741', glow: '#A9D0BA', near: '#14211E', far: '#1F342F' },
  { sky: '#54402E', glow: '#E2BE82', near: '#241A14', far: '#3A2B20' },
  { sky: '#2B3F5C', glow: '#A9C6EE', near: '#131D2B', far: '#1E2D43' },
  { sky: '#553042', glow: '#EDB0C0', near: '#26141D', far: '#3B212E' },
] as const;

const scenes = ['hills', 'door', 'tower', 'sea'] as const;

/** The same game always gets the same picture, on any phone. */
export function coverStyle(gameId: string) {
  let hash = 2166136261;
  for (let i = 0; i < gameId.length; i++) {
    hash = Math.imul(hash ^ gameId.charCodeAt(i), 16777619) >>> 0;
  }
  return {
    palette: palettes[hash % palettes.length],
    scene: scenes[Math.floor(hash / palettes.length) % scenes.length],
    moonX: 24 + (Math.floor(hash / 64) % 52),
  };
}

export type CoverScene = (typeof scenes)[number];
