import type { RecCard } from "./chat-storage";
import {
  RECOMMENDED_PRODUCTS,
  TRENDING_PRODUCTS,
  WINE_PICKS,
} from "./mock-data";
import { VOUCHERS, voucherCard } from "./vouchers";

// 延伸商品：商品細節頁最底下那一區，看完一個還有下一個。
//
// 細節頁本來是條死路：看完只有買或關掉兩條，兩條都是結束。
// 可是人在逛的時候，看完一樣東西的下一個動作通常是看下一樣，
// 不是做決定。所以這裡把鄰居端出來，讓人可以一直往下走。
//
// 這跟對話裡要收斂並不衝突：對話是我在建議，一次講一個；
// 細節頁是人自己選擇要看深了，這時候給他路走才對。

// 全站商品攤平成同一份清單。票券也在裡面：
// 票券在畫面上就是一件商品，逛的時候沒有理由把它們分開
const ALL_PRODUCTS: RecCard[] = [
  ...WINE_PICKS.map((p) => ({
    id: p.id,
    name: p.name,
    subtitle: p.subtitle,
    price: p.price,
    image: p.image,
  })),
  ...[...TRENDING_PRODUCTS, ...RECOMMENDED_PRODUCTS].map((p) => ({
    id: p.id,
    name: p.name,
    subtitle: p.subtitle,
    price: p.price,
    image: "image" in p ? p.image : undefined,
  })),
  ...VOUCHERS.map(voucherCard),
];

// 同 id 只留一份：同一件商品在熱門跟推薦裡各出現一次是常有的事
const UNIQUE = ALL_PRODUCTS.filter(
  (c, i) => ALL_PRODUCTS.findIndex((o) => o.id === c.id) === i,
);

// 價格相近的排前面：逛到的下一個東西跟手上這個差太多，
// 看起來就不像「還有這些」，像被推銷另一攤
export function relatedCards(
  card: RecCard,
  // 已經看過的：排到後面去，但不整個拿掉。
  // 全部排除的話逛久了就會沒東西，而逛不該有盡頭
  seen: string[] = [],
  limit = 6,
): RecCard[] {
  return UNIQUE.filter((c) => c.id !== card.id)
    .map((c) => ({
      card: c,
      score:
        Math.abs(c.price - card.price) + (seen.includes(c.id) ? 100000 : 0),
    }))
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((x) => x.card);
}
