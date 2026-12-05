// The KAIT logo as a pixel font drawn with half blocks into a Raster.

const GLYPHS: Record<string, string[]> = {
  K: ['X...X', 'X..X.', 'X.X..', 'XX...', 'X.X..', 'X..X.', 'X...X'],
  A: ['.XXX.', 'X...X', 'X...X', 'XXXXX', 'X...X', 'X...X', 'X...X'],
  I: ['XXXXX', '..X..', '..X..', '..X..', '..X..', '..X..', 'XXXXX'],
  T: ['XXXXX', '..X..', '..X..', '..X..', '..X..', '..X..', '..X..'],
}

/** Letter colors per pixel row, bright at the top to deep red at the foot. */
const ROW_COLORS = [0xff5a4a, 0xff3b30, 0xf0262b, 0xd81e28, 0xb8141f, 0x9a0f1a, 0x7c0b15, 0x5e0911]
const SHADOW = 0x2e070b
const DEFAULT = 0x01000000

const UPPER = 0x2580 // ▀
const LOWER = 0x2584 // ▄
const FULL = 0x2588 // █
const SPACE = 0x20

export type Logo = { columns: number; rows: number; cells: string }

function encode(words: Uint32Array): string {
  const bytes = new Uint8Array(words.buffer)
  const withB64 = bytes as Uint8Array & { toBase64?: () => string }
  if (typeof withB64.toBase64 === 'function') return withB64.toBase64()
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin)
}

/** 0 empty, 1 letter, 2 shadow; text in capitals of GLYPHS only. */
function pixels(text: string): number[][] {
  const h = 7
  const gap = 2
  const letters = [...text].map(ch => GLYPHS[ch] ?? GLYPHS.I!)
  const width = letters.length * 5 + (letters.length - 1) * gap + 1
  const grid: number[][] = Array.from({ length: h + 1 }, () => new Array<number>(width).fill(0))
  letters.forEach((g, li) => {
    const x0 = li * (5 + gap)
    for (let y = 0; y < h; y++) for (let x = 0; x < 5; x++) if (g[y]![x] === 'X') grid[y]![x0 + x] = 1
  })
  // a drop shadow one pixel down and right
  for (let y = h - 1; y >= 0; y--) {
    for (let x = width - 2; x >= 0; x--) {
      if (grid[y]![x] === 1 && grid[y + 1]![x + 1] === 0) grid[y + 1]![x + 1] = 2
    }
  }
  return grid
}

export function makeLogo(text = 'KAIT'): Logo {
  const grid = pixels(text)
  const pxRows = grid.length
  const columns = grid[0]!.length
  const rows = Math.ceil(pxRows / 2)
  const words = new Uint32Array(columns * rows * 3)
  const colorOf = (kind: number, y: number) => (kind === 1 ? ROW_COLORS[Math.min(y, ROW_COLORS.length - 1)]! : SHADOW)
  for (let r = 0; r < rows; r++) {
    for (let x = 0; x < columns; x++) {
      const top = grid[2 * r]?.[x] ?? 0
      const bottom = grid[2 * r + 1]?.[x] ?? 0
      let cp = SPACE
      let fg = DEFAULT
      let bg = DEFAULT
      if (top !== 0 && bottom !== 0) {
        cp = UPPER
        fg = colorOf(top, 2 * r)
        bg = colorOf(bottom, 2 * r + 1)
        if (fg === bg) cp = FULL
      } else if (top !== 0) {
        cp = UPPER
        fg = colorOf(top, 2 * r)
      } else if (bottom !== 0) {
        cp = LOWER
        fg = colorOf(bottom, 2 * r + 1)
      }
      const i = (r * columns + x) * 3
      words[i] = cp
      words[i + 1] = fg
      words[i + 2] = bg
    }
  }
  return { columns, rows, cells: encode(words) }
}
