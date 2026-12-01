// 訂單詳情上的 QR。
//
// 這是「長得像 QR」的圖樣，不是真的 QR：三個角的定位點、時序線、模組密度
// 都照 QR 的樣子畫，掃出來不會有東西。prototype 要看的是版面跟掃碼的動線，
// 真的要能掃再換成會編碼的函式庫。
//
// 圖樣由兌換碼算出來，同一組碼每次畫出來都一樣，截圖比對才不會每次都不同。

const N = 25;

// 字串 → 一串可重現的亂數
function seeded(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 1000) / 1000;
  };
}

// 三個角的定位點：7×7 的外框、中間 3×3 的實心
const inFinder = (x: number, y: number) => {
  const zones = [
    [0, 0],
    [N - 7, 0],
    [0, N - 7],
  ];
  return zones.some(([zx, zy]) => x >= zx && x < zx + 7 && y >= zy && y < zy + 7);
};
const finderOn = (x: number, y: number) => {
  const zones = [
    [0, 0],
    [N - 7, 0],
    [0, N - 7],
  ];
  for (const [zx, zy] of zones) {
    if (x < zx || x >= zx + 7 || y < zy || y >= zy + 7) continue;
    const dx = x - zx;
    const dy = y - zy;
    const ring = dx === 0 || dx === 6 || dy === 0 || dy === 6;
    const core = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
    return ring || core;
  }
  return false;
};
// 定位點旁邊留一圈空白，不然會糊成一塊
const inQuiet = (x: number, y: number) => {
  const zones = [
    [0, 0],
    [N - 8, 0],
    [0, N - 8],
  ];
  return zones.some(
    ([zx, zy]) => x >= zx - 1 && x <= zx + 8 && y >= zy - 1 && y <= zy + 8,
  );
};

export default function QrCode({
  value,
  size = 200,
}: {
  value: string;
  size?: number;
}) {
  const rand = seeded(value);
  const cells: { x: number; y: number }[] = [];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (inFinder(x, y)) {
        if (finderOn(x, y)) cells.push({ x, y });
        continue;
      }
      if (inQuiet(x, y)) continue;
      // 時序線：第 6 行與第 6 列黑白相間
      if (x === 6 || y === 6) {
        if ((x + y) % 2 === 0) cells.push({ x, y });
        continue;
      }
      if (rand() > 0.52) cells.push({ x, y });
    }
  }

  return (
    <svg
      viewBox={`0 0 ${N} ${N}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`兌換碼 ${value} 的 QR`}
    >
      <rect width={N} height={N} fill="#ffffff" />
      {cells.map((c) => (
        <rect
          key={`${c.x}-${c.y}`}
          x={c.x}
          y={c.y}
          width={1}
          height={1}
          fill="#101828"
        />
      ))}
    </svg>
  );
}
