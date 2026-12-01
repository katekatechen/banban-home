// 電子票券的分類標籤，用來跟會寄到家的實體商品分開。
//
// 標籤只是宣告，真正讓人相信的是流程：結帳頁沒有運費列、不問地址、付完直接
// 進我的票券。標籤的任務是在「還沒點進去之前」就先講清楚這不是會寄的東西。
//
// 形狀照 LINE 禮物：固定出現在標題正上方，對話卡跟細節頁都是同一個，
// 不壓在商品圖上。壓在圖上要為深淺底各做一套，位置也會跟著圖的構圖跑。

// 文字跟著 icon 的紅走，取自 🎟️ 在 Apple 字體上的票身顏色
const TICKET_RED = "#e8453c";

// 票券 emoji：各平台長得不一樣，顏色也不受我們控制，但辨識度比線稿 icon 高，
// 而且不用再為淺底深底各畫一次
function TicketIcon({ size = 14 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="shrink-0 leading-none"
      style={{ fontSize: size }}
    >
      🎟️
    </span>
  );
}

// 標題上方的一行小標。做法照 LINE 禮物：沒有底色、沒有外框，
// icon 加一行彩色字，顏色跟 icon 同一個紅。不做成膠囊是故意的，
// 有底色有外框就會像可以點的 chip，但這只是分類，不是按鈕。
export default function VoucherTag() {
  return (
    <span
      className="inline-flex w-fit items-center gap-1 text-[13px] font-medium leading-[18px]"
      style={{ color: TICKET_RED }}
    >
      <TicketIcon size={15} />
      電子票券
    </span>
  );
}
