import type { RecCard } from "./chat-storage";

// 電子票券：對話裡可以直接買的兌換券（咖啡、住宿、餐飲），
// 買完票券會出現在「我的票券」裡，憑證是廠商的一條連結。
//
// 這裡的欄位形狀跟著 3TEZ 給的資料走，不是我們想怎麼排就怎麼排：
// 使用說明是他們的原文一整段（所以沒有「粗體標題：說明」那種結構）、
// 有效期限有四種寫法、適用範圍有時候是門市清單有時候只有一個地區。
//
// 售價之外不放面額：面額是把售價講成「原價多少」，我們不走這個敘事。
//
// 票券的圖放在 public/v15/vouchers。星巴克已經有品牌圖了；還沒拿到素材的
// 品牌先用品牌色加字體排一張方圖頂著，之後拿到正式素材直接換檔案就好。
//
// 票券在畫面上就是一件商品：同一張商品卡、進同一個購物車、走同一個結帳頁。
// 下面的 voucherCard() 就是把票券轉成對話與購物車吃的那個 RecCard。

export type VoucherKind = "coffee" | "stay" | "dining";

// 有效期限的四種。3TEZ 那邊就是這四種，所以這裡用一個 union 把它們擺平：
// 不管哪一種，畫面上都渲染得出一行字，不會有「這一欄有時候是空的」。
//
// 關鍵差別在「算不算得出日期」：date 與 days 算得出來，所以買完有實際到期日、
// 會算剩幾天、會過期；none 與 text 算不出來，那兩種就沒有過期這個狀態。
export type VoucherExpiry =
  | { kind: "date"; date: string }
  | { kind: "days"; days: number }
  | { kind: "none" }
  | { kind: "text"; text: string };

// 適用範圍：有門市清單就給清單，沒有就給一句地區說明
export type VoucherWhere =
  | { kind: "stores"; stores: { name: string; address: string }[] }
  | { kind: "area"; text: string };

export type Voucher = {
  id: string;
  brand: string;
  name: string;
  kind: VoucherKind;
  // 這裡賣多少
  price: number;
  expiry: VoucherExpiry;
  // 票面底色，用品牌色
  color: string;
  // 當成商品圖用的方圖
  image: string;
  // 一句話說明這張券換得到什麼
  summary: string;
  // 使用說明：3TEZ 的商品說明原文，一整段，換行照原文
  terms: string;
  // 哪裡可以用
  where: VoucherWhere;
  // 退訂規定：買之前就要講清楚，不是等人想退的時候才說
  refundPolicy: string;
};

const SBUX_STORES = [
  { name: "台北 101 門市", address: "台北市信義區市府路 45 號 1 樓" },
  { name: "南港車站門市", address: "台北市南港區忠孝東路七段 368 號" },
  { name: "民生東路門市", address: "台北市松山區民生東路三段 113 號" },
  { name: "板橋站前門市", address: "新北市板橋區縣民大道二段 7 號" },
  { name: "台中園道門市", address: "台中市西區公益路 68 號" },
  { name: "高雄夢時代門市", address: "高雄市前鎮區中華五路 789 號" },
];

export const VOUCHERS: Voucher[] = [
  {
    id: "sbux-tall",
    image: "/v15/vouchers/starbucks.jpg",
    brand: "星巴克",
    name: "大杯咖啡兌換券",
    kind: "coffee",
    price: 150,
    expiry: { kind: "date", date: "2027/06/30" },
    color: "#1e6b52",
    summary: "任選大杯那堤、美式或本週咖啡一杯",
    terms:
      "本券限兌換大杯（Tall）那堤、美式咖啡或本週咖啡一杯，不得兌換其他飲品或食品。\n一張兌換券限用一次，不可與其他優惠、活動或折扣併用。\n兌換後恕不退換，逾有效期限視同失效，不另行補發或延期。",
    where: { kind: "stores", stores: SBUX_STORES },
    refundPolicy:
      "票券開立後不可自行退訂。需要協助請聯絡客服，未使用的票券會整組一起處理。",
  },
  {
    id: "sbux-bogo",
    image: "/v15/vouchers/starbucks.jpg",
    brand: "星巴克",
    name: "買一送一邀請券",
    kind: "coffee",
    price: 160,
    expiry: { kind: "days", days: 90 },
    color: "#1e6b52",
    summary: "同行朋友第二杯免費，大杯以上適用",
    terms:
      "本券限平日使用，需同時點購兩杯大杯以上指定飲品，以價格較低的一杯免費。\n一張邀請券限用一次，不可與其他優惠併用，亦不可拆分使用。\n部分門市（機場、醫院、百貨專櫃）不適用，請以現場公告為準。",
    where: {
      kind: "area",
      text: "全台星巴克門市，部分機場、醫院與百貨專櫃門市除外",
    },
    refundPolicy:
      "票券開立後不可自行退訂。需要協助請聯絡客服，未使用的票券會整組一起處理。",
  },
  {
    id: "stay-taipei",
    image: "/v15/vouchers/mvsa.jpg",
    brand: "慕舍酒店",
    name: "台北一泊二食豪華客房住宿券",
    kind: "stay",
    price: 5200,
    expiry: { kind: "none" },
    color: "#2f3d52",
    summary: "豪華客房一晚，含雙人早餐與晚餐",
    terms:
      "本券含豪華客房住宿一晚、雙人早餐及雙人晚餐各一客。\n使用前請先來電或線上訂房，並於訂房時告知持有住宿券，依房況確認入住日期。\n連續假期、特殊節日與旺日需另補差額，實際金額以訂房時公告為準。\n一張住宿券限住一晚，不可分拆成兩次使用。",
    where: {
      kind: "stores",
      stores: [
        { name: "慕舍酒店", address: "台北市中山區南京東路一段 7 號" },
      ],
    },
    refundPolicy:
      "票券開立後不可自行退訂。需要協助請聯絡客服，未使用的票券會整組一起處理。",
  },
  {
    id: "dining-set",
    image: "/v15/vouchers/raw.jpg",
    brand: "RAW",
    name: "雙人午間套餐券",
    kind: "dining",
    price: 3800,
    expiry: {
      kind: "text",
      text: "依餐廳每季公告的供應檔期使用，訂位時請向餐廳確認當期可訂日期",
    },
    color: "#6b3f2a",
    summary: "主廚當季午間套餐兩客，含一杯佐餐飲品",
    terms:
      "本券含主廚當季午間套餐兩客，每位含佐餐飲品一杯。\n需提前線上訂位，訂位時請告知持有餐券，座位依餐廳公告開放。\n僅限平日午間時段使用，例假日與晚餐時段不適用。\n酒精飲品與服務費不包含在券內，現場另計。",
    where: {
      kind: "stores",
      stores: [{ name: "RAW", address: "台北市中山區樂群三路 301 號" }],
    },
    refundPolicy:
      "票券開立後不可自行退訂。需要協助請聯絡客服，未使用的票券會整組一起處理。",
  },
];

// 票券標題一律「【品牌】券名」。來源資料不一定拆得出品牌欄位，品牌多半就寫在
// 名稱裡，所以顯示層統一成這個形狀，列表跟憑證頁都不再另外拉一行品牌。
export const voucherTitle = (v: Voucher) => `【${v.brand}】${v.name}`;

export const getVoucher = (id: string) => VOUCHERS.find((v) => v.id === id);

export const isVoucher = (id: string) => VOUCHERS.some((v) => v.id === id);

// 商品頁上那一行有效期限。四種都講得出話來，不會是空的
export function expiryLabel(e: VoucherExpiry): string {
  switch (e.kind) {
    case "date":
      return `${e.date} 前使用`;
    case "days":
      return `購買後 ${e.days} 天內使用`;
    case "none":
      return "無使用期限";
    case "text":
      return e.text;
  }
}

// 買下去的那一刻，這張票的到期日是哪一天。算不出來的回 undefined：
// 「沒有日期」跟「日期是今天」差很多，不能用空字串混過去
export function resolveExpiry(
  e: VoucherExpiry,
  purchasedAt: Date,
): string | undefined {
  if (e.kind === "date") return e.date;
  if (e.kind === "days") {
    const d = new Date(purchasedAt);
    d.setDate(d.getDate() + e.days);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
  }
  return undefined;
}

// 適用範圍的一行摘要，給收合的時候用
export const whereSummary = (w: VoucherWhere) =>
  w.kind === "area" ? w.text : `全台 ${w.stores.length} 處適用`;

// 票券在對話、購物車、結帳頁都當成一般商品處理，共用同一個資料形狀
export const voucherCard = (v: Voucher): RecCard => ({
  id: v.id,
  name: voucherTitle(v),
  subtitle: v.summary,
  price: v.price,
  image: v.image,
});

export const voucherCardOf = (id: string) => {
  const v = getVoucher(id);
  return v ? voucherCard(v) : undefined;
};

export const KIND_LABEL: Record<VoucherKind, string> = {
  coffee: "咖啡",
  stay: "住宿",
  dining: "餐飲",
};
