"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  cartCountOf,
  removeFromCart,
  setCartQty,
  type CartItem,
} from "../_lib/chat-storage";
import { REWARD_BALANCE } from "../_lib/mock-data";
import { isBlindBoxProduct } from "../_lib/blindbox";
import { isVoucher } from "../_lib/vouchers";
import { EASING } from "../_lib/page-transition";

// 結帳頁：從購物車頁的「立即結帳」或商品細節頁的「立即結帳」進來，
// 版型照現行 App 的結帳頁：白底、資訊分成幾塊淺灰卡（送至／回饋折抵／付款方式），
// 商品列可以勾選要不要這次結、調數量、備註規格，金額明細放在最後、不包在卡裡。
// 跟商品細節頁一樣用 portal 掛到 #v15-frame，才蓋得過 tabbar
const FREE_SHIP = 490;
const SHIP_FEE = 75;
// 刷卡的最低請款金額。折抵後要麼剛好 0（根本沒有要刷的錢），
// 要麼至少這個數，中間那段刷不出來
const CARD_MIN = 30;
const ADDRESS = {
  name: "kate chen",
  phone: "+886 933 587 430",
  full: "台北市內湖區瑞光路 335 號",
};
const CARD_LAST = "4242";

type SavedCard = { id: string; brand: "visa" | "master"; last4: string };

const BRAND_NAME: Record<SavedCard["brand"], string> = {
  visa: "Visa",
  master: "Mastercard",
};

// 現行 App 的金額寫法是 NT$119，數字跟 NT$ 之間不空格
const money = (n: number) => `NT$${n.toLocaleString()}`;

// 按下去的觸覺回饋：Android 走 navigator.vibrate；
// iOS Safari 沒有 vibrate，iOS 18 起點一下 switch 樣式的 checkbox 會震一下，借這個做
function haptic() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(12);
    return;
  }
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  label.appendChild(input);
  label.style.display = "none";
  document.body.appendChild(label);
  label.click();
  document.body.removeChild(label);
}
// 淺灰卡：現行版把頁面底色留白，資訊區塊自己是灰的
const CARD = "rounded-[14px] bg-[#f3f5f7]";
// 結帳頁上的深色動作鈕（全部折抵、改用匯款）。高度跟折抵輸入框一樣 48，
// 三顆長得一模一樣，不然放在同一頁上會看起來像三種不同等級的東西
const ACTION_BTN =
  "h-12 rounded-[12px] bg-[#1d2839] px-[18px] text-[15px] font-semibold text-white";
// 次要的那一顆：刻意差一個級距，不要跟上面那顆差一點點，
// 看起來像同一顆按鈕沒對齊
const ACTION_BTN_SM =
  "h-10 rounded-[10px] bg-[#1d2839] px-4 text-[14px] font-semibold text-white";
// 「修改」「更換」這類次要操作在現行版是青色，不是品牌紅
const LINK = "text-[15px] font-semibold text-[#00b8db]";

export default function Checkout({
  cart,
  initialMode,
  onlyId,
  onCartChange,
  onPaid,
  onClose,
}: {
  cart: CartItem[];
  // 從購物車進來的話，哪一組要結已經在那裡選好了，照著走就好。
  // 沒有的話（例如從票券頁直接結），才自己猜
  initialMode?: "voucher" | "goods";
  // 從商品頁按「直接結帳」進來的那一件。只有它預設是勾的，
  // 同一種的其他東西照樣列出來、可以自己補勾
  onlyId?: string;
  onCartChange: (cart: CartItem[]) => void;
  // 付款完成：只結掉有勾選的商品，沒勾的留在購物車。
  // 運費與折抵一起帶出去，外面要拿這些建訂單
  onPaid: (
    paidIds: string[],
    totals: {
      shipping: number;
      rewardUsed: number;
      payment: "card" | "transfer";
    },
  ) => void;
  onClose: () => void;
}) {
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  // 「直接結帳」是衝著一件東西來的，進來就該只結那一件：
  // 原本在購物車裡的其他東西不該被順手一起結掉。
  // 但它們還是列在這裡，想一起結就自己勾，不用退回購物車
  const [deselected, setDeselected] = useState<string[]>(() => {
    // 那一件不在購物車裡就當作沒指定，不然會變成一件都沒勾
    const only = cart.some((it) => it.card.id === onlyId) ? onlyId : undefined;
    return only
      ? cart.map((it) => it.card.id).filter((id) => id !== only)
      : [];
  });
  const [specs, setSpecs] = useState<Record<string, string>>({});
  // 進來預設不折抵（照正式 App）：要自己輸入或按「全部折抵」。
  // 「全部折抵」按鈕上的閃光跟 3% 標籤，就是為了這個空白的起點做的提示
  const [points, setPoints] = useState("");
  // 剛剛把他輸入的數字往下收過：收完要說一聲，他自己再動就不說了。
  // 存的是整句話不是旗標：原因要在改數字的那一刻就判斷完，
  // 等畫面重畫時輸入框已經是收好的值，再回頭推理只會推出「沒事發生」
  const [snapNote, setSnapNote] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<CartItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  // 按「全部折抵」時，按鈕右上的「3% 回饋」標籤飛起來、掉進底部列，
  // 落地的那一下底部列才冒出「+x 回饋」。起點記成相對整個結帳頁的位置
  const rootRef = useRef<HTMLDivElement>(null);
  const nudgeTagRef = useRef<HTMLSpanElement>(null);
  // 「改用匯款」那張卡上的數字：按下去也從這裡起飛，兩條路同一套動畫
  const transferTagRef = useRef<HTMLSpanElement>(null);
  // 折不動那塊的按鈕角上也掛一顆，按下去從那裡起飛
  const blockedTagRef = useRef<HTMLSpanElement>(null);
  const flyRef = useRef<HTMLSpanElement>(null);
  // 飛行標籤的文字層與「計算中」icon 層：起飛前文字淡出、標籤縮成圓、icon 轉起來
  const flyTextRef = useRef<HTMLSpanElement>(null);
  const flyIconRef = useRef<HTMLSpanElement>(null);
  const flySolidRef = useRef<HTMLSpanElement>(null);
  // 明細的「實付金額」那一列：它進到畫面裡，底部列就收起左邊、按鈕撐滿
  const payRowRef = useRef<HTMLDivElement>(null);
  const earnCardRef = useRef<HTMLDivElement>(null);
  const [payVisible, setPayVisible] = useState(false);
  // 底部列左邊「實付＋標籤」的實際內容寬度：拿來做寬度動畫，按鈕才會一次縮放到位
  const barLeftRef = useRef<HTMLDivElement>(null);
  const [barLeftW, setBarLeftW] = useState<number | null>(null);
  const earnPillRef = useRef<HTMLSpanElement>(null);
  // 落地時飛行標籤的寬度：底部的「+x 回饋」從這個寬度展開成整句
  const expandFrom = useRef<number | null>(null);
  // 備用落點：明細最後的「購物回饋 +x」
  const earnRowRef = useRef<HTMLSpanElement>(null);
  // phase：按下那一刻按鈕上標籤的漸層流到哪裡，飛行的那顆從同一格接著流，不會跳
  const [flight, setFlight] = useState<{ x: number; y: number; phase: number } | null>(null);
  // 每落地一次加一：明細那顆數字拿來當 key 重播彈出，底部標籤拿來觸發展開
  const [landed, setLanded] = useState(0);

  useEffect(() => {
    setFrame(document.getElementById("v15-frame"));
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = (text: string) => {
    setToast(text);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2000);
  };

  // ── 一次只結一種 ──────────────────────────────────────
  //
  // 票券是 3TEZ 開的、實體商品要備貨出貨，兩邊的訂單走不一樣的流程，
  // 所以一次只能結一種。
  //
  // 這個決定在購物車就做完了，結帳頁只負責照著結：另一種根本不列出來。
  // 把它列出來再壓淡、再附一段解釋，等於同一件事講兩次，
  // 而且會讓人以為這裡還能改。要改就回購物車改
  const kindOf = (it: CartItem) =>
    isVoucher(it.card.id) ? "voucher" : "goods";
  const mode: "voucher" | "goods" =
    initialMode ?? (cart.length > 0 ? kindOf(cart[cart.length - 1]) : "goods");
  // 這次要結的那一種。另一種留在購物車，這裡不提：
  // 上一頁就是購物車，回去就看得到，不用在結帳頁旁白
  // 直接結帳進來的那一件排在最上面：一進來第一眼就該看到自己要買的東西，
  // 不是一排沒勾的別的。用排序不是捲動，捲動會從半空中開始，
  // 連「訂單商品」那條標題都看不到
  const items = cart
    .filter((it) => kindOf(it) === mode)
    .sort((a, b) =>
      a.card.id === onlyId ? -1 : b.card.id === onlyId ? 1 : 0,
    );

  const isSelected = (id: string) => !deselected.includes(id);
  const selectedItems = items.filter((it) => isSelected(it.card.id));
  // 這次要結的有酒品盲盒，就要先勾「我已年滿 18 歲」
  const needAdult = selectedItems.some((it) => isBlindBoxProduct(it.card.id));
  const [adult, setAdult] = useState(false);
  // 付款方式：刷卡或匯款。匯款是訂單成立後才去轉帳，所以不是「現在付錢」，
  // 按鈕的字跟卡上的說明都要跟著換
  const [method, setMethod] = useState<"card" | "transfer">("card");
  const [picking, setPicking] = useState(false);
  // 存著的信用卡。可以移除，移光了付款方式就只剩匯款
  const [cards, setCards] = useState<SavedCard[]>([
    { id: "c1", brand: "visa", last4: CARD_LAST },
    { id: "c2", brand: "master", last4: "8831" },
  ]);
  const [cardId, setCardId] = useState<string | null>("c1");
  const card = cards.find((c) => c.id === cardId) ?? cards[0];
  // 移除卡片：拿掉的是正在用的那張，就換下一張；一張都不剩就改成匯款
  const removeCard = (id: string) => {
    const left = cards.filter((c) => c.id !== id);
    setCards(left);
    if (id !== cardId) return;
    setCardId(left[0]?.id ?? null);
    if (left.length === 0) setMethod("transfer");
  };
  const cartCount = cartCountOf(items);
  const subtotal = selectedItems.reduce(
    (sum, it) => sum + it.card.price * it.qty,
    0,
  );
  // 全部都是電子票券的話沒有寄送這件事：不收運費、也不用填地址，
  // 兌換碼直接開到帳號裡
  const allVouchers =
    selectedItems.length > 0 && selectedItems.every((it) => isVoucher(it.card.id));
  // 這筆有沒有票券。票券買了就不能自己退，這件事要在付款前講，
  // 不是等他想退的時候才發現。只要有一件是票券就要講，不必整筆都是
  const hasVoucher = selectedItems.some((it) => isVoucher(it.card.id));
  // 只要有用回饋折抵（多少都行）這筆就免運。
  // 所以回饋最多折到商品金額：一折下去運費就沒了，不會有「折運費」這回事
  const balance = Math.floor(REWARD_BALANCE);
  const transferCap = Math.floor(Math.min(balance, subtotal));
  // 整筆折光那條路要回饋真的夠才存在。不夠的話不能拿它當選項講，
  // 「只能整筆折抵」對一個只有 10 點的人是一句做不到的話
  const canRedeemAll = subtotal > 0 && transferCap >= subtotal;
  // 刷卡的上限：折抵後剛好 0 是可以的（沒有要刷的錢），不然得留 CARD_MIN 給卡。
  // 重點是算出一個上限而不是整個擋掉：多數訂單根本碰不到這條線，
  // 真的碰到的也還折得掉一部分，不會變成「有回饋卻完全不能用」
  const cardCap = canRedeemAll
    ? subtotal
    : Math.max(0, Math.min(balance, subtotal - CARD_MIN));
  const maxRedeem = method === "transfer" ? transferCap : cardCap;
  // 刷卡可以折的不是一條連續的線，中間有一段空的：折到剩 1 到 29 元刷不出來。
  // 所以落在那一段的數字要往下收到「剩 30」，不是直接吃掉。
  // 只有一毛都折不了的時候才出來講話。折得了一部分的訂單不提醒：
  // 上限已經寫在「本筆可折抵」那行，再加一句等於每筆都在解釋一件他沒損失的事。
  // 兩種方式的差額想比較的話，付款方式的 sheet 上每一列都標著
  const legalRedeem = (n: number) => {
    const v = Math.min(Math.max(n, 0), transferCap);
    if (method === "transfer") return v;
    // 整筆折光：沒有要刷的錢，最低請款金額就不適用
    if (canRedeemAll && v >= subtotal) return subtotal;
    return Math.min(v, Math.max(0, subtotal - CARD_MIN));
  };
  const typed = parseInt(points, 10) || 0;
  const reward = legalRedeem(typed);
  // 數字被改掉的原因有兩種，講錯了比不講更糟：
  // 一種是他要折的超過這筆本來就能折的（回饋不夠或商品金額不夠），
  // 一種是刷卡那條下限把他壓下來的。拿「匯款的話會折多少」來比就分得出來
  // 同一個數字拿匯款去折會折到多少：跟實際折到的一比，就知道是誰把他壓下來的
  const wouldRedeem = Math.min(Math.max(typed, 0), transferCap);
  const freeByAmount = allVouchers || subtotal >= FREE_SHIP || subtotal === 0;
  // 金額沒到門檻、是靠回饋折抵才免運的
  const freeByReward = !freeByAmount && reward > 0;
  const freeShip = freeByAmount || freeByReward;
  const ship = freeShip ? 0 : SHIP_FEE;
  const total = subtotal + ship;
  const payable = total - reward;
  // 輸入的數字不能超過上限，也不能落在刷不出來的那一段。
  // 換成刷卡讓上限變小時，框裡的舊數字要跟著降，不然畫面上寫 240、
  // 實際只折 220，他會以為我們少算了。
  // 數字被改掉是會嚇到人的事，所以同時留一句話說為什麼，下次編輯就收掉
  useEffect(() => {
    if (typed === 0 || reward === typed) return;
    setPoints(reward > 0 ? String(reward) : "");
    // 四句都是「先講結果，再講條件」：他剛看到數字自己變了，
    // 第一個問題是「現在變成怎樣」，不是「規則是什麼」。
    // 條件統一寫成「信用卡付款金額需滿 X」，跟下面折不動那塊同一種講法，
    // 同一條規則在這個畫面上只能有一種說法
    setSnapNote(
      // 超過這筆本來就能折的：跟刷卡無關，講上限就好
      reward === wouldRedeem
        ? `這筆最多折抵 ${reward.toLocaleString()}`
        : reward > 0
          ? `已改成折抵 ${reward.toLocaleString()}，信用卡付款金額需滿 ${money(CARD_MIN)}`
          : canRedeemAll
            ? `這筆只能整筆折抵，信用卡付款金額需滿 ${money(CARD_MIN)}`
            // 回饋不夠整筆折光，「整筆折抵」就不是他做得到的事，不能拿來當選項。
            // 也不寫「你的回饋不夠」：那句在怪人，陳述事實就好。
            // 前半講他現在能做什麼，後半講為什麼，跟上面兩句同一個句型
            : `改用匯款可以折抵，信用卡付款金額需滿 ${money(CARD_MIN)}`,
    );
  }, [typed, reward, wouldRedeem, canRedeemAll]);

  // ── 購物 3% 回饋（phase 2）────────────────────────────
  //
  // 商品金額的 3% 分 365 天入帳。兩條路都算：整筆用回饋付（實付 0），
  // 或是用匯款付。刷卡沒折滿才是唯一拿不到的情況。
  // 票券不適用：它沒有「已送達＋七天鑑賞期」這段，起算點不存在
  const earn = Math.round(subtotal * 0.03 * 100) / 100;
  const earnText = earn.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const earnApplies = mode === "goods" && subtotal > 0;
  // 已折滿 → 標籤確認拿到；回饋夠但還沒折滿 → 「全部折抵」按鈕閃光提示；
  // 回饋不夠整筆折抵就什麼都不講
  const earnFull = earnApplies && (payable === 0 || method === "transfer");
  const earnNudge = earnApplies && !earnFull && REWARD_BALANCE >= subtotal;
  // 回饋不夠整筆折抵的人，以前這筆就是拿不到 3%，現在匯款是他唯一的路。
  // 折得滿的人不給這一句：他按鈕上已經掛著「3% 回饋」，兩個提示會互相搶
  const earnByTransfer =
    earnApplies && !earnFull && REWARD_BALANCE < subtotal;

  // 明細最後一塊整個進到畫面裡時，底部操作列左邊的「實付」收起來，
  // 金額改寫進按鈕裡、按鈕撐滿（照現行版）。
  // 有「這筆訂單賺 +x」卡時等滑到那張卡才收，免得底部的免運、+x 還沒看完就消失；
  // 沒有那張卡就看「實付金額」那列
  const hasItems = cart.length > 0;
  useEffect(() => {
    const row = (earnFull ? earnCardRef.current : null) ?? payRowRef.current;
    const sc = scrollRef.current;
    if (!row || !sc) return;
    const io = new IntersectionObserver(
      ([e]) => setPayVisible(e.intersectionRatio > 0.99),
      { root: sc, threshold: [0, 0.5, 1] },
    );
    io.observe(row);
    return () => io.disconnect();
  }, [frame, hasItems, earnFull]);

  // 起飛：等底部列的「+x 回饋」排好位置（這時還是透明的）再量終點。
  // 分三段：①「3% 回饋」往右邊收成一顆紅色小圓（貼著按鈕角收，位置不跑掉），
  //   裡面數字開始跑，像在算這筆能拿多少，停一下
  // ② 拋物線掉進底部列 ③ 落地後底部的「+x 回饋」從小圓展開成整句（見下一個 effect）
  useLayoutEffect(() => {
    if (!flight) return;
    const root = rootRef.current;
    const fly = flyRef.current;
    const text = flyTextRef.current;
    const icon = flyIconRef.current;
    // 落地那一刻才震：觸感對上「標籤掉進來」，跟回饋分頁數字跑完才震同一種語言
    const land = () => {
      haptic();
      setFlight(null);
      setLanded((n) => n + 1);
    };
    // 落點是底部列的「+x 回饋」。飛行期間底部列左邊那塊不收（見下方 collapsed），
    // 只有一開始就已經收起來（捲到底）才改落到明細的「購物回饋 +x」
    const pill = earnPillRef.current;
    const pillShown = !!pill && pill.getBoundingClientRect().width > 0;
    const target = pillShown ? pill : earnRowRef.current;
    if (!root || !fly || !text || !icon || !target) return land();
    if (target.getBoundingClientRect().width === 0) return land();

    let anim: Animation | null = null;
    let hold: number | null = null;
    const MORPH = 260;
    // 數字跑多久才掉下去：夠看出「在算」，又不會拖
    const HOLD = 320;
    const W = fly.offsetWidth;
    const D = fly.offsetHeight;
    const ease = "cubic-bezier(.4,0,.2,1)";
    // 靠右縮：寬度變窄的同時往右推同樣的距離，右邊緣不動
    const shrink = fly.animate(
      [
        { width: `${W}px`, marginLeft: "0px" },
        { width: `${D}px`, marginLeft: `${W - D}px` },
      ],
      { duration: MORPH, easing: ease, fill: "forwards" },
    );
    const textOut = text.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: MORPH * 0.55,
      fill: "forwards",
    });
    const iconIn = icon.animate(
      [
        { opacity: 0, transform: "scale(.5)" },
        { opacity: 1, transform: "scale(1)" },
      ],
      { delay: MORPH * 0.45, duration: MORPH * 0.55, easing: ease, fill: "forwards" },
    );
    // 漸層在縮的前半段退成實心紅，數字出現時已經是單色
    const solid = flySolidRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: MORPH * 0.5,
      fill: "forwards",
    });
    shrink.onfinish = () => {
      hold = window.setTimeout(drop, HOLD);
    };
    const drop = () => {
      // 縮完才量：標籤變成小圓了，中心點跟著移
      const t = target.getBoundingClientRect();
      const f = fly.getBoundingClientRect();
      // 底部標籤比較矮：落地時縮到跟它一樣高，接手時才不會跳一下
      const endScale = pillShown ? t.height / fly.offsetHeight : 1;
      const narrowW = fly.offsetWidth * endScale;
      // 落到底部標籤時，對準它「還是窄的時候」的中心（它會從左邊展開）
      const tx = pillShown ? t.left + narrowW / 2 : t.left + t.width / 2;
      const dx = tx - (f.left + f.width / 2);
      const dy = t.top + t.height / 2 - (f.top + f.height / 2);
      // 照拋物線走：水平等速、垂直受重力（y = a·t² + b·t）。
      // 先輕輕往上拋一小段（H），到頂點自然變慢，再順順地加速落下。
      // 解 y(1) = dy 且最高點高 H，得到 a、b；dy 是負的（終點在上面）就不拋
      const H = 26;
      const b = -2 * H - 2 * Math.sqrt(Math.max(0, H * H + H * dy));
      const a = dy - b;
      const STEPS = 24;
      const frames = Array.from({ length: STEPS + 1 }, (_, i) => {
        const p = i / STEPS;
        const x = dx * p;
        const y = a * p * p + b * p;
        // 輕微放大、轉一點點，最後 30% 縮到底部標籤的高度
        const k = Math.max(0, (p - 0.7) / 0.3);
        const scale =
          1 +
          0.08 * Math.sin(Math.PI * Math.min(p / 0.7, 1)) +
          (endScale - 1) * k * k * (3 - 2 * k);
        const rot = -6 * Math.sin(Math.PI * p);
        return {
          transform: `translate(${x}px, ${y}px) rotate(${rot}deg) scale(${scale})`,
        };
      });
      anim = fly.animate(frames, {
        duration: 640,
        easing: "cubic-bezier(.35,0,.65,1)",
        fill: "forwards",
      });
      anim.onfinish = () => {
        expandFrom.current = pillShown ? narrowW : null;
        land();
      };
    };
    return () => {
      if (hold) window.clearTimeout(hold);
      shrink.cancel();
      textOut.cancel();
      iconIn.cancel();
      solid?.cancel();
      anim?.cancel();
    };
  }, [flight]);

  // 落地：底部的「+x」從那顆小圓的寬度展開成完整標籤，從實心紅轉成白底紅框紅字
  useLayoutEffect(() => {
    const from = expandFrom.current;
    expandFrom.current = null;
    const pill = earnPillRef.current;
    if (from === null || !pill) return;
    const full = pill.getBoundingClientRect().width;
    // 用 clip-path 從右邊裁掉來做「展開」，排版寬度不變：
    // 位置在折抵那一下就已經留好，落地時按鈕不會再被推一次
    const cut = Math.max(0, full - from);
    const a = pill.animate(
      [
        // 字從透明開始浮現：剛落地時只是一顆紅色小圓，不會露出被裁掉的半截字
        {
          clipPath: `inset(0 ${cut}px 0 0 round 999px)`,
          backgroundColor: "#ff3b3b",
          color: "rgba(255,59,59,0)",
        },
        {
          clipPath: "inset(0 0px 0 0 round 999px)",
          backgroundColor: "#ffffff",
          color: "#ff3b3b",
        },
      ],
      { duration: 380, easing: "cubic-bezier(.2,.9,.3,1.1)" },
    );
    return () => a.cancel();
  }, [landed]);

  // 從畫面上某個元素起飛：按「全部折抵」是按鈕角上的標籤，
  // 按「改用匯款」是那張卡上的數字。回傳有沒有真的飛起來
  const startFlight = (el: HTMLElement | null) => {
    const root = rootRef.current;
    if (!root || !el) return false;
    const b = el.getBoundingClientRect();
    if (b.width === 0) return false;
    const r = root.getBoundingClientRect();
    // 標籤身上的漸層流到哪一格，飛行的那顆從同一格接著流，顏色不會跳。
    // 匯款那張卡上沒有這個動畫，接 0 就好
    const flow = el
      .getAnimations()
      .find((a) => (a as CSSAnimation).animationName === "earnFlow");
    setFlight({
      x: b.left - r.left,
      y: b.top - r.top,
      phase: Number(flow?.currentTime ?? 0),
    });
    return true;
  };

  const redeemAll = () => {
    // 只有標籤在、而且這一按會折滿（拿得到 3%）才飛
    const willFly =
      earnNudge && maxRedeem >= subtotal && startFlight(nudgeTagRef.current);
    // 有飛行動畫：等落地才震（見 land）；沒有飛行：按下就震，不然完全沒觸感
    if (!willFly) haptic();
    // 按鈕給的本來就是合法的上限，不要讓它觸發「已改成折抵 X」那句
    setSnapNote(null);
    setPoints(String(maxRedeem));
  };

  // 底部列左邊那塊（實付＋標籤）在明細的實付金額出現在畫面裡時收起來、按鈕撐滿。
  // 例外：3% 標籤飛行中不收，落點不能在半空中消失
  const collapsed = payVisible && !flight;

  // 「折抵／應付」那列收回去的時候還要顯示最後一次的數字
  const lastRewardRow = useRef({ reward: 0 });
  if (reward > 0) lastRewardRow.current = { reward };
  const rewardRow = lastRewardRow.current;
  // 進頁面後才出現的「免運」才播長出來的動畫
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);

  // 量左邊內容的寬度（標籤出現、金額變動都會重量）
  useEffect(() => {
    const el = barLeftRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBarLeftW(el.offsetWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [frame, hasItems]);

  const toggleSelect = (id: string) =>
    setDeselected((d) =>
      d.includes(id) ? d.filter((x) => x !== id) : [...d, id],
    );

  const changeQty = (it: CartItem, delta: number) => {
    const next = it.qty + delta;
    if (next < 1) {
      setRemoveTarget(it);
      return;
    }
    onCartChange(setCartQty(cart, it.card.id, next));
  };

  if (!frame) return null;

  return createPortal(
    <div
      ref={rootRef}
      // 疊在購物車（60）與商品細節頁（70）之上：
      // 從哪裡進來的那一層就留在底下不收，返回時直接露出來，不用重建
      className="absolute inset-0 z-[75] flex flex-col bg-white"
      style={{ animation: "fadeIn 200ms ease" }}
    >
      <div className="h-[env(safe-area-inset-top)] shrink-0 sm:h-10" />
      {/* 標題置中，返回鍵壓在左邊 */}
      <div className="relative flex shrink-0 items-center justify-center px-[18px] py-4">
        <button
          onClick={onClose}
          aria-label="返回"
          className="absolute left-3 flex size-[34px] items-center justify-center rounded-[9px] text-gray-800"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
        <p className="text-[17px] font-bold text-gray-800">結帳</p>
      </div>

      <div
        ref={scrollRef}
        className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain bg-white px-4 pb-5"
      >
        {cart.length === 0 ? (
          <p className="px-5 py-[60px] text-center text-[14px] text-[#a1a5ac]">
            購物車是空的
          </p>
        ) : (
          <>
            <div className="flex items-center justify-between py-3.5">
              <p className="flex items-center gap-2 text-[16px] font-bold text-gray-800">
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 7h18v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
                  <path d="M3 7l2-4h14l2 4" />
                </svg>
                訂單商品
              </p>
              <p className="text-[13px] text-[#a1a5ac]">{cartCount} 件商品</p>
            </div>

            {items.map((it, i) => {
              const sel = isSelected(it.card.id);
              return (
                <div
                  key={it.card.id}
                  className="py-4"
                  style={{
                    borderBottom:
                      i < items.length - 1 ? "1px solid #eef0f1" : "none",
                  }}
                >
                  {/* 勾選、縮圖、內容三欄；品名、金額、數量、備註規格都在第三欄裡，
                      所以它們的左緣對齊同一條線（照現行 App 的結帳頁） */}
                  <div className="flex gap-2.5">
                    <button
                      onClick={() => toggleSelect(it.card.id)}
                      aria-label={sel ? "這次不結" : "這次要結"}
                      aria-pressed={sel}
                      className="mt-[5px] flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors"
                      style={{
                        borderColor: sel ? "#ff5050" : "#cfd3d8",
                        background: sel ? "#ff5050" : "transparent",
                      }}
                    >
                      {sel && (
                        <svg
                          width="11"
                          height="11"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="white"
                          strokeWidth="3.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                      )}
                    </button>
                    <div
                      role="img"
                      aria-label={it.card.name}
                      className="size-11 shrink-0 rounded-[8px] bg-[#f0f2f4] bg-cover bg-center transition-opacity"
                      style={{
                        backgroundImage: it.card.image
                          ? `url('${it.card.image}')`
                          : undefined,
                        opacity: sel ? 1 : 0.45,
                      }}
                    />
                    <div
                      className="min-w-0 flex-1 transition-opacity"
                      style={{ opacity: sel ? 1 : 0.45 }}
                    >
                      <p className="line-clamp-2 text-[16px] leading-[1.35] text-gray-800">
                        {it.card.name}
                      </p>
                      {/* 金額跟單價一組在左，數量加減在右，兩者垂直置中對齊 */}
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[21px] font-bold leading-7 text-gray-800">
                            {money(it.card.price * it.qty)}
                          </p>
                          <p className="mt-0.5 text-[15px] text-[#a1a5ac]">
                            {money(it.card.price)} / {it.qty} 個
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center overflow-hidden rounded-full border border-[#dfe2e6]">
                          <button
                            onClick={() => changeQty(it, -1)}
                            aria-label="減少數量"
                            className="flex size-[42px] items-center justify-center text-gray-500"
                          >
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                            >
                              <path d="M5 12h14" />
                            </svg>
                          </button>
                          <span className="min-w-[26px] text-center text-[16px] font-semibold text-gray-800">
                            {it.qty}
                          </span>
                          <button
                            onClick={() => changeQty(it, 1)}
                            aria-label="增加數量"
                            className="flex size-[42px] items-center justify-center text-gray-500"
                          >
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                            >
                              <path d="M12 5v15M5 12h14" />
                            </svg>
                          </button>
                        </div>
                      </div>
                      <input
                        value={specs[it.card.id] ?? ""}
                        onChange={(e) =>
                          setSpecs((s) => ({
                            ...s,
                            [it.card.id]: e.target.value,
                          }))
                        }
                        placeholder="＋ 備註規格"
                        className="mt-3 h-12 w-full rounded-[10px] bg-[#f3f5f7] px-4 text-[15px] text-gray-800 outline-none placeholder:text-[#a1a5ac]"
                        style={{ opacity: sel ? 1 : 0.45 }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}

            {!allVouchers && (
            <button
              onClick={() => showToast("地址編輯這版還沒做")}
              className={`${CARD} mt-4 block w-full p-4 text-left`}
            >
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 text-[15px] font-semibold text-gray-800">
                  <svg
                    width="19"
                    height="19"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M2.5 7.5h10v9h-10Z" />
                    <path d="M12.5 10.5h4l3 3v3h-7Z" />
                    <circle cx="6" cy="18" r="1.6" />
                    <circle cx="16.5" cy="18" r="1.6" />
                  </svg>
                  送至
                </p>
                <span className={LINK}>修改</span>
              </div>
              <p className="mt-3 text-[16px] font-semibold text-gray-800">
                {ADDRESS.name}
                <span className="font-normal text-gray-500">
                  {" "}
                  · {ADDRESS.phone}
                </span>
              </p>
              <p className="mt-[5px] text-[15px] leading-[1.4] text-gray-500">
                {ADDRESS.full}
              </p>
            </button>
            )}

            {/* 付款方式排在回饋折抵前面：能折多少是付款方式決定的，
                原因要先出現，走到折抵時數字才是算得準的最終數字，
                不會先給一個樂觀的數字再縮水。
                整筆都用回饋付掉了（實付 0）就沒有要付的錢：付款方式反灰、不能點 */}
            <div
              className={`${CARD} mt-3 p-4 transition-opacity duration-200 ${payable === 0 ? "pointer-events-none opacity-40" : ""}`}
            >
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 text-[15px] font-semibold text-gray-800">
                  <svg
                    width="19"
                    height="19"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
                    <path d="M2.5 10h19" />
                  </svg>
                  付款方式
                </p>
                <button onClick={() => setPicking(true)} className={LINK}>
                  更換
                </button>
              </div>

              {/* 卡上只講現在選的那個，要換的話由下面那張 sheet 處理 */}
              <div className="mt-3.5 flex items-center gap-3">
                {method === "card" && card ? (
                  <>
                    <CardMark brand={card.brand} />
                    <span className="text-[16px] text-gray-800">
                      {BRAND_NAME[card.brand]} ···· {card.last4}
                    </span>
                  </>
                ) : (
                  <>
                    <TransferMark />
                    <span className="text-[16px] text-gray-800">匯款</span>
                  </>
                )}
              </div>

              {/* 刷卡講的是跨國手續費，匯款講的是錢還沒付：
                  兩件事都是「按下去之後會發生什麼」，所以放同一個位置 */}
              {/* 不再給它自己的驚嘆號圖示：這一塊直著看下來本來有三個
                  大小不一樣的圖示（標題 19、卡別 34、驚嘆號 14），後面的字
                  就落在三個不同的位置，看起來很亂。
                  這句話講的是上面那一列的付款方式，所以縮排掛在它底下，
                  跟卡號切齊，整塊就只剩「圖示欄｜內容欄」兩欄 */}
              <p className="ml-[46px] mt-2 text-[14px] leading-[1.5] text-[#8a9099]">
                {method === "card"
                  ? "本筆交易為跨國交易，發卡銀行可能加收國外交易手續費；此費用由發卡銀行收取，非本店收取。"
                  : "訂單成立後會提供匯款帳號，收到款項才會開始處理這筆訂單。"}
              </p>
            </div>

            {/* 回饋不夠整筆折抵的人，刷卡這筆就是 0 回饋，而他不會自己想到
                換個付款方式可以拿到。貼在付款方式那塊下面、不包進去：
                它不是付款方式的一部分，是看完那塊之後的一句提議，
                而且在折抵區之前就看得到。講的是他會拿到多少，不是規則 */}
            {/* 收起來的時候用高度動畫，不要整塊瞬間不見：他剛按下按鈕，
                畫面上同時有東西在飛，再加一下跳動就看不清楚發生什麼事。
                條件拆成「掛著」跟「打開」兩層，內容留在原地慢慢收 */}
            {earnApplies && REWARD_BALANCE < subtotal && maxRedeem > 0 && (
              <div
                className="grid"
                style={{
                  gridTemplateRows: earnByTransfer ? "1fr" : "0fr",
                  // 晚 160ms 再收：讓標籤先縮成小圓離開這張卡，
                  // 卡才跟著闔上。兩件事同時發生會看成「畫面跳了一下」
                  transition:
                    "grid-template-rows 320ms cubic-bezier(.3,0,.2,1) 160ms",
                }}
              >
                <div className="min-h-0 overflow-hidden">
                  <div
                    className="mt-3 flex items-center gap-3 rounded-[12px] bg-[#f3f5f7] px-3.5 py-3"
                    style={{
                      opacity: earnByTransfer ? 1 : 0,
                      transform: earnByTransfer
                        ? "translateY(0)"
                        : "translateY(-8px)",
                      transition:
                        "opacity 220ms ease 160ms, transform 300ms cubic-bezier(.3,0,.2,1) 160ms",
                    }}
                  >
                    <img
                      src="/figma/reward-icon-hero.svg"
                      alt=""
                      className="size-7 shrink-0"
                    />
                    <p className="min-w-0 flex-1 text-[14px] leading-[1.5] text-gray-800">
                      用匯款付，這筆賺{" "}
                      {/* 起飛點：按下去這一串變成紅色小圓、裡面數字開始跑，
                          掉進底部列才展開成金額。先把答案寫在這裡的話，
                          那段「正在算」就只是在重播一個他已經看到的數字 */}
                      {/* 不給紅字：這塊已經有紅色的回饋圖示，再加紅字、
                          粉紅底，旁邊又是青色連結，一塊小東西上四種顏色太花。
                          用粗體撐住重點就夠，顏色留給真的要跳出來的地方 */}
                      <span
                        ref={transferTagRef}
                        className="whitespace-nowrap font-semibold text-gray-900"
                      >
                        3% 回饋
                      </span>
                    </p>
                    {/* 這是一句提議，不是這一頁要他做的事：用文字連結，
                        不要再放一顆跟「全部折抵」一樣重的深色按鈕來搶 */}
                    <button
                      onClick={() => {
                        if (!startFlight(transferTagRef.current)) haptic();
                        setMethod("transfer");
                      }}
                      className={`${LINK} shrink-0 active:opacity-60`}
                    >
                      改用匯款
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className={`${CARD} mt-3 p-4`}>
              <p className="flex items-center gap-2 text-[15px] font-semibold text-gray-800">
                {/* 疊起來的硬幣，線條跟「送至」「付款方式」的 icon 同一套 */}
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <ellipse cx="12" cy="6" rx="7" ry="3" />
                  <path d="M5 6v4c0 1.66 3.13 3 7 3s7-1.34 7-3V6" />
                  <path d="M5 10v4c0 1.66 3.13 3 7 3s7-1.34 7-3v-4" />
                  <path d="M5 14v4c0 1.66 3.13 3 7 3s7-1.34 7-3v-4" />
                </svg>
                回饋折抵
              </p>
              {/* 講「這筆能折多少」不講「帳戶有多少」：他當下要決定的是這一筆。
                  現行 App 只顯示整數的可用回饋（小數不能拿來折）。
                  一點都折不了時不寫「本筆可折抵 0」：0 讀起來就是「你沒有東西可以用」，
                  正是要避免的那種感覺，下面那塊已經把原因跟出路講完了 */}
              {maxRedeem > 0 && (
                <p className="mt-1.5 text-[14px] text-[#6b7280]">
                  本筆可折抵 {maxRedeem.toLocaleString()}
                </p>
              )}
              {maxRedeem === 0 && balance > 0 && subtotal > 0 ? (
                /* 一點都折不了的時候不要留一個按不動的輸入框：灰掉的控制項
                   不會告訴任何人為什麼，而他永遠不會自己猜到「換付款方式就好」。
                   把原因跟出路放在同一個地方，一按就通 */
                <div className="mt-3 flex items-center gap-3 rounded-[12px] bg-white px-3.5 py-3">
                  {/* 一路砍到剩兩件事：規則，跟出路。
                      「這筆折抵後不足 NT$30」是「需滿 NT$30」的必然結果，不用講；
                      3% 交給按鈕角上的標籤；「使用回饋折抵」的「使用回饋」是廢話，
                      這一整塊的標題就叫回饋折抵。
                      「改用」跟按鈕上同字，但少了它句子會變成在描述匯款這個方式，
                      有「改」才是在叫他換一個 */}
                  <p className="min-w-0 flex-1 text-[14px] leading-[1.6] text-[#6b7280]">
                    {`信用卡付款金額需滿 ${money(CARD_MIN)}，改用匯款就能折抵`}
                  </p>
                  {/* 跟文案並排的小按鈕：這塊是在解釋為什麼不能折，
                      按鈕是順手給的出路，不該自己佔一行變成主要動作。
                      並排之後跟上面那張「用匯款付」的提示卡也是同一個版型 */}
                  <button
                    onClick={() => {
                      if (!startFlight(blockedTagRef.current)) haptic();
                      setMethod("transfer");
                    }}
                    className={`${ACTION_BTN_SM} relative shrink-0 active:opacity-80`}
                  >
                    改用匯款
                    {/* 跟「全部折抵」那顆同一個做法：提示做在解法本身上，
                        不另外寫一段話。按下去這顆就是起飛點 */}
                    {earnApplies && (
                      <span
                        ref={blockedTagRef}
                        className="earn-flow tag-enter absolute -right-2 -top-3 whitespace-nowrap rounded-full px-2.5 py-[5px] text-[12px] font-bold leading-none text-white"
                      >
                        3% 回饋
                      </span>
                    )}
                  </button>
                </div>
              ) : (
              <div className="mt-3 flex gap-2.5">
                {/* 有輸入值時右側出現清除鍵（照現行 App） */}
                <div className="relative min-w-0 flex-1">
                  <input
                    value={points}
                    onChange={(e) => {
                      setSnapNote(null);
                      setPoints(e.target.value.replace(/[^\d]/g, ""));
                    }}
                    inputMode="numeric"
                    placeholder="輸入折抵回饋"
                    className="h-12 w-full rounded-[12px] border border-[#e3e6ea] bg-white pl-3.5 pr-11 text-[15px] text-gray-800 caret-[#ff5050] outline-none placeholder:text-[#a1a5ac]"
                  />
                  {points !== "" && (
                    <button
                      onClick={() => {
                        setSnapNote(null);
                        setPoints("");
                      }}
                      aria-label="清除折抵回饋"
                      className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center text-gray-800"
                    >
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      >
                        <circle cx="12" cy="12" r="9.5" />
                        <path d="m9 9 6 6M15 9l-6 6" />
                      </svg>
                    </button>
                  )}
                </div>
                {/* 回饋夠整筆折抵、但還沒折滿：提示做在解法本身上，
                    按鈕右上角掛「3% 回饋」，標籤上掃一道光，不另外寫一段話 */}
                {/* 已經折到上限就沒東西可按了：反灰、不能點（也不會再震），
                    自己改數字或清除後恢復 */}
                <button
                  onClick={redeemAll}
                  disabled={reward >= maxRedeem}
                  className={`${ACTION_BTN} relative shrink-0 transition-opacity duration-200 disabled:opacity-40`}
                >
                  全部折抵
                  {earnNudge && (
                    <span
                      ref={nudgeTagRef}
                      className="earn-flow tag-enter absolute -right-2 -top-3 whitespace-nowrap rounded-full px-2.5 py-[5px] text-[12px] font-bold leading-none text-white"
                    >
                      3% 回饋
                    </span>
                  )}
                </button>
              </div>
              )}
              {/* 數字被往下收的時候講一次為什麼。常駐的提醒會變成每筆訂單
                  都在解釋一件沒發生的事，所以只在真的改動他的輸入時出現 */}
              {snapNote && (
                <p className="mt-2.5 text-[13px] leading-[1.5] text-[#a1a5ac]">
                  {snapNote}
                </p>
              )}
              {/* 輸入框下方只留紅字折抵，應付金額看底部列 */}
              {/* 輸入折抵金額時，「折抵／應付」這列由上往下推出來（高度從 0 長開、字往下滑進來）；
                  清空時反過來收回去，收的過程沿用最後一次的數字，字不會先消失 */}
              <div
                className="grid"
                style={{
                  gridTemplateRows: reward > 0 ? "1fr" : "0fr",
                  transition: "grid-template-rows 280ms cubic-bezier(.3,0,.2,1)",
                }}
              >
                <div className="min-h-0 overflow-hidden">
                  <div
                    className="flex items-center justify-between pt-2.5 text-[15px]"
                    style={{
                      opacity: reward > 0 ? 1 : 0,
                      transform: reward > 0 ? "translateY(0)" : "translateY(-10px)",
                      transition:
                        "opacity 220ms ease, transform 280ms cubic-bezier(.3,0,.2,1)",
                    }}
                  >
                    <span className="text-[#ff5050]">折抵 −{money(rewardRow.reward)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 有酒品盲盒時多一個「已滿 18 歲」的勾選，不勾不能付款（規格要求）。
                樣式照現行 App 結帳頁：淡紅底的一整塊、深色方形勾選框，
                放在付款方式下面 */}
            {needAdult && (
              <button
                onClick={() => setAdult((v) => !v)}
                aria-pressed={adult}
                className="mt-3 flex w-full items-center gap-2.5 rounded-[14px] bg-[#fdebeb] px-3 py-3.5 text-left"
              >
                <span
                  className="flex size-6 shrink-0 items-center justify-center rounded-[6px] border-[1.5px] transition-colors"
                  style={{
                    borderColor: adult ? "#1e2939" : "#cfd3d8",
                    background: adult ? "#1e2939" : "#ffffff",
                  }}
                >
                  {adult && (
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="white"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  )}
                </span>
                <span className="text-[14px] leading-[1.4] text-gray-800">
                  我已年滿 18 歲，且本訂單含酒精類商品。
                </span>
              </button>
            )}

            {/* 金額明細不包在卡裡，直接列在白底上（照現行版） */}
            <div className="mt-5">
              <div className="flex justify-between text-[15px]">
                <span className="text-gray-500">商品小計</span>
                <span className="text-gray-800">{money(subtotal)}</span>
              </div>
              {allVouchers ? (
                <div className="mt-2.5 flex justify-between text-[15px]">
                  <span className="text-gray-500">配送</span>
                  <span className="text-gray-800">電子票券・免寄送</span>
                </div>
              ) : (
                <>
                  <div className="mt-2.5 flex justify-between text-[15px]">
                    <span className="text-gray-500">運費</span>
                    <span className="text-gray-800">
                      {money(freeShip ? 0 : ship)}
                    </span>
                  </div>
                  {/* 還要付運費：講最快的解法（折一點回饋就免運） */}
                  {!freeShip && subtotal > 0 && (
                    <p className="mt-2 flex flex-wrap items-center gap-x-1 rounded-[8px] bg-[#f6f7f9] px-2.5 py-2 text-[13px] leading-[1.4] text-[#6b7280]">
                      <img
                        src="/figma/reward-icon-hero.svg"
                        alt=""
                        className="size-3.5"
                      />
                      <span>用回饋折抵任意金額，這筆就免運</span>
                    </p>
                  )}
                </>
              )}
              {reward > 0 && (
                <div className="mt-2.5 flex justify-between text-[15px]">
                  <span className="text-gray-500">回饋折抵</span>
                  <span className="text-[#ff5050]">−{money(reward)}</span>
                </div>
              )}
              <div className="my-3.5 h-px bg-[#eef0f1]" />
              <div ref={payRowRef} className="flex items-baseline justify-between">
                <span className="text-[16px] font-bold text-gray-800">
                  實付金額
                </span>
                <span className="text-[19px] font-bold text-gray-800">
                  {money(payable)}
                </span>
              </div>
              {/* 明細最後是「這筆會拿到什麼」：獨立一張小卡，跟上面的金額計算分開，
                  免得被看成退款或少付。標題直接講結果「這筆訂單賺 +x」，規則放小字；
                  右邊「已賺到」章讓它讀起來是拿到手的東西，不是一段說明 */}
              {earnFull && (
                <div
                  ref={earnCardRef}
                  className="mt-4 flex items-center gap-3 rounded-[12px] border border-[#ffe0e0] bg-[#fff6f6] px-3.5 py-3">
                  <img
                    src="/figma/reward-icon-hero.svg"
                    alt=""
                    className="size-7 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    {/* 數字也是飛行標籤的備用落點：飛行中透明，落地才彈出來 */}
                    <p className="whitespace-nowrap text-[14px] font-semibold text-gray-800">
                      這筆訂單賺{" "}
                      <span
                        key={landed}
                        ref={earnRowRef}
                        className={`inline-block text-[16px] font-bold text-[#ff5050] ${flight ? "" : "earn-pop"}`}
                        style={{ opacity: flight ? 0 : undefined }}
                      >
                        +{earnText}
                      </span>
                    </p>
                    {/* 一行講完：先講什麼時候開始，再講怎麼拿（分 365 天、每天進帳） */}
                    <p className="mt-0.5 whitespace-nowrap text-[12px] leading-[1.45] text-[#8a9099]">
                      商品送達 7 天後開始，分 365 天每天入帳
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* 票券的退訂條件寫在金額底下、付款按鈕上面：
                這是按下去之前最後一個會看的地方 */}
            {hasVoucher && (
              <p className="mt-3 px-1 text-[14px] leading-[20px] text-[#9aa3af]">
                票券售出後不可自行退訂，需要協助請聯絡客服
              </p>
            )}
          </>
        )}
      </div>

      {cart.length > 0 && (
        <div
          className="flex shrink-0 items-center overflow-hidden border-t border-[#e8eaed] bg-white px-[18px] pb-[calc(14px+env(safe-area-inset-bottom))] pt-3"
        >
          {/* 左邊那塊的寬度直接動畫到「內容寬＋14 間距」或 0，間距算在寬度裡，
              只有一個屬性、一條曲線，按鈕的縮放才會一次到位。
              內容變寬（例如折抵後冒出「免運」「+x 回饋」）也是同一條曲線順順推過去 */}
          <div
            className="shrink-0 overflow-hidden"
            style={{
              width: collapsed ? 0 : barLeftW === null ? "auto" : barLeftW + 14,
              opacity: collapsed ? 0 : 1,
              transition:
                "width 360ms cubic-bezier(.3,0,.2,1), opacity 240ms ease",
            }}
          >
            <div ref={barLeftRef} className="w-max">
            <p className="whitespace-nowrap text-[13px] text-[#a1a5ac]">
              {allVouchers
                ? "實付 · 免寄送"
                : freeShip
                  ? "實付"
                  : `實付 · 含運費 ${money(ship)}`}
            </p>
            {/* 免運、回饋都做成金額旁的小標籤：這是唯一一直釘在畫面上的位置，
                按下付款前最後一眼看得到這筆賺到什麼。免運有標籤了，上面那行就不重複寫 */}
            <p className="mt-[3px] flex items-center gap-1.5 whitespace-nowrap text-[22px] font-bold text-gray-800">
              <span className="mr-0.5">{money(payable)}</span>
              {/* 免運：因為上面填了折抵才變免運時，等「折抵」那列推出來一點後，
                  從金額旁邊「長」出來（由小放大、彈一下），讓人看出兩件事是連在一起的。
                  一進結帳頁就已經免運（滿額）就直接顯示，不播 */}
              {!allVouchers && freeShip && (
                <span
                  // 底色用 AFFOGATO 的 Cyan/500（#00B8DB）：DS 裡的藍系是 Cyan，600 偏暗，500 比較亮、鮮明，
                  // 藍色讓免運一眼就跟紅色的回饋分開
                  className={`inline-flex h-5 items-center gap-[3px] rounded-full bg-[#00b8db] pl-1.5 pr-2 text-[13px] font-semibold leading-none text-white ${freeByReward && mounted.current ? "pill-grow" : ""}`}
                >
                  {/* 跟「送至」卡同一個貨車圖示 */}
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M2.5 7.5h10v9h-10Z" />
                    <path d="M12.5 10.5h4l3 3v3h-7Z" />
                    <circle cx="6" cy="18" r="1.6" />
                    <circle cx="16.5" cy="18" r="1.6" />
                  </svg>
                  免運
                </span>
              )}
              {/* 標籤還在飛的時候先佔好位置但透明，落地才從「3%」的寬度展開 */}
              {earnFull && (
                <span
                  ref={earnPillRef}
                  className="inline-flex h-5 items-center overflow-hidden whitespace-nowrap rounded-full bg-white px-2 text-[13px] font-semibold leading-none text-[#ff3b3b] shadow-[inset_0_0_0_1px_#ff3b3b]"
                  style={{ opacity: flight ? 0 : undefined }}
                >
                  +{earnText}
                </span>
              )}
            </p>
            </div>
          </div>
          <button
            disabled={selectedItems.length === 0 || (needAdult && !adult)}
            onClick={() =>
              onPaid(
                selectedItems.map((it) => it.card.id),
                { shipping: ship, rewardUsed: reward, payment: method },
              )
            }
            className="relative flex h-[52px] flex-1 items-center justify-center whitespace-nowrap rounded-full bg-[#ff5050] text-[16px] font-semibold text-white disabled:bg-gray-300"
          >
            {method === "transfer" && payable > 0 ? "確認下單" : "確認付款"}
            {collapsed ? ` ${money(payable)}` : ""}
            {/* 按鈕撐滿、左邊的實付收起來時，免運跟 +x 不跟著消失，
                改掛到按鈕右上角（跟「全部折抵」上那顆 3% 標籤同一種掛法）。
                等左邊收得差不多才淡入，往回捲時立刻退掉 */}
            {((!allVouchers && freeShip) || earnFull) && (
              <span
                aria-hidden={!collapsed}
                className="pointer-events-none absolute -top-[9px] right-4 flex items-center gap-1"
                style={{
                  opacity: collapsed ? 1 : 0,
                  transform: collapsed ? "translateY(0)" : "translateY(4px)",
                  transition: "opacity 220ms ease, transform 280ms cubic-bezier(.2,0,0,1)",
                  transitionDelay: collapsed ? "200ms" : "0ms",
                }}
              >
                {!allVouchers && freeShip && (
                  <span className="inline-flex h-5 items-center gap-[3px] rounded-full bg-[#00b8db] pl-1.5 pr-2 text-[13px] font-semibold leading-none text-white">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M2.5 7.5h10v9h-10Z" />
                      <path d="M12.5 10.5h4l3 3v3h-7Z" />
                      <circle cx="6" cy="18" r="1.6" />
                      <circle cx="16.5" cy="18" r="1.6" />
                    </svg>
                    免運
                  </span>
                )}
                {earnFull && (
                  <span className="inline-flex h-5 items-center whitespace-nowrap rounded-full bg-white px-2 text-[13px] font-semibold leading-none text-[#ff3b3b] shadow-[inset_0_0_0_1px_#ff3b3b]">
                    +{earnText} 回饋
                  </span>
                )}
              </span>
            )}
          </button>
        </div>
      )}

      {removeTarget && (
        <div
          onClick={() => setRemoveTarget(null)}
          className="absolute inset-0 z-10 flex items-center justify-center bg-[rgba(15,18,23,0.42)] px-[26px]"
          style={{ animation: "fadeIn 200ms ease" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-[18px] bg-white px-5 pb-4 pt-[22px]"
          >
            <p className="text-center text-[19px] font-bold text-gray-800">
              移除商品
            </p>
            <p className="mt-2.5 text-center text-[15px] leading-[1.5] text-gray-500">
              確定要將「{removeTarget.card.name}」從訂單中移除嗎？
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                onClick={() => setRemoveTarget(null)}
                className="h-12 flex-1 rounded-full border border-gray-200 text-[16px] font-semibold text-gray-800"
              >
                取消
              </button>
              <button
                onClick={() => {
                  onCartChange(removeFromCart(cart, removeTarget.card.id));
                  setRemoveTarget(null);
                }}
                className="h-12 flex-1 rounded-full bg-[#ff5050] text-[16px] font-bold text-white"
              >
                移除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 飛行中的「3% 回饋」：樣子跟按鈕右上那顆一樣，蓋在最上層 */}
      {flight && (
        <span
          ref={flyRef}
          className="earn-flow pointer-events-none absolute z-30 block overflow-hidden whitespace-nowrap rounded-full px-2.5 py-[5px] text-[12px] font-bold leading-none text-white"
          style={{
            left: flight.x,
            top: flight.y,
            animationDelay: `-${flight.phase}ms`,
          }}
        >
          {/* 開始算數字時蓋上一層實心紅，漸層退掉：跑數字的小圓是單色的 */}
          <span
            ref={flySolidRef}
            className="absolute inset-0 bg-[#ff3b3b] opacity-0"
          />
          <span ref={flyTextRef} className="relative block">
            3% 回饋
          </span>
          {/* 算回饋中：小圓裡的數字一直往上跑，像計數器在轉。
              一條 0～9 的數字直條往上捲，最後一格跟第一格同字，接回開頭看不出來 */}
          <span
            ref={flyIconRef}
            className="absolute inset-0 flex items-center justify-center opacity-0"
          >
            <span className="block h-[12px] overflow-hidden">
              <span className="digit-roll block">
                {"38160947253".split("").map((d, i) => (
                  <span key={i} className="block h-[12px] text-center leading-[12px] tabular-nums">
                    {d}
                  </span>
                ))}
              </span>
            </span>
          </span>
        </span>
      )}

      {/* 換付款方式：由下往上的 sheet，疊在結帳頁之上，點背景或選完就關 */}
      <MethodSheet
        open={picking}
        method={method}
        cards={cards}
        cardId={cardId}
        cardCap={cardCap}
        transferCap={transferCap}
        earns={earnApplies}
        onRemoveCard={removeCard}
        onPick={(m, id) => {
          setMethod(m);
          if (id) setCardId(id);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
        onAddCard={() => {
          setPicking(false);
          showToast("新增信用卡這版還沒做");
        }}
      />

      {toast && (
        <div className="pointer-events-none absolute inset-x-0 top-24 z-20 flex justify-center px-4">
          <p
            className="rounded-full bg-gray-800/90 px-4 py-2 text-[13px] text-white shadow-[0_4px_16px_rgba(0,0,0,0.18)]"
            style={{ animation: "fadeIn 200ms ease" }}
          >
            {toast}
          </p>
        </div>
      )}
    </div>,
    frame,
  );
}

// 換付款方式的 sheet。開著的時候才掛上去，關掉等動畫跑完才卸，
// 不然會直接消失不會往下滑
function MethodSheet({
  open,
  method,
  cards,
  cardId,
  cardCap,
  transferCap,
  earns,
  onPick,
  onRemoveCard,
  onClose,
  onAddCard,
}: {
  open: boolean;
  method: "card" | "transfer";
  cards: SavedCard[];
  cardId: string | null;
  // 兩種付款方式各能折多少。只有在兩邊不一樣的時候才標出來：
  // 一樣的話標了等於每一列都在解釋一件沒差別的事
  cardCap: number;
  transferCap: number;
  // 這筆匯款賺不賺得到 3%。票券訂單沒有這回事
  earns: boolean;
  onPick: (m: "card" | "transfer", id?: string) => void;
  onRemoveCard: (id: string) => void;
  onClose: () => void;
  onAddCard: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);
  // 編輯模式：卡片右邊換成「移除」。匯款沒有東西可以移，所以不受影響
  const [editing, setEditing] = useState(false);
  // 兩種方式能折的不一樣時，把數字標在列上：他是在做決定的當下看到代價，
  // 不是做完決定回到結帳頁才發現折抵變少了
  const showCap = cardCap < transferCap;
  // 往下拖：按住的那一刻記起點，拖多少就跟著往下多少，放開時超過門檻才關
  const dragFrom = useRef<number | null>(null);
  const [drag, setDrag] = useState(0);

  useEffect(() => {
    if (open) {
      setMounted(true);
      // 兩層 rAF 才切到就位，確保瀏覽器真的畫過畫面外那一幀
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setShown(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }
    setShown(false);
    setEditing(false);
    setDrag(0);
    const t = window.setTimeout(() => setMounted(false), 300);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!mounted) return null;

  return (
    <div className="absolute inset-0 z-[85]" role="dialog" aria-modal="true">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-[#111827]/50"
        style={{ opacity: shown ? 1 : 0, transition: "opacity 250ms ease" }}
      />
      <div
        className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-5 sm:pb-[30px]"
        style={{
          transform: shown ? `translateY(${drag}px)` : "translateY(100%)",
          // 手指還在上面的時候不要補間，不然會黏手
          transition: drag > 0 ? "none" : `transform 300ms ${EASING}`,
        }}
      >
        {/* 上緣這一塊負責往下滑關閉。只掛在這裡不掛整張：整張都吃 pointer
            capture 的話，底下選項的 click 會被攔走 */}
        <div
          onPointerDown={(e) => {
            dragFrom.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (dragFrom.current === null) return;
            setDrag(Math.max(0, e.clientY - dragFrom.current));
          }}
          onPointerUp={() => {
            // 拖超過 90 就當作要關，不到就彈回去
            if (drag > 90) onClose();
            dragFrom.current = null;
            setDrag(0);
          }}
          onPointerCancel={() => {
            dragFrom.current = null;
            setDrag(0);
          }}
          className="-mx-5 -mt-5 touch-none px-5 pb-1 pt-5"
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-[#e5e7eb]" />
        </div>
        <div className="mt-4 flex items-center justify-between">
          <p className="text-[17px] font-semibold text-gray-800">付款方式</p>
          {cards.length > 0 && (
            <button
              onClick={() => setEditing((v) => !v)}
              className={LINK}
            >
              {editing ? "完成" : "編輯"}
            </button>
          )}
        </div>

        <div className="mt-2 flex flex-col">
          {cards.map((c) => (
            <MethodRow
              key={c.id}
              on={method === "card" && c.id === cardId}
              onClick={() => onPick("card", c.id)}
              onRemove={() => onRemoveCard(c.id)}
              editing={editing}
              // 折不動的時候不寫「不能折抵回饋」：那是一句沒有理由的壞消息，
              // 他在這張 sheet 上看不到訂單金額，無從知道為什麼。
              // 理由留在結帳頁那塊講，這裡只留匯款折得到多少
              hint={
                showCap && !editing && cardCap > 0
                  ? `可折抵 ${cardCap.toLocaleString()}`
                  : undefined
              }
            >
              <CardMark brand={c.brand} bg="#f3f4f6" />
              <span className="text-[16px] text-gray-800">
                {BRAND_NAME[c.brand]} ···· {c.last4}
              </span>
            </MethodRow>
          ))}
          {/* 編輯模式在整理卡片，匯款沒有東西可以整理，
              所以反灰不能點，免得看起來像「這個也可以刪」 */}
          <MethodRow
            on={method === "transfer"}
            onClick={() => onPick("transfer")}
            note="訂單成立後提供匯款帳號，收到款項才開始處理"
            editing={editing}
            dim={editing}
            hint={
              showCap && !editing
                ? `可折抵 ${transferCap.toLocaleString()}`
                : undefined
            }
          >
            <TransferMark bg="#f3f4f6" />
            <span className="shrink-0 text-[16px] text-gray-800">匯款</span>
            {/* 好處是一個標籤，不是一句說明：寫進底下那行會跟
                「訂單成立後…」黏成一句，讀起來像在推銷付款方式 */}
            {earns && (
              <span className="earn-flow flat shrink-0 rounded-full px-2 py-[3px] text-[11px] font-bold leading-none text-white">
                3% 回饋
              </span>
            )}
          </MethodRow>
        </div>

        {/* 新增信用卡不是第三種付款方式，所以沒有圓鈕。
            但它跟上面那幾列對齊、字重跟顏色也一樣，不特別強調 */}
        <button
          onClick={onAddCard}
          className="flex w-full items-center gap-3 rounded-[12px] px-1 py-3 text-left active:bg-black/5"
        >
          {/* 不留圓鈕的空位：它不是付款方式，沒有東西可以選，
              空在那裡只會讓這一列看起來往右縮了一格。
              加號直接站進圓鈕那一欄，左邊緣就跟上面幾列齊了 */}
          <span className="flex h-[23px] w-[20px] shrink-0 items-center justify-center text-gray-700">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
          </span>
          <span className="text-[16px] text-gray-800">新增信用卡</span>
        </button>
      </div>
    </div>
  );
}

// 付款方式的一個選項。選到的打勾，整列都可以點，說明掛在名稱下面
function MethodRow({
  on,
  onClick,
  note,
  hint,
  onRemove,
  editing,
  dim,
  children,
}: {
  on: boolean;
  onClick: () => void;
  // 右邊那行小字：這個方式能折多少。只在兩種方式有差別時才傳
  hint?: string;
  // 需要先講清楚的才給說明，信用卡那幾列不給：
  // 兩張卡重複同一句話，而且跨國手續費在結帳頁的卡上已經講過一次
  note?: string;
  // 有這個才刪得掉。匯款沒有東西可以刪，所以不給
  onRemove?: () => void;
  editing?: boolean;
  // 反灰且不能點
  dim?: boolean;
  children: React.ReactNode;
}) {
  // 編輯模式下這一列在被整理，不是在被選，所以圓鈕收掉、垃圾桶推進來。
  // 兩邊都用寬度補間，位置是連續移動的，不是瞬間換一組東西
  const trim = Boolean(editing);

  return (
    <div className="flex w-full items-start rounded-[12px] px-1">
      {/* padding 放在按鈕裡，不要放在外層：放外層的話可以點的只有文字那 24px，
          上下各 12px 是死的，手指落在列上卻沒反應，選起來就得小心翼翼 */}
      <button
        onClick={onClick}
        disabled={dim || trim}
        className="flex min-w-0 flex-1 items-start py-3 text-left transition-opacity duration-200 disabled:opacity-100 [&:disabled]:cursor-default"
        style={{ opacity: dim ? 0.4 : 1 }}
      >
        <span
          className="flex h-[23px] items-center overflow-hidden"
          style={{
            width: trim ? 0 : 20,
            marginRight: trim ? 0 : 12,
            opacity: trim ? 0 : 1,
            transition:
              "width 240ms cubic-bezier(.3,0,.2,1), margin-right 240ms cubic-bezier(.3,0,.2,1), opacity 160ms ease",
          }}
        >
          <Radio on={on} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-3">
            <span className="flex min-w-0 flex-1 items-center gap-3">
              {children}
            </span>
            {hint && (
              <span className="shrink-0 text-[13px] text-[#a1a5ac]">{hint}</span>
            )}
          </span>
          {note && (
            <span className="mt-1.5 block text-[14px] leading-[1.5] text-[#8a9099]">
              {note}
            </span>
          )}
        </span>
      </button>

      {onRemove && (
        <span
          className="mt-3 flex h-[23px] items-center overflow-hidden"
          style={{
            width: trim ? 28 : 0,
            opacity: trim ? 1 : 0,
            transition:
              "width 240ms cubic-bezier(.3,0,.2,1), opacity 200ms ease",
          }}
        >
          <button
            onClick={onRemove}
            aria-label="移除這張卡"
            tabIndex={trim ? 0 : -1}
            className="flex h-[23px] w-7 items-center justify-center rounded-full text-[#9aa3af] active:bg-black/5"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 6.5h16" />
              <path d="M9.5 6.5V4.5h5v2" />
              <path d="M6.5 6.5 7.5 20h9l1-13.5" />
              <path d="M10.5 10v6M13.5 10v6" />
            </svg>
          </button>
        </span>
      )}
    </div>
  );
}

// 單選圓鈕。放在每一列最前面，沒選到的也畫得出來，
// 所以人一眼就知道這幾列是一組要選一個的東西
function Radio({ on }: { on: boolean }) {
  return (
    <span className="shrink-0">
      {on ? (
        <span className="flex size-[20px] items-center justify-center rounded-full bg-[#ff5050]">
          <span className="size-[7px] rounded-full bg-white" />
        </span>
      ) : (
        <span className="block size-[20px] rounded-full border-[1.5px] border-[#d4d8de]" />
      )}
    </span>
  );
}

// 卡別的標記。兩張卡並排的時候，卡別要比末四碼更快認出是哪一張，
// 所以 Mastercard 畫它的雙圓，不用文字
function CardMark({
  brand,
  bg = "#ffffff",
}: {
  brand: SavedCard["brand"];
  bg?: string;
}) {
  return (
    <span
      className="flex h-[23px] w-[34px] shrink-0 items-center justify-center rounded-[4px]"
      style={{ background: bg }}
    >
      {brand === "visa" ? (
        <span className="text-[10px] font-extrabold italic text-[#1a1f71]">
          VISA
        </span>
      ) : (
        <svg width="26" height="16" viewBox="0 0 26 16">
          <circle cx="10" cy="8" r="6.5" fill="#eb001b" />
          <circle cx="16" cy="8" r="6.5" fill="#f79e1b" fillOpacity="0.85" />
        </svg>
      )}
    </span>
  );
}

// 匯款的圖示：跟信用卡那塊 VISA 一樣大，位置才對得齊。
// 卡片上的底是白的，sheet 裡的底是淺灰，所以底色要能換
function TransferMark({ bg = "#ffffff" }: { bg?: string }) {
  return (
    <span
      className="flex h-[23px] w-[34px] shrink-0 items-center justify-center rounded-[4px] text-gray-700"
      style={{ background: bg }}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 9.5 12 4l9 5.5" />
        <path d="M5.5 9.5v8M12 9.5v8M18.5 9.5v8" />
        <path d="M3 20h18" />
      </svg>
    </span>
  );
}
