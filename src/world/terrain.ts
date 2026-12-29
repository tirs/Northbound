import { lakeHeight as height } from '../game/expedition'
export function makeTerrain() {
  const data: number[] = []
  const grid: number[] = []
  for (let x = -105; x < 105; x += Math.abs(x) > 40 ? 3 : 1) grid.push(x)
  const vertex = (x: number, z: number) => {
    const nx = height(x - 0.5, z) - height(x + 0.5, z),
      nz = height(x, z - 0.5) - height(x, z + 0.5)
    data.push(x, height(x, z), z, nx, 1, nz, 1, 1, 1)
  }
  for (let j = 0; j < grid.length - 1; j++) {
    for (let i = 0; i < grid.length - 1; i++) {
      const x = grid[i],
        y = grid[i + 1],
        z = grid[j] - 42,
        w = grid[j + 1] - 42
      vertex(x, z)
      vertex(x, w)
      vertex(y, z)
      vertex(x, w)
      vertex(y, w)
      vertex(y, z)
    }
  }
  return new Float32Array(data)
}
