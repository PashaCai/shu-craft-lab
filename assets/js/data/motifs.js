// 戗金纹样稿（美术负责人维护）。每个纹样是一段可以沿器身环绕重复的「带饰」单元。
// 单元坐标：u ∈ [0, MOTIF_ASPECT)，沿带走向；v ∈ [-.5, .5]，跨带高度，+v 朝器物上方。
// 线条可以略微越出单元左右边界，取距离时请同时计算左右相邻单元，环绕一周无缝。
// v = ±.5 是上下两道边线（BORDER），所有纹样共用。

export const MOTIF_ASPECT = 1.6;
export const BORDER = .5;

const TAU = Math.PI * 2;

function spiral(cx, cy, r0, start, turns, dir, steps = 64) {
  const points = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const r = r0 * (1 - .74 * t);
    const a = start + dir * TAU * turns * t;
    points.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return points;
}

function bezier(p0, p1, p2, p3, steps = 24) {
  const points = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps, s = 1 - t;
    points.push([0, 1].map(c => s * s * s * p0[c] + 3 * s * s * t * p1[c] + 3 * s * t * t * p2[c] + t * t * t * p3[c]));
  }
  return points;
}

function leaf(base, tip, width, steps = 16) {
  const dx = tip[0] - base[0], dy = tip[1] - base[1];
  const length = Math.hypot(dx, dy), nx = -dy / length, ny = dx / length;
  const side = sign => Array.from({ length: steps + 1 }, (_, k) => {
    const t = k / steps, bulge = sign * width * Math.sin(Math.PI * t) * (1 - .35 * t);
    return [base[0] + dx * t + nx * bulge, base[1] + dy * t + ny * bulge];
  });
  return [side(1), side(-1)];
}

// Glide reflection by half a cell: the second half of an alternating border.
const glide = line => line.map(([u, v]) => [u + MOTIF_ASPECT / 2, -v]);
// Point reflection through the cell centre: the second scroll of an S.
const turn = line => line.map(([u, v]) => [MOTIF_ASPECT - u, -v]);

function cloud() {
  // 卷云：两枚相向卷入的云头由一道 S 形云脚相连，旋转对称。
  const head = spiral(.4, -.06, .22, Math.PI / 2, 1.4, 1, 72);
  const foot = bezier([.4, .16], [.68, .16], [.92, -.16], [1.2, -.16]);
  return [head, foot, turn(head)];
}

function fret() {
  // 回纹：一笔连续的方折回旋，网格步长相等，首尾与相邻单元的竖线相接。
  const grid = [[0, 10], [0, 0], [8, 0], [8, 6], [4, 6], [4, 4], [6, 4], [6, 2], [2, 2], [2, 8], [10, 8]];
  return [grid.map(([x, y]) => [x * .16, .36 - y * .072])];
}

function vine() {
  // 缠枝：一条起伏的主藤，峰顶向前抽出卷须，谷底再抽一枝，叶片垂在另一侧。
  const stem = Array.from({ length: 49 }, (_, k) => {
    const u = k / 48 * MOTIF_ASPECT;
    return [u, .16 * Math.sin(TAU * u / MOTIF_ASPECT)];
  });
  const branch = bezier([.36, .158], [.46, .16], [.56, .15], [.56, .24], 14);
  const curl = spiral(.7, .24, .14, Math.PI, 1.3, -1, 56);
  const [leafA, leafB] = leaf([.47, .14], [.64, -.08], .05);
  const upper = [branch, curl, leafA, leafB];
  return [stem, ...upper, ...upper.map(glide)];
}

export const MOTIFS = {
  yun: cloud,
  hui: fret,
  chanzhi: vine
};

// Returns the polylines of one cell, borders included, in cell units.
export function motifCell(id) {
  const make = MOTIFS[id];
  if (!make) return [];
  return [[[-.05, BORDER], [MOTIF_ASPECT + .05, BORDER]], [[-.05, -BORDER], [MOTIF_ASPECT + .05, -BORDER]], ...make()];
}
