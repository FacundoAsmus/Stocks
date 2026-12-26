// A continuous "temperature" image of the market. Every stock is a heat source
// the size of its treemap tile, and the finished field is blurred so rising and
// falling stocks melt into each other instead of meeting at an edge.

export type HeatSource = { x: number; y: number; width: number; height: number; heat: number };
export type HeatGrid = { values: Float32Array; columns: number; rows: number; cell: number };

// Heat runs from -1 (falling 2% or more) to 1 (rising 2% or more).
const COLOR_STOPS: Array<[number, [number, number, number]]> = [
  [-1, [255, 58, 31]],
  [-0.6, [244, 96, 42]],
  [-0.3, [240, 140, 44]],
  [0, [236, 198, 60]],
  [0.3, [176, 208, 62]],
  [0.6, [85, 191, 71]],
  [1, [18, 173, 74]],
];

const PALETTE_STEPS = 512;
const PALETTE = new Uint8ClampedArray((PALETTE_STEPS + 1) * 3);
for (let index = 0; index <= PALETTE_STEPS; index += 1) {
  const heat = (index / PALETTE_STEPS) * 2 - 1;
  let stop = 0;
  while (stop < COLOR_STOPS.length - 2 && heat > COLOR_STOPS[stop + 1][0]) stop += 1;
  const [fromHeat, from] = COLOR_STOPS[stop];
  const [toHeat, to] = COLOR_STOPS[stop + 1];
  const progress = (heat - fromHeat) / (toHeat - fromHeat);
  for (let channel = 0; channel < 3; channel += 1) {
    PALETTE[index * 3 + channel] = from[channel] + (to[channel] - from[channel]) * progress;
  }
}

function paletteOffset(heat: number) {
  return Math.round(((Math.max(-1, Math.min(1, heat)) + 1) / 2) * PALETTE_STEPS) * 3;
}

export function heatForChange(changePercent: number | null) {
  const change = changePercent ?? 0;
  // The curve spreads out ordinary moves of under 1%, which would all look yellow.
  return Math.sign(change) * Math.pow(Math.min(1, Math.abs(change) / 2), 0.75);
}

export function heatColor(heat: number) {
  const offset = paletteOffset(heat);
  return `rgb(${PALETTE[offset]} ${PALETTE[offset + 1]} ${PALETTE[offset + 2]})`;
}

export const HEAT_SCALE_GRADIENT = `linear-gradient(to right, ${COLOR_STOPS
  .map(([heat, [r, g, b]]) => `rgb(${r} ${g} ${b}) ${(heat + 1) * 50}%`)
  .join(", ")})`;

function hash(x: number, y: number) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function noise(x: number, y: number) {
  const column = Math.floor(x);
  const row = Math.floor(y);
  let fx = x - column;
  let fy = y - row;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const top = hash(column, row) * (1 - fx) + hash(column + 1, row) * fx;
  const bottom = hash(column, row + 1) * (1 - fx) + hash(column + 1, row + 1) * fx;
  return top * (1 - fy) + bottom * fy;
}

function blurLines(values: Float32Array, kernel: number[], length: number, lines: number, step: number, lineStep: number) {
  const output = new Float32Array(values.length);
  const reach = (kernel.length - 1) / 2;
  for (let line = 0; line < lines; line += 1) {
    for (let index = 0; index < length; index += 1) {
      let sum = 0;
      let total = 0;
      for (let offset = -reach; offset <= reach; offset += 1) {
        const at = index + offset;
        if (at < 0 || at >= length) continue;
        const weight = kernel[offset + reach];
        sum += values[line * lineStep + at * step] * weight;
        total += weight;
      }
      output[line * lineStep + index * step] = sum / total;
    }
  }
  return output;
}

/** `phase` slowly shifts the shapes, which is what makes the heat drift. */
export function buildHeatGrid(sources: HeatSource[], width: number, height: number, phase: number): HeatGrid {
  const small = width < 640;
  const cell = small ? 5 : 9;
  const warp = small ? 46 : 110;
  const frequency = 1 / (warp * 2.6);
  const columns = Math.ceil(width / cell) + 1;
  const rows = Math.ceil(height / cell) + 1;
  const values = new Float32Array(columns * rows);

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const px = column * cell;
      const py = row * cell;
      const nx = px * frequency;
      const ny = py * frequency;
      const x = px + (noise(nx + phase, ny) - 0.5) * warp + (noise(nx * 2.7, ny * 2.7 - phase) - 0.5) * warp * 0.4;
      const y = py + (noise(nx + 40, ny - phase) - 0.5) * warp + (noise(nx * 2.7 + phase, ny * 2.7 + 9) - 0.5) * warp * 0.4;
      let heat = 0;
      let total = 0;
      for (const source of sources) {
        const dx = Math.abs(x - source.x - source.width / 2) / (source.width / 2);
        const dy = Math.abs(y - source.y - source.height / 2) / (source.height / 2);
        if (dx > 3 || dy > 3) continue;
        const weight = Math.exp(-(Math.pow(dx, 2.3) + Math.pow(dy, 2.3)) * 0.95);
        heat += weight * source.heat;
        total += weight;
      }
      values[row * columns + column] = heat / Math.max(total, 0.004);
    }
  }

  const sigma = (Math.min(width, height) * 0.075) / cell;
  const reach = Math.ceil(sigma * 2.2);
  const kernel = Array.from({ length: reach * 2 + 1 }, (_, index) => Math.exp(-((index - reach) ** 2) / (2 * sigma * sigma)));
  const horizontal = blurLines(values, kernel, columns, rows, 1, columns);
  return { values: blurLines(horizontal, kernel, rows, columns, columns, 1), columns, rows, cell };
}

/** Both grids must have the same number of columns and rows. */
export function blendHeatGrids(from: HeatGrid, to: HeatGrid, progress: number): HeatGrid {
  const values = new Float32Array(to.values.length);
  for (let index = 0; index < values.length; index += 1) {
    values[index] = from.values[index] + (to.values[index] - from.values[index]) * progress;
  }
  return { ...to, values };
}

/** Paints one pixel per cell. The browser smooths it when the canvas is stretched. */
export function paintHeatGrid(canvas: HTMLCanvasElement, grid: HeatGrid) {
  const context = canvas.getContext("2d");
  if (!context) return;
  if (canvas.width !== grid.columns) canvas.width = grid.columns;
  if (canvas.height !== grid.rows) canvas.height = grid.rows;
  const image = context.createImageData(grid.columns, grid.rows);
  for (let index = 0; index < grid.values.length; index += 1) {
    const offset = paletteOffset(grid.values[index]);
    image.data[index * 4] = PALETTE[offset];
    image.data[index * 4 + 1] = PALETTE[offset + 1];
    image.data[index * 4 + 2] = PALETTE[offset + 2];
    image.data[index * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
}
