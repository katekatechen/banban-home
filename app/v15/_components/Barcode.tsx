// 票券憑證上的一維條碼。
//
// 跟 QrCode 一樣，這是「長得像條碼」的圖樣，不是真的 Code 128：
// 起訖碼、粗細交錯、靜止區都照條碼的樣子畫，拿掃碼槍掃不會讀到東西。
// prototype 要看的是版面跟掃碼的動線，真的要能掃再換成會編碼的函式庫。
//
// 條線由序號算出來，同一組序號每次畫出來都一樣。

const QUIET = 10;
const H = 64;

export default function Barcode({
  value,
  width = 300,
}: {
  value: string;
  width?: number;
}) {
  const chars = value.replace(/\s/g, "").split("");
  // 每個字轉成四條粗細不同的線，前後各加一組起訖碼
  const widths: number[] = [2, 1, 2];
  chars.forEach((c) => {
    const n = c.charCodeAt(0);
    widths.push(1 + (n % 3), 1 + ((n >> 2) % 3), 1 + ((n >> 4) % 2), 1);
  });
  widths.push(2, 1, 2);

  const unit = (width - QUIET * 2) / widths.reduce((a, b) => a + b, 0);
  let x = QUIET;
  const bars: { x: number; w: number }[] = [];
  widths.forEach((w, i) => {
    // 單數是空白、雙數是黑線，交錯畫
    if (i % 2 === 0) bars.push({ x, w: w * unit });
    x += w * unit;
  });

  return (
    <svg
      viewBox={`0 0 ${width} ${H}`}
      width={width}
      height={H}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`憑證序號 ${value} 的條碼`}
    >
      <rect width={width} height={H} fill="#ffffff" />
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={H} fill="#101828" />
      ))}
    </svg>
  );
}
