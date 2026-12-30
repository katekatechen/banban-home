// v15 mock data（從 v12 複製）：延續 v11 的回饋／帳號／通知資料，加上這版新增的
// 兌換（線上藏酒／3C 商品）、我的收藏。刻意不跟其他版本共用，
// 每個 prototype 版本保持獨立，之後任一版本改動都不會互相牽動

// Demo 開關：網址帶 ?reward=10 就把餘額換成 10，用來看「回饋不夠」那種狀態
// （結帳頁刷卡折不動那塊要「餘額 < 訂單金額 <= 30」才會出現，平常的 240 湊不出來）。
//
// 不在模組載入時就讀網址：伺服器那邊沒有 window，會算出 240，
// 瀏覽器算出 10，兩邊對不起來就是 hydration 錯誤。改成掛載後才套，
// 由 DemoReward 重新掛載整個 v15，所有畫面一起換成同一個數字
const DEFAULT_REWARD_BALANCE = 240.2;
export let REWARD_BALANCE = DEFAULT_REWARD_BALANCE;
// 回饋紀錄頁的大數字是「整數 + 小數尾數」兩段拼起來的，所以小數另外放一個；
// 其餘地方直接印 REWARD_BALANCE
export let REWARD_BALANCE_DECIMAL = "2";

// 有換過才回 true，沒帶參數就什麼都不做，一般操作完全不受影響
export function applyDemoReward() {
  if (typeof window === "undefined") return false;
  const raw = new URLSearchParams(window.location.search).get("reward");
  if (raw === null || raw.trim() === "") return false;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n === REWARD_BALANCE) return false;
  REWARD_BALANCE = n;
  REWARD_BALANCE_DECIMAL = String(n).split(".")[1] ?? "0";
  return true;
}

// v15 回饋頁上方改照 Figma 的數字：今天拿到 26.12、今日回饋率 8.64%
export const TODAY_REWARD_AMOUNT = 26.12;
export const TODAY_REWARD_RATE_PCT = 8.64;
export const TOTAL_ACCUMULATED_REWARD = 45678;

export type RewardTxn = {
  id: string;
  label: string;
  time: string;
  amount: number;
  icon?: "undo" | "wallet" | "exchange" | "reward";
};

export const REWARD_HISTORY: { month: string; items: RewardTxn[] }[] = [
  {
    month: "2025.01",
    items: [
      {
        id: "t1",
        label: "買酒回饋扣回",
        time: "2025/01/30 10:23",
        amount: -12,
        icon: "undo",
      },
      { id: "t2", label: "買酒回饋", time: "2025/01/19 11:23", amount: 12 },
      {
        id: "t3",
        label: "回饋許願池",
        time: "2025/01/30 10:23",
        amount: -1,
        icon: "wallet",
      },
      { id: "t4", label: "每日回饋", time: "2025/01/19 11:23", amount: 26 },
      { id: "t5", label: "轉售酒品", time: "2025/01/20 09:08", amount: 3626 },
      { id: "t6", label: "退款", time: "2025/01/22 23:59", amount: 300 },
      {
        id: "t7",
        label: "折抵",
        time: "2025/01/03 23:11",
        amount: -5,
        icon: "wallet",
      },
      { id: "t8", label: "其他", time: "2025/01/03 08:30", amount: 5 },
      {
        id: "t9",
        label: "轉出",
        time: "2025/01/03 07:31",
        amount: -500,
        icon: "exchange",
      },
      {
        id: "t10",
        label: "轉讓智能雲等級",
        time: "2025/01/20 09:08",
        amount: 3000,
      },
      { id: "t11", label: "推薦", time: "2025/01/16 20:57", amount: 100 },
    ],
  },
];

// 還沒有真的大頭貼照片時的替代方案：取姓名縮寫，跟 Slack/Google 那種
// 預設大頭貼一樣，只取第一個字母
export function getInitials(name: string) {
  return name.trim().slice(0, 1).toUpperCase();
}

export const AI_SELECT_CAPACITY = 1000;
// v15 照 Figma 973:23614 的數字：初釀 3、純釀 995
export const AI_SELECT_FRESH = 3;
export const AI_SELECT_AGED = 995;
export const AI_SELECT_HOLDING = AI_SELECT_FRESH + AI_SELECT_AGED;

export const WINE_PICKS = [
  {
    id: "macallan-12",
    name: "麥卡倫 12 年雪莉桶",
    subtitle: "2025 威士忌",
    price: 999,
    image: "/figma/product-macallan.png",
    tag: "NEW",
  },
  {
    id: "louve-cortez",
    name: "樂露芙 克羅茲-艾米塔吉紅酒",
    subtitle: "2025 紅酒",
    price: 921,
    image: "/figma/product-redwine.png",
    tag: "NEW",
  },
  // 下面這幾支是給對話裡「其他選擇」那一排用的：同個價位帶、
  // 拿來比較用，不是每一支都要有自己的推薦理由
  {
    id: "glenfiddich-12",
    name: "格蘭菲迪 12 年單一麥芽",
    subtitle: "2025 威士忌",
    price: 1180,
    image: "/figma/product-whisky3.png",
    tag: "",
  },
  {
    id: "bowmore-12",
    name: "波摩 12 年單一麥芽",
    subtitle: "2025 威士忌",
    price: 1280,
    image: "/figma/product-whisky4.png",
    tag: "",
  },
  {
    id: "faiveley-bourgogne",
    name: "費維利酒莊 武若園特級紅酒",
    subtitle: "2024 紅酒",
    price: 880,
    image: "/figma/product-wine-collection.png",
    tag: "",
  },
];

export const RATE_FORECAST_POOL = 52000;
export const MEMBERSHIP_TIER = 1;
export const MEMBERSHIP_LEVEL = 200;

// 許願池（照 Figma 948:45714）：上排是可以往右滑的大卡，圖上疊一句介紹，
// 下面是品名、中獎價跟「許願」按鈕；跟上方用回饋折抵的商品不同，
// 許願池是投入回饋換一個抽中的機會，中獎價代表要衝到多高的池子才開獎
export const WISHES = [
  {
    id: "vision-pro",
    name: "Apple Vision Pro",
    subtitle: "現實與虛擬完美融合的新體驗，標題超過兩行會點點點",
    price: 1890,
    image: "/figma/wish-visionpro.png",
  },
  {
    id: "tesla-model-3",
    name: "Tesla Model 3 煥新版",
    subtitle: "馭電未來，駛向自由之境",
    price: 2560,
    image: "/figma/wish-tesla.png",
  },
  {
    id: "hoshinoya-guguan",
    name: "虹夕諾雅谷關 雙人房型住宿一晚",
    subtitle: "彷彿置身日本山林的溫泉旅行",
    price: 980,
    image: "/figma/wish-onsen.png",
  },
];

// 即將開獎：許願滿額就開獎，左上角標還差幾次、底部進度條是目前累積的比例
export const WISHES_SOON = [
  {
    id: "ricoh-gr3",
    name: "Ricoh GR III 相機",
    remaining: 400,
    progress: 0.9,
    image: "/figma/wish-camera.png",
  },
  {
    id: "bambi-glamping",
    name: "斑比跳跳頂級豪華露營",
    remaining: 256,
    progress: 0.94,
    image: "/figma/wish-camping.png",
  },
  {
    id: "snowpeak-amenity",
    name: "日本 SNOW PEAK Amenity",
    remaining: 610,
    progress: 0.85,
    image: "/figma/wish-snowpeak.png",
  },
  {
    id: "joy-dinner",
    name: "饗 A Joy 晚餐乙客餐券",
    remaining: 820,
    progress: 0.78,
    image: "/figma/wish-dinner.png",
  },
  {
    id: "hoshinoya-suimei",
    name: "虹夕諾雅 水明雙人房型住宿一晚",
    remaining: 1200,
    progress: 0.7,
    image: "/figma/wish-onsen.png",
  },
];

// 兌換頁原本的「熱門商品」拆成兩排：大家都在換（熱門／社會認同，沒有
// 個人化資料可掛的商品）、猜你喜歡（個人化推薦）。同一批商品刻意混
// 3C／酒／食品幾種類型。台酒麻辣乾拌麵、20W 行動電源、威嵐旗艦款藍牙
// 耳機是使用者提供的真實商品照，其餘還沒有真的商品照，先用淺灰色佔位。
// 每排都放 3 件商品，才能橫向捲動、露出下一張的邊緣
// 兩排商品混了有真的照片跟只有色塊佔位的項目，兩個欄位都設成 optional，
// 不然某一排剛好全部都沒有 image（或都沒有 color）時，TS 會把該欄位窄化
// 成 never，畫面上 "image" in p 判斷式就會編譯不過
type ExchangeProduct = {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  image?: string;
  color?: string;
};

// 還沒有真的商品照的項目統一用淺灰色佔位，不要每個各自配一個深色調，
// 佔位色本身不該帶出「這個商品是什麼顏色」的錯誤資訊
const PLACEHOLDER_COLOR = "#E5E7EB";
// 兩排商品都由低價排到高價：回饋能全額折抵的（$0）會排在最前面

export const TRENDING_PRODUCTS: ExchangeProduct[] = [
  {
    id: "dashixiong",
    name: "大師兄銷魂麵舖 麻辣粗麵 4 入裝",
    subtitle: "台灣排隊名店 · 4 入裝",
    price: 129,
    image: "/figma/v15-product-dashixiong.jpg",
  },
  {
    id: "wailan-power-bank",
    name: "威嵐隨行行動電源",
    subtitle: "3C 配件",
    price: 1290,
    image: "/products/ps5.jpg",
  },
  {
    id: "wailan-speaker",
    name: "威嵐藍牙喇叭",
    subtitle: "3C 配件",
    price: 2490,
    image: "/products/macallan-12.jpg",
  },
  {
    id: "power-bank-20w",
    name: "20W PD 快充行動電源 10000mAh",
    subtitle: "3C 配件",
    price: 8500,
    image: "/figma/product-power-bank-20w.jpg",
  },
  {
    id: "airpods-pro-2",
    name: "AirPods Pro 2",
    subtitle: "3C 配件",
    price: 12000,
    image: "/figma/product-airpods-pro-2.jpg",
  },
];

export const RECOMMENDED_PRODUCTS: ExchangeProduct[] = [
  {
    // 小額訂單：刷卡折抵後會低於最低請款金額，用來看結帳頁那段提示
    id: "coke-zero-single",
    name: "可口可樂 Zero 330ml 單罐",
    subtitle: "單罐嘗鮮",
    price: 30,
    image: "/products/coke-zero.jpg",
  },
  {
    id: "taiwan-tobacco-spicy-noodles",
    name: "台酒麻辣乾拌麵 椒麻醇香 4 入裝",
    subtitle: "台酒聯名 · 4 入裝",
    price: 150,
    image: "/figma/product-spicy-noodles.jpg",
  },
  {
    id: "wailan-wireless-charger",
    name: "威嵐無線充電盤",
    subtitle: "3C 配件",
    price: 990,
    image: "/products/plum-wine.jpg",
  },
  {
    id: "wailan-earbuds",
    name: "威嵐旗艦款主動降噪藍牙耳機",
    subtitle: "3C 配件",
    price: 4990,
    image: "/figma/product-wailan-earbuds.jpg",
  },
];

// 線上藏酒（瀏覽／可買）跟我的收藏（已持有）是兩份不同的清單，
// 沿用 v10 的分法：Product 是店裡陳列的酒，Holding 是使用者手上已經有的
export type WineType = "威士忌" | "高粱" | "白蘭地" | "紅酒" | "白酒";

export type WineProduct = {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  wineType: WineType;
  image: string;
  tag?: string;
};

export const WINE_SHOP_PRODUCTS: WineProduct[] = [
  {
    id: "macallan-12",
    name: "麥卡倫 12 年雪莉桶",
    subtitle: "2025 威士忌",
    price: 999,
    wineType: "威士忌",
    image: "/figma/product-macallan.png",
    tag: "NEW",
  },
  {
    id: "louve-cortez",
    name: "樂露芙 克羅茲-艾米塔吉紅酒",
    subtitle: "2025 紅酒",
    price: 921,
    wineType: "紅酒",
    image: "/figma/product-redwine.png",
    tag: "NEW",
  },
  {
    id: "wailan-flagship",
    name: "威嵐旗艦款美國單一麥芽威士忌",
    subtitle: "2025 威士忌",
    price: 1100,
    wineType: "威士忌",
    image: "/figma/product-whisky3.png",
  },
  {
    id: "wailan-cask",
    name: "威嵐啤酒桶過桶威士忌",
    subtitle: "2025 威士忌",
    price: 88200,
    wineType: "威士忌",
    image: "/figma/product-whisky4.png",
  },
];

export type WineHolding = {
  id: string;
  name: string;
  qty: number;
  currentValue: number;
  changePct: number;
  image: string;
};

export const WINE_HOLDINGS: WineHolding[] = [
  {
    id: "h1",
    name: "費維利酒莊武若園特級紅酒費維利酒莊武若園特級紅酒費維利…",
    qty: 99999,
    currentValue: 9999999,
    changePct: 100.5,
    image: "/figma/product-wine-collection.png",
  },
  {
    id: "h2",
    name: "費維利酒莊武若園特級紅酒費維利酒莊武若園特級紅酒費維利…",
    qty: 99999,
    currentValue: 9999999,
    changePct: 100.5,
    image: "/figma/product-wine-collection.png",
  },
  {
    id: "h3",
    name: "費維利酒莊武若園特級紅酒費維利酒莊武若園特級紅酒費維利…",
    qty: 99999,
    currentValue: 9999999,
    changePct: 100.5,
    image: "/figma/product-wine-collection.png",
  },
  {
    id: "h4",
    name: "費維利酒莊武若園特級紅酒費維利酒莊武若園特級紅酒費維利…",
    qty: 99999,
    currentValue: 9999999,
    changePct: 100.5,
    image: "/figma/product-wine-collection.png",
  },
];

export const WINE_HOLDINGS_TOTAL_VALUE = 1999999;
export const WINE_HOLDINGS_TOTAL_CHANGE_PCT = 100.5;

export const ACCOUNT_PROFILE = {
  handle: "Tonnychang",
  joined: "2025 年 11 月加入",
};

export const ACCOUNT_ROWS = [
  {
    key: "identity",
    icon: "/figma/icon-verified-user.svg",
    label: "身分驗證",
    trailing: "已驗證",
  },
  {
    key: "security",
    icon: "/figma/icon-shield-check.svg",
    label: "帳號與安全性",
  },
  { key: "payment", icon: "/figma/icon-wallet.svg", label: "收款與付款" },
  // 我的酒窖的入口在回饋頁「線上藏酒」右邊，帳號頁不放
  {
    key: "history",
    icon: "/figma/icon-clipboard-check.svg",
    label: "歷史交易紀錄",
  },
  { key: "referral", icon: "/figma/icon-community.svg", label: "推薦好友" },
  { key: "gifts", icon: "/figma/icon-gift.svg", label: "我的禮物" },
  { key: "prefs", icon: "/figma/icon-settings.svg", label: "偏好設定" },
];

export const ACCOUNT_ROWS_SECONDARY = [
  { key: "legal", icon: "/figma/icon-page.svg", label: "條款及隱私權" },
  { key: "feedback", icon: "/figma/icon-lightbulb.svg", label: "我有使用建議" },
];

export type Notification = {
  id: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
};

export const NOTIFICATIONS: Notification[] = [
  {
    id: "n1",
    title: "2025 Le Rouvre Crozes Hermitage 價格上漲",
    body: "從 TWD 525 上漲至 TWD 528",
    time: "14:53",
    unread: true,
  },
  {
    id: "n2",
    title: "你購買的酒品已全數媒合",
    body: "趕快去查看你得 2025 智能選品吧！",
    time: "09:34",
    unread: true,
  },
  {
    id: "n3",
    title: "開獎時間截止",
    body: "Dyson Supersonic HD17（雲霧紫）未能在期限內衝高好運，已退還你投入的回饋。",
    time: "7/27",
    unread: false,
  },
  {
    id: "n4",
    title: "午安",
    body: "有 1 個禮物掉下來了",
    time: "7/27",
    unread: false,
  },
  {
    id: "n5",
    title: "你申請轉出的回饋已成功入帳",
    body: "你申請轉出的回饋 500 已成功匯入你的銀行帳號，目前回饋餘額為 1。",
    time: "7/27",
    unread: false,
  },
];

// 帳號頁鈴鐺上的紅點數字，跟通知頁實際的未讀則數一致
export const UNREAD_NOTIFICATIONS = NOTIFICATIONS.filter(
  (n) => n.unread,
).length;

// ---- 我的禮物 ----
// 禮物是從天上空投下來的，拆開才知道裡面是回饋還是商品。
// 這頁上面報兩個數字（拆過幾個、總共值多少），中間是還沒拆的那一包，
// 下面直接條列拆過的每一筆，不再先分「哪一個活動的禮包」再點進去。
export type GiftRecord = {
  id: string;
  name: string;
  // 右邊那個數字：回饋是點數，商品是件數
  amount: number;
  time: string;
  kind: "reward" | "product";
};

export const GIFT_SUMMARY = {
  // 已拆禮物
  opened: 41,
  // 禮物總價值
  value: 1550,
  // 還沒拆的：一開始沒有，在兌換頁買了酒品盲盒才會多出禮物（跟帳號 tab 的紅點）
  unopened: 0,
};

const rewardRecords = (
  ids: string,
  rows: [amount: number, time: string][],
): GiftRecord[] =>
  rows.map(([amount, time], i) => ({
    id: `${ids}-${i}`,
    name: "回饋",
    amount,
    time,
    kind: "reward" as const,
  }));

// 由新到舊，整串就是這一頁下半部看到的東西
export const GIFT_RECORDS: GiftRecord[] = [
  {
    id: "whisky",
    name: "2023 威士忌新酒",
    amount: 1,
    time: "2021/05/19 11:23",
    kind: "product",
  },
  ...rewardRecords("r", [
    [500, "2021/05/19 11:23"],
    [100, "2021/05/18 20:41"],
    [50, "2021/05/17 09:12"],
    [50, "2021/05/16 18:05"],
    [50, "2021/05/15 12:37"],
    [50, "2021/05/14 21:20"],
    [50, "2021/05/13 10:08"],
    [50, "2021/05/12 19:55"],
    [20, "2021/05/11 08:30"],
    [20, "2021/05/10 17:44"],
    [20, "2021/05/09 13:19"],
    [10, "2021/05/08 22:02"],
  ]),
];

// 拆開一個禮物會拿到什麼。結果卡上的商品照是設計稿給的那張威士忌，
// 所以這裡固定用同一個獎品，不做隨機：獎品換了照片卻沒換，看起來更假。
export const GIFT_PRIZE = {
  qty: 1,
  unit: "瓶",
  name: "2023 經典威士忌",
  value: 1600,
};
