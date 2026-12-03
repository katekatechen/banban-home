import type { RecCard } from "./chat-storage";

// 電子票券：對話裡可以直接買的兌換券（咖啡、住宿、餐飲），
// 買完票券會出現在「我的訂單」裡，憑證是廠商的一條連結。
//
// 票券跟實體商品不一樣的地方，也是這幾個欄位存在的理由：
// 有面額（店家認的價值）也有售價（這裡賣多少，可以用回饋折抵）、
// 有有效期限、要講清楚哪裡能用、怎麼用。
//
// 票券的圖放在 public/v15/vouchers。星巴克已經有品牌圖了；還沒拿到素材的
// 品牌先用品牌色加字體排一張方圖頂著，之後拿到正式素材直接換檔案就好。
//
// 票券在畫面上就是一件商品：同一張商品卡、進同一個購物車、走同一個結帳頁。
// 下面的 voucherCard() 就是把票券轉成對話與購物車吃的那個 RecCard。

export type VoucherKind = "coffee" | "stay" | "dining";

export type Voucher = {
  id: string;
  brand: string;
  name: string;
  kind: VoucherKind;
  // 店家認的面額
  faceValue: number;
  // 這裡賣多少
  price: number;
  // 到什麼時候以前要用掉
  expiresAt: string;
  // 票面底色，用品牌色
  color: string;
  // 當成商品圖用的方圖
  image: string;
  // 一句話說明這張券換得到什麼
  summary: string;
  // 使用說明，一條一個重點：標題是重點，sub 是完整那句。
  // 只寫這張券自己的規則，怎麼核銷不寫：那是廠商核銷頁上的事
  terms: { title: string; sub: string }[];
  // 哪裡可以用
  where: string;
  // 退訂類型：3T 那邊只有「隨時退」跟「不可退」兩種。
  // 隨時退＝未核銷的憑證隨時可以退掉；不可退＝買了就是買了，過期也不退
  refundable: boolean;
};

export const VOUCHERS: Voucher[] = [
  {
    id: "sbux-tall",
    image: "/v15/vouchers/starbucks.jpg",
    brand: "星巴克",
    name: "大杯咖啡兌換券",
    kind: "coffee",
    faceValue: 180,
    price: 150,
    expiresAt: "2027/06/30",
    color: "#1e6b52",
    summary: "任選大杯那堤、美式或本週咖啡一杯",
    terms: [
      { title: "一張換一杯", sub: "不可與其他優惠或活動併用" },
      { title: "不退不換", sub: "兌換後不退不換，逾期視同失效" },
    ],
    where: "全台星巴克門市（部分機場、醫院門市除外）",
    refundable: true,
  },
  {
    id: "sbux-bogo",
    image: "/v15/vouchers/starbucks.jpg",
    brand: "星巴克",
    name: "買一送一邀請券",
    kind: "coffee",
    faceValue: 200,
    price: 160,
    expiresAt: "2027/03/31",
    color: "#1e6b52",
    summary: "同行朋友第二杯免費，大杯以上適用",
    terms: [
      { title: "兩杯一起點", sub: "需同時點購，以價低的那杯免費" },
      { title: "平日限定", sub: "僅限平日使用，不可與其他優惠併用" },
    ],
    where: "全台星巴克門市（部分機場、醫院門市除外）",
    refundable: false,
  },
  {
    id: "stay-taipei",
    image: "/v15/vouchers/mvsa.jpg",
    brand: "慕舍酒店",
    name: "台北一泊二食豪華客房住宿券",
    kind: "stay",
    faceValue: 6800,
    price: 5200,
    expiresAt: "2027/12/31",
    color: "#2f3d52",
    summary: "豪華客房一晚，含雙人早餐與晚餐",
    terms: [
      { title: "先訂房再入住", sub: "來電或線上訂房時告知持有住宿券" },
      { title: "旺日需補差額", sub: "連續假期與特殊節日另計" },
      { title: "一張住一晚", sub: "不可分拆成兩次使用" },
    ],
    where: "台北市中山區・慕舍酒店",
    refundable: true,
  },
  {
    id: "dining-set",
    image: "/v15/vouchers/raw.jpg",
    brand: "RAW",
    name: "雙人午間套餐券",
    kind: "dining",
    faceValue: 4400,
    price: 3800,
    expiresAt: "2026/12/18",
    color: "#6b3f2a",
    summary: "主廚當季午間套餐兩客，含一杯佐餐飲品",
    terms: [
      { title: "需提前訂位", sub: "訂位時告知持有餐券" },
      { title: "平日午間限定", sub: "例假日與晚餐時段不適用" },
      { title: "酒水另計", sub: "酒精飲品與服務費不含在券內" },
    ],
    where: "台北市中山區・RAW",
    refundable: true,
  },
];

// 票券標題一律「【品牌】券名」。來源資料不一定拆得出品牌欄位，品牌多半就寫在
// 名稱裡，所以顯示層統一成這個形狀，列表跟憑證頁都不再另外拉一行品牌。
export const voucherTitle = (v: Voucher) => `【${v.brand}】${v.name}`;

export const getVoucher = (id: string) => VOUCHERS.find((v) => v.id === id);

export const isVoucher = (id: string) => VOUCHERS.some((v) => v.id === id);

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
