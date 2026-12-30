"use client";

import { useSyncExternalStore } from "react";
import type { CartItem } from "./chat-storage";
import { getVoucher, isVoucher, resolveExpiry } from "./vouchers";

// 訂單紀錄：結構照現行 App 的訂單紀錄與訂單詳情。
// 一筆訂單可以有多件商品，電子票券也是其中一種商品，只是多一組兌換碼。
//
// 放在模組層級的一個陣列，跟藏酒盒（_lib/blindbox.ts）同一套做法：
// prototype 不接後端，但結完帳切到帳號頁再進訂單，東西要還在。
// 重新整理就會回到預設的那幾筆，這樣沒關係。

export type OrderStatus =
  | "processing"
  // 已尋獲：後台幫忙找到貨、標記下單之後，前台就從處理中變成這個。
  // 它還在「進行中」那一組裡，只是把「有人動工了」講出來
  | "sourced"
  | "completed"
  | "cancelled"
  | "refunded"
  | "unavailable";

export type OrderItem = {
  id: string;
  name: string;
  image?: string;
  price: number;
  qty: number;
};

// 票券：一張一組序號、一個狀態。買兩張就是兩張票券，不是一張券上面兩個數字——
// 3TEZ 那邊一張票券一組憑證序號，核銷也是一張一張核
export type Ticket = {
  id: string;
  orderId: string;
  voucherId: string;
  // 憑證序號，給店員手動輸入或掃條碼用
  serial: string;
  // issuing：付款完成到 3TEZ 真的把票開出來之間的那一小段。
  // 通常幾秒，慢的時候久一點。這段期間票就該出現在列表上，
  // 讓人知道東西買到了，只是還不能開
  status: "issuing" | "unused" | "used";
  // 核銷時間。status 是 used 時一定有
  usedAt?: string;
  // 被退訂掉了。退訂的單位是「同一個商品還沒用掉的那一整組」，
  // 不會只退其中一張，所以同一筆訂單裡已經核銷的那幾張不受影響，
  // 旗標還是逐張標記。App 裡沒有自助退訂，這來自客服在後台操作的結果
  refunded?: boolean;
  // 這一張自己的到期日。3TEZ 那邊很多券是「購買當日起算 N 天」，
  // 所以到期日是跟著票走的，不是跟著商品走；沒填才回頭用商品的
  expiresAt?: string;
};

export type Order = {
  // GO-20261201-123456
  id: string;
  date: string;
  status: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  rewardUsed: number;
  // transfer：匯款。錢不是當下付的，訂單成立後才去轉帳
  payment: "card" | "reward" | "transfer";
  cardLast4?: string;
  // 已經送出取消申請。取消不是按了就成立，是請團隊去處理，
  // 所以這裡只記「申請送出了」，狀態還是處理中，等團隊那邊有結果才會變
  cancelRequested?: boolean;
  recipient: string;
  phone: string;
  address: string;
  email: string;
};

// 詢問：訂單紀錄的第二個分頁，買不到的東西可以留話請人幫忙找
export type Inquiry = {
  id: string;
  date: string;
  text: string;
  // 待處理：收到了還沒開始找。處理中：有人在找了。找不到：找過，沒有
  status: "pending" | "processing" | "notfound";
};

export const STATUS_LABEL: Record<OrderStatus, string> = {
  processing: "處理中",
  sourced: "已尋獲",
  completed: "已完成",
  cancelled: "已取消",
  refunded: "已退款",
  unavailable: "無法供應",
};

// 顏色照現行 App：還在走的是水藍、已完成是綠的，其他結束狀態一律灰的。
// 退款、取消、無法供應都不是好消息，不該跟成功長一樣
export const STATUS_STYLE: Record<OrderStatus, { bg: string; text: string }> = {
  processing: { bg: "#00d3f2", text: "#ffffff" },
  sourced: { bg: "#00d3f2", text: "#ffffff" },
  completed: { bg: "#00cc9a", text: "#ffffff" },
  cancelled: { bg: "#99a0ae", text: "#ffffff" },
  refunded: { bg: "#99a0ae", text: "#ffffff" },
  unavailable: { bg: "#99a0ae", text: "#ffffff" },
};

// 詢問的三種狀態，顏色照現行 App：只有處理中是水藍，另外兩個都是灰的
export const INQUIRY_LABEL: Record<Inquiry["status"], string> = {
  pending: "待處理",
  processing: "處理中",
  notfound: "找不到",
};

export const INQUIRY_STYLE: Record<
  Inquiry["status"],
  { bg: string; text: string }
> = {
  pending: { bg: "#99a0ae", text: "#ffffff" },
  processing: { bg: "#00d3f2", text: "#ffffff" },
  notfound: { bg: "#99a0ae", text: "#ffffff" },
};

// 還在走的訂單。清單上「進行中」那一組收的就是這些
export const isOpen = (s: OrderStatus) => s === "processing" || s === "sourced";

const BUYER = {
  recipient: "Kate chen",
  phone: "+886933587430",
  address: "臺北市 內湖區 瑞光路 335 號",
  email: "kate@aifian.com",
};

let orders: Order[] = [
  // 純實體商品、還在處理中：這種才給自己取消，用來看取消的樣子
  {
    id: "GO-20261202-204877",
    date: "2026-12-02",
    status: "processing",
    items: [
      {
        id: "dashixiong",
        name: "大師兄銷魂麵舖 麻辣粗麵 4 入裝",
        image: "/figma/v15-product-dashixiong.jpg",
        price: 129,
        qty: 3,
      },
    ],
    subtotal: 387,
    shipping: 75,
    rewardUsed: 0,
    payment: "card",
    cardLast4: "4242",
    ...BUYER,
  },
  // 純票券的訂單：票券與實體商品分開結帳，所以不會有混在一起的那種。
  // 一次買三張，用來看同一筆開出多張票、以及訂單詳情的「查看票券」。
  // 票開完這筆就結束了，沒有出貨這一段，所以是「已完成」不是「進行中」
  {
    id: "GO-20261121-330915",
    date: "2026-11-21",
    status: "completed",
    items: [
      {
        id: "sbux-tall",
        name: "【星巴克】大杯咖啡兌換券",
        image: "/v15/vouchers/starbucks.jpg",
        price: 150,
        qty: 3,
      },
    ],
    subtotal: 450,
    shipping: 0,
    rewardUsed: 0,
    payment: "card",
    cardLast4: "4242",
    ...BUYER,
  },
  // 同一天買的實體商品另成一筆。後台已經幫忙找到貨、標記下單，
  // 所以前台從處理中變成已尋獲，但還是在「進行中」那一組裡
  {
    id: "GO-20261121-884102",
    date: "2026-11-21",
    status: "sourced",
    items: [
      {
        id: "illy-milk-frother",
        name: "illy 意利 MilkProder 牛奶起泡器",
        image: "/products/illy-milkfrother.jpg",
        price: 2346,
        qty: 1,
      },
    ],
    subtotal: 2346,
    shipping: 0,
    rewardUsed: 0,
    payment: "card",
    cardLast4: "4242",
    ...BUYER,
  },
  // 一次買一批的樣子：多品項訂單在清單上不列名字，改成一排縮圖。
  // 可樂排在陣列最前面，但代表這筆的是最貴的麥卡倫，用來看挑選規則有沒有生效
  {
    id: "GO-20261205-520914",
    date: "2026-12-05",
    status: "completed",
    items: [
      {
        id: "coke-zero",
        name: "可口可樂 Zero 纖維 + 330ml 24 入",
        image: "/products/coke-zero.jpg",
        price: 399,
        qty: 1,
      },
      {
        id: "dashixiong-noodle",
        name: "大師兄銷魂麵舖 麻辣粗麵 4 入裝",
        image: "/figma/v15-product-dashixiong.jpg",
        price: 447,
        qty: 1,
      },
      {
        id: "plum-wine",
        name: "中野 BC 紀州梅酒 720ml",
        image: "/products/plum-wine.jpg",
        price: 680,
        qty: 2,
      },
      {
        id: "kinmen-58",
        name: "金門高粱酒 58 度 600ml",
        image: "/products/kinmen-58.jpg",
        price: 1050,
        qty: 1,
      },
      {
        id: "macallan-12",
        name: "麥卡倫 12 年雪莉桶單一麥芽威士忌 700ml",
        image: "/products/macallan-12.jpg",
        price: 1880,
        qty: 1,
      },
    ],
    subtotal: 5136,
    shipping: 0,
    rewardUsed: 0,
    payment: "card",
    cardLast4: "4242",
    ...BUYER,
  },
  {
    // 客服在後台退掉未核銷的那張之後長這樣：用過的照算，剩下的退掉，
    // 整筆變「部份退訂」。App 這邊不會有人按出這個狀態，只負責顯示
    id: "GO-20261128-470512",
    date: "2026-11-28",
    status: "refunded",
    items: [
      {
        id: "sbux-bogo",
        name: "【星巴克】買一送一邀請券",
        image: "/v15/vouchers/sbux-bogo.svg",
        price: 160,
        qty: 2,
      },
    ],
    subtotal: 320,
    shipping: 0,
    rewardUsed: 80,
    payment: "card",
    cardLast4: "4242",
    ...BUYER,
  },
  {
    id: "GO-20261124-662018",
    date: "2026-11-24",
    status: "completed",
    items: [
      {
        id: "dining-set",
        name: "【RAW】雙人午間套餐券",
        image: "/v15/vouchers/raw.jpg",
        price: 3800,
        qty: 1,
      },
    ],
    subtotal: 3800,
    shipping: 0,
    rewardUsed: 240,
    payment: "card",
    cardLast4: "4242",
    ...BUYER,
  },
  {
    id: "GO-20261126-558201",
    date: "2026-11-26",
    status: "completed",
    items: [
      {
        id: "stay-taipei",
        name: "【慕舍酒店】台北一泊二食豪華客房住宿券",
        image: "/v15/vouchers/mvsa.jpg",
        price: 5200,
        qty: 1,
      },
    ],
    subtotal: 5200,
    shipping: 0,
    rewardUsed: 0,
    payment: "card",
    cardLast4: "4242",
    ...BUYER,
  },
  {
    id: "GO-20261118-902355",
    date: "2026-11-18",
    status: "cancelled",
    items: [
      {
        id: "sbux-tall",
        name: "【星巴克】大杯咖啡兌換券",
        image: "/v15/vouchers/starbucks.jpg",
        price: 150,
        qty: 1,
      },
    ],
    subtotal: 150,
    shipping: 0,
    rewardUsed: 0,
    payment: "card",
    cardLast4: "4242",
    ...BUYER,
  },
  {
    id: "GO-20260920-114203",
    date: "2026-09-20",
    status: "completed",
    items: [
      {
        id: "sbux-tall",
        name: "【星巴克】大杯咖啡兌換券",
        image: "/v15/vouchers/starbucks.jpg",
        price: 150,
        qty: 1,
      },
    ],
    subtotal: 150,
    shipping: 0,
    rewardUsed: 150,
    payment: "reward",
    ...BUYER,
  },
  {
    id: "GO-20261120-338104",
    date: "2026-11-20",
    status: "completed",
    items: [
      {
        id: "dashixiong",
        name: "大師兄銷魂麵舖 麻辣粗麵 4 入裝",
        image: "/figma/v15-product-dashixiong.jpg",
        price: 129,
        qty: 2,
      },
    ],
    subtotal: 258,
    shipping: 60,
    rewardUsed: 0,
    payment: "card",
    cardLast4: "4242",
    ...BUYER,
  },
  {
    id: "GO-20261106-915773",
    date: "2026-11-06",
    status: "refunded",
    items: [
      {
        id: "wailan-power-bank",
        name: "威嵐隨行行動電源",
        image: "/products/ps5.jpg",
        price: 1290,
        qty: 1,
      },
    ],
    subtotal: 1290,
    shipping: 0,
    rewardUsed: 1290,
    payment: "reward",
    ...BUYER,
  },
];

let tickets: Ticket[] = [
  // 同一筆訂單的 3 張，用掉 1 張
  {
    id: "T-330915-1",
    orderId: "GO-20261121-330915",
    voucherId: "sbux-tall",
    serial: "7731 2048 5590 1163",
    status: "used",
    usedAt: "2026/11/22 08:40",
  },
  // 快到期的示範：到期日寫在票上，蓋過商品本身的日期
  {
    id: "T-330915-2",
    orderId: "GO-20261121-330915",
    voucherId: "sbux-tall",
    serial: "6620 1847 3309 5521",
    status: "unused",
    expiresAt: "2026/12/17",
  },
  {
    id: "T-330915-3",
    orderId: "GO-20261121-330915",
    voucherId: "sbux-tall",
    serial: "5504 9912 7730 4418",
    status: "unused",
  },
  {
    id: "T-662018-1",
    orderId: "GO-20261124-662018",
    voucherId: "dining-set",
    serial: "8120 4467 9035 7712",
    status: "unused",
  },
  {
    id: "T-558201-1",
    orderId: "GO-20261126-558201",
    voucherId: "stay-taipei",
    serial: "6305 1184 2297 4430",
    status: "unused",
  },
  // 另一張已核銷的：用戶在廠商的票券頁上點了「已使用」，通知傳回來了
  {
    id: "T-662018-2",
    orderId: "GO-20261124-662018",
    voucherId: "dining-set",
    serial: "9031 7724 6618 2205",
    status: "used",
    usedAt: "2026/12/27 19:05",
  },
  // 買了沒用到過期：到期日寫在票上，不是商品上，商品本身還在賣
  {
    id: "T-114203-1",
    orderId: "GO-20260920-114203",
    voucherId: "sbux-tall",
    serial: "2074 6639 1180 5523",
    status: "unused",
    expiresAt: "2026/11/09",
  },
  // 訂單取消，票跟著失效
  {
    id: "T-902355-1",
    orderId: "GO-20261118-902355",
    voucherId: "sbux-tall",
    serial: "5518 9024 7731 6680",
    status: "unused",
  },
  {
    id: "T-470512-1",
    orderId: "GO-20261128-470512",
    voucherId: "sbux-bogo",
    serial: "4912 7730 5581 2046",
    status: "used",
    usedAt: "2026/11/29 09:14",
  },
  // 客服退掉的那張：退的是同一個商品還沒用掉的整組，
  // 同一筆裡已經核銷的那張不受影響，所以還是「已核銷」
  {
    id: "T-470512-2",
    orderId: "GO-20261128-470512",
    voucherId: "sbux-bogo",
    serial: "3307 5529 1184 6620",
    status: "unused",
    refunded: true,
  },
];

let inquiries: Inquiry[] = [
  {
    id: "H-20260903-027950",
    date: "2026-09-03",
    text: "GTA 6 可以買的時候盡快通知我",
    status: "pending",
  },
  {
    id: "H-20260820-114688",
    date: "2026-08-20",
    text: "想找 2018 年的 Dom Pérignon，兩瓶，預算三萬以內可以幫忙問嗎",
    status: "processing",
  },
  {
    id: "H-20260715-660241",
    date: "2026-07-15",
    text: "山崎 18 年",
    status: "notfound",
  },
];

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const allOrders = () => orders;
export const allInquiries = () => inquiries;
export const allTickets = () => tickets;

export const ticketsOfOrder = (orderId: string) =>
  tickets.filter((t) => t.orderId === orderId);

export const getTicket = (id: string) => tickets.find((t) => t.id === id);

// 核銷頁的網址。廠商那邊不給我們條碼或 QR 圖，條碼、序號、可用憑證數
// 都長在他們自己的頁面上，我們只負責把人帶過去。
// prototype 指到 /v15/redeem 這個模擬頁，真的接上去就換成廠商給的網址
export const ticketUrl = (t: Ticket) =>
  `/v15/redeem?code=${t.serial.replace(/\s/g, "")}`;

// 同一筆訂單、同一款券的核銷頁。一次買三張不是三條連結，是同一頁上
// 「可用憑證：3」，核銷幾張由廠商那邊處理，我們不在 App 裡拆票。
// 這條路要成立的前提是廠商的網址吃得下訂單維度，不是只吃單張序號
export function orderTicketsUrl(orderId: string, voucherId: string) {
  const list = ticketsOfOrder(orderId).filter((t) => t.voucherId === voucherId);
  const usable = list.filter((t) => ticketState(t) === "usable").length;
  return `/v15/redeem?order=${orderId}&n=${usable}`;
}

// 這張票的到期日。3TEZ 的期限有四種寫法，只有「固定日期」跟「購買後 N 天」
// 算得出日期；「無使用期限」跟「只給一段文字說明」算不出來，回 undefined。
// 不要用空字串代替：沒有日期跟日期是今天差很多
export const ticketExpiry = (t: Ticket): string | undefined => {
  if (t.expiresAt) return t.expiresAt;
  const e = getVoucher(t.voucherId)?.expiry;
  return e && e.kind === "date" ? e.date : undefined;
};

// 還剩幾天到期。負數代表已經過期；沒有到期日的回 Infinity，
// 這樣「快到期」「已過期」這兩個判斷對它們永遠不成立
export function daysLeft(expiresAt: string | undefined, now = new Date()) {
  if (!expiresAt) return Infinity;
  const [y, m, d] = expiresAt.split("/").map(Number);
  if (!y || !m || !d) return Infinity;
  const end = new Date(y, m - 1, d).getTime();
  const today = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  return Math.round((end - today) / 86400000);
}

// 剩 14 天以內才叫快到期：再早提醒就變成每天都在喊。
// 住宿與餐飲其實需要更長的前置時間（要訂房、要訂位），之後可以依類型給不同天數
export const EXPIRING_DAYS = 14;

// 票券實際的狀態。存的只有「有沒有核銷」，另外兩種是算出來的：
// 過期是看到期日，失效是看它那筆訂單有沒有被取消或退款——
// 訂單退掉了票當然不能用，這條規則放在這裡，畫面各處就不會各判各的
export type TicketState =
  | "issuing"
  | "usable"
  | "used"
  | "expired"
  | "voided";

// 用掉的（不管誰說的）算一組，過期跟訂單取消算另一組。
// 核銷是這張票最成功的結局，過期是最失敗的，收在同一個叫「失效」的
// 抽屜裡等於告訴用戶「你用掉的券跟你浪費掉的券是同一回事」
export const isUsed = (t: Ticket) => ticketState(t) === "used";
export const isDead = (t: Ticket) => {
  const s = ticketState(t);
  return s === "expired" || s === "voided";
};

export function ticketState(t: Ticket): TicketState {
  // 還在開立就不用往下判了：沒有序號、沒有到期日，什麼都還沒成立
  if (t.status === "issuing") return "issuing";
  // 已經核銷的票先判：整組退訂的訂單裡，用掉的那幾張仍然是「已核銷」，
  // 不該被訂單狀態蓋成「已失效」，不然使用紀錄就不見了
  if (t.status === "used") return "used";
  const order = getOrder(t.orderId);
  if (
    t.refunded ||
    (order && (order.status === "cancelled" || order.status === "refunded"))
  )
    return "voided";
  if (daysLeft(ticketExpiry(t)) < 0) return "expired";
  return "usable";
}

// 列表上那顆狀態膠囊。顏色跟訂單那套同一組：水藍是還在跑、綠是可以用、
// 灰是已經結束。快到期另外給琥珀色，它不是壞消息也不是沒事，是「要動作了」。
// 寫在這裡而不是各頁各寫：票券清單跟使用紀錄要講一樣的話
export function ticketBadge(t: Ticket): { label: string; bg: string } {
  const state = ticketState(t);
  if (state === "issuing") return { label: "開立中", bg: "#00d3f2" };
  if (state === "used") return { label: "已核銷", bg: "#99a0ae" };
  if (state === "expired") return { label: "已到期", bg: "#99a0ae" };
  if (state === "voided")
    return { label: t.refunded ? "已退訂" : "已失效", bg: "#99a0ae" };
  const left = daysLeft(ticketExpiry(t));
  return left <= EXPIRING_DAYS
    ? { label: "即將到期", bg: "#f0a020" }
    : { label: "未使用", bg: "#00cc9a" };
}

// 使用紀錄收的是已經結束的票：用掉的跟沒用到的放一起，
// 誰是哪一種由每一列的膠囊講。依「結束的時間」排，新的在上面
export const pastTickets = () =>
  [...usedTickets(), ...deadTickets()].sort((a, b) =>
    (b.usedAt ?? ticketExpiry(b) ?? "").localeCompare(
      a.usedAt ?? ticketExpiry(a) ?? "",
    ),
  );

// 正在開立的那幾張。排在可使用那一組的最上面：剛買的最該先看到
export const issuingTickets = () =>
  tickets.filter((t) => ticketState(t) === "issuing");

// 還能用的票券，依到期日排序——票券清單跟訂單最大的差別就在這裡，
// 訂單只能依購買日排，答不了「哪一張快過期了」。
// 沒有到期日的（無期限、只有文字說明）排在最後面，不是排最前面：
// 它們永遠不急，插在快到期的前面只會擋路
export const usableTickets = () =>
  tickets
    .filter((t) => ticketState(t) === "usable")
    .sort((a, b) => daysLeft(ticketExpiry(a)) - daysLeft(ticketExpiry(b)));

// 已使用：用掉的，新的排前面。不跟過期、取消混在一起
export const usedTickets = () =>
  tickets
    .filter(isUsed)
    .sort((a, b) => (b.usedAt ?? "").localeCompare(a.usedAt ?? ""));

// 已失效：過期的、訂單被取消的。這裡才是「沒用到就沒了」
export const deadTickets = () =>
  tickets
    .filter(isDead)
    .sort((a, b) => daysLeft(ticketExpiry(b)) - daysLeft(ticketExpiry(a)));

export const usableTicketCount = () => usableTickets().length;

// 快到期而且還沒用的那幾張，首頁的提示用這個
export const expiringTickets = () =>
  usableTickets().filter((t) => daysLeft(ticketExpiry(t)) <= EXPIRING_DAYS);

// 這筆訂單開出來的票裡，還在開立中的有幾張
export const issuingCountOfOrder = (orderId: string) =>
  ticketsOfOrder(orderId).filter((t) => t.status === "issuing").length;

// 給 tabbar 紅點與帳號頁用：回傳數字（不是陣列），
// useSyncExternalStore 的快照每次都要是同一個東西，回陣列會每次都不一樣
export function useUsableTicketCount() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    usableTicketCount,
    usableTicketCount,
  );
}

function stamp(d = new Date()) {
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

// 核銷：把一張票標成已用掉，不能復原。
// 只有一個來源：用戶在廠商的票券頁上點了「已使用」，廠商把核銷通知傳回來。
// App 這邊沒有任何按鈕會造成核銷，我們只負責顯示
export function redeemTicket(id: string) {
  tickets = tickets.map((t) =>
    t.id === id ? { ...t, status: "used" as const, usedAt: stamp() } : t,
  );
  emit();
}

export function useTickets() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    allTickets,
    allTickets,
  );
}

export function useOrders() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    allOrders,
    allOrders,
  );
}

export const getOrder = (id: string) => orders.find((o) => o.id === id);

const pad = (n: number) => String(n).padStart(2, "0");

// 兌換碼長得像真的就好：四組四碼，看得出來可以唸也可以複製
const makeCode = () =>
  Array.from({ length: 4 }, () =>
    String(Math.floor(1000 + Math.random() * 9000)),
  ).join(" ");

const today = () => {
  const d = new Date();
  return {
    iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    compact: `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`,
  };
};

// 結帳完成：把結掉的那幾件變成一筆訂單。
//
// 票券與實體商品分開結帳，一筆訂單只會有其中一種，所以這裡不處理混合的情況。
// 票券付完款會先以「開立中」出現在我的票券，等 3TEZ 真的把票開出來才能用
export function placeOrder(
  items: CartItem[],
  opts: {
    shipping: number;
    rewardUsed: number;
    payment?: "card" | "transfer";
  },
): Order {
  const { iso, compact } = today();
  const serial = String(Math.floor(100000 + Math.random() * 900000));
  const subtotal = items.reduce((s, it) => s + it.card.price * it.qty, 0);
  const allVouchers = items.every((it) => isVoucher(it.card.id));
  const order: Order = {
    id: `GO-${compact}-${serial}`,
    date: iso,
    // 票券不用出貨，開完碼就結束了；實體商品還要等出貨，留在進行中
    status: allVouchers ? "completed" : "processing",
    items: items.map((it) => ({
      id: it.card.id,
      name: it.card.name,
      image: it.card.image,
      price: it.card.price,
      qty: it.qty,
    })),
    subtotal,
    shipping: opts.shipping,
    rewardUsed: opts.rewardUsed,
    // 回饋折完沒有餘額要付，就不是刷卡也不是匯款了
    payment:
      opts.rewardUsed >= subtotal + opts.shipping
        ? "reward"
        : (opts.payment ?? "card"),
    cardLast4: opts.payment === "transfer" ? undefined : "4242",
    ...BUYER,
  };
  orders = [order, ...orders];
  // 買幾張就開幾張票券，各自一組序號。先全部是「開立中」：
  // 序號跟到期日都是 3TEZ 那邊給的，這一刻還沒有
  const fresh: Ticket[] = [];
  items
    .filter((it) => isVoucher(it.card.id))
    .forEach((it) => {
      for (let n = 0; n < it.qty; n++) {
        fresh.push({
          id: `T-${order.id.slice(-6)}-${fresh.length + 1}`,
          orderId: order.id,
          voucherId: it.card.id,
          serial: makeCode(),
          status: "issuing",
        });
      }
    });
  tickets = [...fresh, ...tickets];
  emit();
  // 模擬 3TEZ 開票：幾秒之後這幾張才真的可以用，到期日也是這時候才定下來
  if (fresh.length > 0) {
    const ids = fresh.map((t) => t.id);
    const purchasedAt = new Date();
    window.setTimeout(() => {
      tickets = tickets.map((t) => {
        if (!ids.includes(t.id)) return t;
        const v = getVoucher(t.voucherId);
        return {
          ...t,
          status: "unused" as const,
          expiresAt: v ? resolveExpiry(v.expiry, purchasedAt) : undefined,
        };
      });
      emit();
    }, ISSUING_MS);
  }
  return order;
}

// 開票要等多久。真的接上去是看 3TEZ 回得多快，prototype 固定演這麼久，
// 久到看得見這個狀態，又不會久到像當掉
const ISSUING_MS = 2600;

export const orderTotal = (o: Order) => o.subtotal + o.shipping;
export const orderPaid = (o: Order) => orderTotal(o) - o.rewardUsed;

// 訂單詳情上的票券資訊（使用說明、適用範圍、期限）要回頭查票券本身
export const voucherOf = (item: OrderItem) => getVoucher(item.id);

// ── 取消訂單 ──────────────────────────────────────────────
//
// 現行 App 的取消不是使用者自己按了就取消，是「送出取消申請」：
// 按下去之後由團隊去處理，訂單狀態還留在處理中，按鈕變成已送出的樣子。
// 這裡照現行規格做，不自作主張把訂單直接改成已取消。

// 這筆訂單是不是票券訂單（有開出憑證的就是）
export const isTicketOrder = (o: Order) => ticketsOfOrder(o.id).length > 0;

// 能不能送出取消申請。三條：
// 一、只有「處理中」的訂單能取消，已完成的不能，跟現行 App 一樣
// 二、含票券的訂單一律不給。票券是自動下單、立刻開通的，
//     廠商那邊沒有留給我們反悔的窗口，要退只能由客服在後台操作。
//     所以這裡不給按鈕，改在同一個位置講清楚要找客服
// 三、已經送出過申請的不能再送，免得同一筆被請兩次
export function cancelable(o: Order): boolean {
  if (o.status !== "processing") return false;
  if (o.cancelRequested) return false;
  return !isTicketOrder(o);
}

// 送出取消申請。只記下申請送出了，狀態不動：真正的取消在團隊那邊
export function requestCancel(orderId: string) {
  const order = getOrder(orderId);
  if (!order || !cancelable(order)) return;
  orders = orders.map((o) =>
    o.id === orderId ? { ...o, cancelRequested: true } : o,
  );
  emit();
}
