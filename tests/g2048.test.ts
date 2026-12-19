import { describe, it, expect } from 'vitest';
import { move, spawn, canMove, emptyBoard, type Board, type Tile } from '../src/games/g2048/logic';

function fromRows(rows: number[][]): Board {
  const tiles: Tile[] = [];
  let id = 1;
  rows.forEach((row, r) => row.forEach((v, c) => v && tiles.push({ id: id++, v, r, c })));
  return { size: rows.length, tiles, score: 0, nextId: id };
}
function toRows(b: Board): number[][] {
  const g = Array.from({ length: b.size }, () => Array(b.size).fill(0));
  for (const t of b.tiles) g[t.r][t.c] = t.v;
  return g;
}

describe('2048', () => {
  it('slides and merges left once per pair', () => {
    const r = move(fromRows([[2, 2, 2, 2], [4, 0, 4, 8], [2, 0, 0, 2], [0, 0, 0, 0]]), 'left');
    expect(toRows(r.board)).toEqual([[4, 4, 0, 0], [8, 8, 0, 0], [4, 0, 0, 0], [0, 0, 0, 0]]);
    expect(r.gained).toBe(4 + 4 + 8 + 4);
    expect(r.moved).toBe(true);
  });
  it('merges toward the move direction', () => {
    expect(toRows(move(fromRows([[2, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'right').board)[0]).toEqual([0, 0, 2, 4]);
    expect(toRows(move(fromRows([[2, 0, 0, 0], [2, 0, 0, 0], [4, 0, 0, 0], [4, 0, 0, 0]]), 'down').board).map((r) => r[0])).toEqual([0, 0, 4, 8]);
  });
  it('does not chain merges (4,4,8 → 8,8)', () => {
    expect(toRows(move(fromRows([[4, 4, 8, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left').board)[0]).toEqual([8, 8, 0, 0]);
  });
  it('reports no movement when blocked', () => {
    expect(move(fromRows([[2, 4, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left').moved).toBe(false);
  });
  it('detects game over', () => {
    expect(canMove(fromRows([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]))).toBe(false);
    expect(canMove(fromRows([[2, 2, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]))).toBe(true);
  });
  it('spawns into empty cells only', () => {
    let b = emptyBoard(3);
    for (let i = 0; i < 9; i++) b = spawn(b).board;
    expect(b.tiles.length).toBe(9);
    expect(spawn(b).tile).toBeNull();
  });
});
