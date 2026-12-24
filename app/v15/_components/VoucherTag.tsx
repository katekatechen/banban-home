// 電子票券的分類標籤，用來跟會寄到家的實體商品分開。
//
// 標籤只是宣告，真正讓人相信的是流程：結帳頁沒有運費列、不問地址、付完直接
// 進我的票券。標籤的任務是在「還沒點進去之前」就先講清楚這不是會寄的東西。
//
// 形狀照 LINE 禮物：固定出現在標題正上方，對話卡跟細節頁都是同一個，
// 不壓在商品圖上。壓在圖上要為深淺底各做一套，位置也會跟著圖的構圖跑。

// 文字用深灰：顏色留給 emoji 自己講，字只要讀得清楚就好
const TAG_TEXT = "#4b5563";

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

// 橫向商品卡（兌換頁那種方圖卡）用的版本：貼在圖的左下角，
// 跟右下角的加入購物車按鈕分站兩邊。
//
// 這裡不放在標題上方，是因為那一排卡片是並排的：有標籤的那張會被推高，
// 整排的價格就對不齊；而替每張卡都預留一行，又會讓沒有票券的卡多出一塊
// 莫名其妙的空白。壓在圖上不佔文字的位置，兩個問題都不會發生。
// 底是半透明的深色加白字，不是實心色塊：商品照多半偏亮，深底在亮圖上
// 一定跳得出來，白字的對比也不會被底圖的顏色影響。
export function VoucherTagOnImage() {
  return (
    <span
      className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-[6px] bg-[rgba(12,14,17,0.5)] px-1.5 py-1 text-[13px] font-medium leading-[16px] text-white"
    >
      <TicketIcon size={14} />
      電子票券
    </span>
  );
}

// 標題上方的一行小標。做法照 LINE 禮物：沒有底色、沒有外框，icon 加一行字。
// 不做成膠囊是故意的，有底色有外框就會像可以點的 chip，但這只是分類，不是按鈕。
// 字是深灰不是紅：紅在這套介面裡是品牌色，給真正要被點的東西用，
// 一個分類標籤佔著紅色會把視線從標題跟價格搶走。
export default function VoucherTag() {
  return (
    <span
      className="inline-flex w-fit items-center gap-1 text-[13px] font-medium leading-[18px]"
      style={{ color: TAG_TEXT }}
    >
      <TicketIcon size={15} />
      電子票券
    </span>
  );
}
