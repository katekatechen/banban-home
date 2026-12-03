"use client";

import { useSyncExternalStore } from "react";
import type { CartItem } from "./chat-storage";
import { getVoucher, isVoucher } from "./vouchers";

// 訂單紀錄：結構照現行 App 的訂單紀錄與訂單詳情。
// 一筆訂單可以有多件商品，電子票券也是其中一種商品，只是多一組兌換碼。
//
// 放在模組層級的一個陣列，跟藏酒盒（_lib/blindbox.ts）同一套做法：
// prototype 不接後端，但結完帳切到帳號頁再進訂單，東西要還在。
// 重新整理就會回到預設的那幾筆，這樣沒關係。

export type OrderStatus =
  | "processing"
  | "completed"
  | "cancelled"
  // 票券專屬：整筆取消時已經核銷掉的那幾張退不了，只退未核銷的
  | "partially_refunded"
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
  status: "unused" | "used";
  // 核銷時間
  usedAt?: string;
  // 被退訂掉了。退訂是一張一張標的，不是看訂單狀態，
  // 因為部份退訂的訂單裡還會留著已經核銷的那幾張
  // 被退掉的憑證。App 裡沒有自助退訂，這個旗標來自客服在後台操作的結果，
  // 逐張標記：同一筆訂單裡用過的那張不受影響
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
  payment: "card" | "reward";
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
  status: "pending" | "answered";
};

export const STATUS_LABEL: Record<OrderStatus, string> = {
  processing: "進行中",
  completed: "已完成",
  cancelled: "已取消",
  partially_refunded: "部份退訂",
  refunded: "已退款",
  unavailable: "無法供應",
};

// 只有「已完成」是綠的，其他結束狀態一律灰的：
// 退款、取消、無法供應都不是好消息，不該跟成功長一樣
export const STATUS_STYLE: Record<OrderStatus, { bg: string; text: string }> = {
  processing: { bg: "#1e2939", text: "#ffffff" },
  completed: { bg: "#00c07f", text: "#ffffff" },
  cancelled: { bg: "#9aa3af", text: "#ffffff" },
  partially_refunded: { bg: "#9aa3af", text: "#ffffff" },
  refunded: { bg: "#9aa3af", text: "#ffffff" },
  unavailable: { bg: "#9aa3af", text: "#ffffff" },
};

export const isOpen = (s: OrderStatus) => s === "processing";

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
    shipping: 60,
    rewardUsed: 0,
    payment: "card",
    cardLast4: "4242",
    ...BUYER,
  },
  // 票券加實體商品的混單：實體的還在等出貨，所以整筆是「處理中」，
  // 但只要有票券就不給自己取消，用來看那句客服說明長什麼樣
  {
    id: "GO-20261121-330915",
    date: "2026-11-21",
    status: "processing",
    items: [
      {
        id: "sbux-tall",
        name: "【星巴克】大杯咖啡兌換券",
        image: "/v15/vouchers/starbucks.jpg",
        price: 150,
        qty: 3,
      },
      {
        id: "illy-milk-frother",
        name: "illy 意利 MilkProder 牛奶起泡器",
        price: 2346,
        qty: 1,
      },
    ],
    subtotal: 2796,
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
    status: "partially_refunded",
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
  {
    id: "T-330915-2",
    orderId: "GO-20261121-330915",
    voucherId: "sbux-tall",
    serial: "6620 1847 3309 5521",
    status: "unused",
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
  // 客服退掉的那張：逐張標記，不是看訂單狀態推算，
  // 因為同一筆裡用過的那張還是「已核銷」，不能被整筆蓋成失效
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
];

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const allOrders = () => orders;
export const allInquiries = () => inquiries;
export const allTickets = () => tickets;

export const ticketsOfOrder = (orderId: string) =>
  tickets.filter((t) => t.orderId === orderId);

export const getTicket = (id: string) => tickets.find((t) => t.id === id);

// 核銷頁的網址。廠商那邊不給我們條碼或 QR 圖，只給一張票一條連結，
// 條碼、序號、可用憑證數都長在他們自己的頁面上，我們只負責把人帶過去。
// prototype 指到 /v15/redeem 這個模擬頁，真的接上去就換成廠商給的網址
export const ticketUrl = (t: Ticket) =>
  `/v15/redeem?code=${t.serial.replace(/\s/g, "")}`;

// 票券的到期日來自票券本身的商品（票券只記序號跟狀態）
export const ticketExpiry = (t: Ticket) =>
  t.expiresAt ?? getVoucher(t.voucherId)?.expiresAt ?? "";

// 還剩幾天到期。負數代表已經過期
export function daysLeft(expiresAt: string, now = new Date()) {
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

// 剩 30 天以內才叫快到期：再早提醒就變成每天都在喊
export const EXPIRING_DAYS = 30;

// 票券實際的狀態。存的只有「有沒有核銷」，另外兩種是算出來的：
// 過期是看到期日，失效是看它那筆訂單有沒有被取消或退款——
// 訂單退掉了票當然不能用，這條規則放在這裡，畫面各處就不會各判各的
export type TicketState = "usable" | "used" | "expired" | "voided";

export function ticketState(t: Ticket): TicketState {
  // 已經核銷的票先判：部份退訂的訂單裡，用掉的那幾張仍然是「已核銷」，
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

// 還能用的票券，依到期日排序——票券清單跟訂單最大的差別就在這裡，
// 訂單只能依購買日排，答不了「哪一張快過期了」
export const usableTickets = () =>
  tickets
    .filter((t) => ticketState(t) === "usable")
    .sort((a, b) => daysLeft(ticketExpiry(a)) - daysLeft(ticketExpiry(b)));

// 已失效：核銷掉的、過期的、訂單被取消的都收在這裡，新的排前面
export const deadTickets = () =>
  tickets
    .filter((t) => ticketState(t) !== "usable")
    .sort((a, b) => daysLeft(ticketExpiry(b)) - daysLeft(ticketExpiry(a)));

export const usableTicketCount = () => usableTickets().length;

// 快到期而且還沒用的那幾張，首頁的提示用這個
export const expiringTickets = () =>
  usableTickets().filter((t) => daysLeft(ticketExpiry(t)) <= EXPIRING_DAYS);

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

// 核銷：把一張票標成已用掉，不能復原。
// 目前畫面上沒有人呼叫它——票券憑證頁只出示條碼與 QR，實際核銷發生在店家端。
// 之後要做消費者自己核銷（3TEZ 的主掃／自主核銷）再接回來
export function redeemTicket(id: string) {
  const d = new Date();
  tickets = tickets.map((t) =>
    t.id === id
      ? {
          ...t,
          status: "used" as const,
          usedAt: `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(
            d.getDate(),
          )} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
        }
      : t,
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
// 票券當場就開兌換碼，實體商品沒有碼，狀態留在進行中等出貨
export function placeOrder(
  items: CartItem[],
  opts: { shipping: number; rewardUsed: number },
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
    payment: opts.rewardUsed >= subtotal + opts.shipping ? "reward" : "card",
    cardLast4: "4242",
    ...BUYER,
  };
  orders = [order, ...orders];
  // 買幾張就開幾張票券，各自一組序號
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
          status: "unused",
        });
      }
    });
  tickets = [...fresh, ...tickets];
  emit();
  return order;
}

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
