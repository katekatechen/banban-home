"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { RecCard } from "../_lib/chat-storage";
import { EASING, PAGE_TRANSITION_MS } from "../_lib/page-transition";
import { PRODUCT_DETAILS } from "../_lib/product-details";
import { expiryLabel, getVoucher } from "../_lib/vouchers";
import VoucherWhereBody from "./VoucherWhere";
import {
  BLIND_BOXES,
  blindBoxDetail,
  isBlindBoxProduct,
  PRODUCT_LOTTIE,
} from "../_lib/blindbox";
import LottieImage from "./LottieImage";
import VoucherTag from "./VoucherTag";
import { relatedCards } from "../_lib/related";
import { WINE_DETAILS } from "../_lib/wine-details";
import WineDetail from "./WineDetail";

// 商品細節頁：有兩種開啟方式，由 present 決定。
// 「push」是兌換分頁用的，從右邊推進來的整頁，跟其他 push 頁面共用同一套滑動轉場；
// 「sheet」是對話裡點商品卡用的，從下往上升起的 bottom sheet：頂端收圓角、不會升到頂，
// 上面留一條縫看得到底下的對話，沒有關閉鍵，往下滑或點上面那條縫就收起來。
// 對話是一條連續的內容，從右邊推整頁會像離開對話去了別的地方，由下往上升起才像
// 在同一個對話上面疊一層，關掉之後還在原來的位置。
// 用 portal 掛到 v15 手機外框（#v15-frame）底下，不掛在首頁裡面——
// 首頁被 TabTransition 的 transform 包著，自己的 z-index 再高也蓋不過 tabbar
const SWIPE_DIST = 44;
// sheet 不升到頂，上面留這麼高的一條縫：看得到底下的對話還在，才像疊上去的一層；
// 這條縫也是關閉的去處（點一下收起來），所以不另外放關閉鍵
const SHEET_TOP_GAP = 72;
// 頁面上的注意事項小字（圖片活動、AI 整理來源）共用同一組字級與灰，
// 位置各自貼著它說明的東西，但看起來要是同一類的字
const NOTE_CLASS = "text-[13px] leading-[1.6] text-[#a1a5ac]";

// 「怎麼開」三步的線條圖示：收到禮物、拆開盒子、存進酒窖（酒瓶）
const STEP_ICONS = [
  <>
    <rect x="3" y="8" width="18" height="4" rx="1" />
    <path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
    <path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" />
  </>,
  <>
    <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Z" />
    <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
  </>,
  <>
    <path d="M10 2h4M10.5 2v4.5c0 .8-.5 1.4-1.1 1.9A4.5 4.5 0 0 0 7.5 12v8a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2v-8a4.5 4.5 0 0 0-1.9-3.6c-.6-.5-1.1-1.1-1.1-1.9V2" />
    <path d="M7.5 14h9" />
  </>,
];

// 注意事項小字：前面帶一個點，一眼看得出是條列的提醒。
// 點跟文字分成兩欄，第二行會對齊第一行的文字，不會繞到點的下面
function Note({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <p className={`flex gap-1.5 ${NOTE_CLASS} ${className}`}>
      <span aria-hidden>•</span>
      <span>{children}</span>
    </p>
  );
}

type Phase = "show" | "out" | "in";

export default function ProductSheet({
  cards,
  startIndex,
  addedIds,
  present = "push",
  z = 50,
  onToggleCart,
  onBuy,
  onAsk,
  onClose,
}: {
  cards: RecCard[];
  startIndex: number;
  addedIds: string[];
  // 從哪裡開：兌換分頁用 push（右進右出），對話裡用 sheet（下進下出）
  present?: "push" | "sheet";
  // 疊在哪一層：從購物車頁點進來時要蓋過購物車，所以可以往上調
  z?: number;
  onToggleCart: (card: RecCard) => void;
  onBuy: (card: RecCard) => void;
  // 「繼續聊」：關掉細節頁，帶著商品名稱回到對話
  onAsk: (card: RecCard) => void;
  onClose: () => void;
}) {
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const [entered, setEntered] = useState(false);
  const [index, setIndex] = useState(startIndex);
  // 逛過的一串。從底下的延伸商品點進去不是換一頁，是接在後面，
  // 所以往回滑就是回到上一個看過的東西，不用另外做返回
  const [trail, setTrail] = useState<RecCard[]>(cards);
  // 盲盒盒內點開的那支酒（酒款細節頁蓋在上面）
  const [wineId, setWineId] = useState<string | null>(null);
  // 捲過標題之後，頂端補一條商品名：這一頁「是誰」原本只在最上面講一次，
  // 捲到下半部跟「還有這些」併在同一個畫面時，底下那條操作列就沒有東西指向它屬於誰
  const [titlePassed, setTitlePassed] = useState(false);
  const titleRef = useRef<HTMLParagraphElement>(null);
  const [phase, setPhase] = useState<Phase>("show");
  const [dir, setDir] = useState(1);
  const [closing, setClosing] = useState(false);
  const animating = useRef(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setFrame(document.getElementById("v15-frame"));
  }, []);

  // 兩層 rAF 才切到「就位」，確保瀏覽器真的畫過畫面外那一幀，
  // 不然 transition 會被合併掉、頁面直接跳到定位（理由見 page-transition.ts）
  useEffect(() => {
    if (!frame) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [frame]);

  const close = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(onClose, PAGE_TRANSITION_MS);
  };

  // 換商品：舊內容往滑動方向淡出 160ms，新內容從另一側滑進來 260ms
  const goTo = (next: number, d: number) => {
    if (animating.current) return;
    animating.current = true;
    setDir(d);
    setPhase("out");
    window.setTimeout(() => {
      setIndex(next);
      scrollRef.current?.scrollTo({ top: 0 });
      setTitlePassed(false);
      setPhase("in");
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          setPhase("show");
          window.setTimeout(() => (animating.current = false), 280);
        }),
      );
    }, 170);
  };

  // 左右滑：在逛過的這一串裡前後走
  const nav = (d: number) => {
    if (trail.length < 2) return;
    goTo((index + d + trail.length) % trail.length, d);
  };

  // 從延伸商品點進去：看過的就走回去，沒看過的接在這一串後面。
  // 接在後面而不是取代，往回滑才回得到剛剛那個
  const openRelated = (c: RecCard) => {
    if (animating.current) return;
    const seen = trail.findIndex((t) => t.id === c.id);
    if (seen >= 0) {
      goTo(seen, seen > index ? 1 : -1);
      return;
    }
    setTrail((t) => [...t, c]);
    goTo(trail.length, 1);
  };

  if (!frame) return null;

  const card = trail[index];
  // 票券的內容區另外排：票券沒有規格表跟社群討論，要講的是怎麼用、哪裡能用、用到什麼時候
  const voucher = getVoucher(card.id);
  // 逛得再深也還是疊在對話上的一層：上面那條縫是回得去的保證，
  // 一旦收掉，人就得想自己在哪、怎麼回去，逛的成本反而變高
  const isSheet = present === "sheet";
  // 酒品盲盒也是一般商品，細節內容（盒內酒款、價值區間、機率）從盲盒資料產生
  const detail = blindBoxDetail(card.id) ?? PRODUCT_DETAILS[card.id];
  const added = addedIds.includes(card.id);
  // 名莊藏酒盒（有機率卡的盒子）整頁用深色底，跟一般商品的白底區隔出收藏感；
  // 機率卡、保底區塊、怎麼開這幾段只有深色版，共用的標題、價格、概覽、底部操作列才需要分兩套
  const dark = !!detail?.odds;
  const ink = dark ? "text-white" : "text-gray-800";
  // 概覽：一般商品放在價格下面第一段；盲盒（有機率卡）也放最上面，先講盒裡是什麼酒，
  // 再接保底區塊與盒內酒款。名莊藏酒盒（深色頁）不放「概覽 by AIFIAN」標題，
  // 第一句也不用粗體，價格下面直接接一段介紹
  const overviewBlock = detail && (
    <div className="mt-7">
      {!dark && (
        <div className="mb-3 flex items-center justify-between">
          <p className={`text-[15px] font-bold ${ink}`}>概覽</p>
          <p className="text-[13px] text-[#a1a5ac]">
            {detail.overviewSource ?? "AI 整理"}
          </p>
        </div>
      )}
      {detail.overviewLead && (
        <p
          className={`mb-3 text-[16px] leading-[1.6] ${dark ? "" : "font-bold"} ${ink}`}
        >
          {detail.overviewLead}
        </p>
      )}
      <p
        className={`whitespace-pre-line text-[16px] leading-[1.6] ${
          dark ? "text-white/75" : "text-gray-800"
        }`}
      >
        {detail.overview}
      </p>
    </div>
  );

  const contentStyle: React.CSSProperties =
    phase === "out"
      ? {
          transform: `translateX(${dir > 0 ? -SWIPE_DIST : SWIPE_DIST}px)`,
          opacity: 0,
          transition:
            "transform 160ms cubic-bezier(.2,0,.2,1), opacity 160ms cubic-bezier(.2,0,.2,1)",
        }
      : phase === "in"
        ? {
            transform: `translateX(${dir > 0 ? SWIPE_DIST : -SWIPE_DIST}px)`,
            opacity: 0,
            transition: "none",
          }
        : {
            transform: "translateX(0)",
            opacity: 1,
            transition: `transform 260ms ${EASING}, opacity 260ms ${EASING}`,
          };

  return createPortal(
    <>
      {/* sheet 的底幕：壓暗底下的對話，點一下（包含上面那條縫）就收起來 */}
      {isSheet && (
        <div
          onClick={close}
          aria-hidden
          className="absolute inset-0 bg-black/25"
          style={{
            zIndex: z - 10,
            opacity: entered && !closing ? 1 : 0,
            transition: `opacity ${PAGE_TRANSITION_MS}ms ${EASING}`,
          }}
        />
      )}
      <div
        onTouchStart={(e) => {
          touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          if (!touch.current) return;
          const dx = e.changedTouches[0].clientX - touch.current.x;
          const dy = e.changedTouches[0].clientY - touch.current.y;
          touch.current = null;
          // sheet 往下滑關掉：只認從最上面開始的下滑，不然會跟內容捲動打架
          if (isSheet && dy > 70 && Math.abs(dy) > Math.abs(dx)) {
            if ((scrollRef.current?.scrollTop ?? 0) > 0) return;
            close();
            return;
          }
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy))
            nav(dx < 0 ? 1 : -1);
        }}
        className={`absolute flex flex-col overflow-hidden ${dark ? "bg-gray-800" : "bg-white"} ${
          isSheet
            ? "inset-x-0 bottom-0 shadow-[0_-8px_24px_rgba(0,0,0,0.12)]"
            : "inset-0"
        }`}
        style={{
          zIndex: z,
          top: isSheet ? SHEET_TOP_GAP : undefined,
          borderTopLeftRadius: isSheet ? 20 : 0,
          borderTopRightRadius: isSheet ? 20 : 0,
          transform:
            entered && !closing
              ? "translate(0, 0)"
              : isSheet
                ? "translateY(100%)"
                : "translateX(100%)",
          transition: entered
            ? `transform ${PAGE_TRANSITION_MS}ms ${EASING}`
            : "none",
        }}
      >
        {/* push 的返回鍵：疊在商品圖上，白底加陰影才看得到。
          sheet 沒有關閉鍵，改放一條把手，告訴人這層可以往下收 */}
        {isSheet ? (
          <div
            aria-hidden
            className={`absolute left-1/2 top-2.5 z-10 h-1 w-10 -translate-x-1/2 rounded-full ${
              titlePassed
                ? "bg-[#d3d8de]"
                : "bg-white/70 shadow-[0_0_3px_rgba(0,0,0,0.25)]"
            }`}
          />
        ) : (
          <button
            onClick={close}
            aria-label="返回"
            className="absolute left-4 top-4 z-10 flex size-9 items-center justify-center rounded-full bg-white/90 shadow-[0_1px_4px_rgba(0,0,0,0.18)]"
          >
            <img src="/figma/nav-arrow-left.svg" alt="" className="size-5" />
          </button>
        )}

        {/* 捲過標題之後才淡入，一直跟著：底下那條買的操作列才有歸屬。
            不吃操作列的寬度，也不擋住返回鍵與把手 */}
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-x-0 top-0 z-[5] flex items-center border-b pr-5 ${
            isSheet ? "h-[56px] pl-5 pt-3" : "h-[52px] pl-[60px]"
          } ${
            dark
              ? "border-white/10 bg-gray-800"
              : "border-[#eef0f1] bg-white"
          }`}
          style={{
            borderTopLeftRadius: isSheet ? 20 : 0,
            borderTopRightRadius: isSheet ? 20 : 0,
            opacity: titlePassed ? 1 : 0,
            transition: `opacity 160ms ${EASING}`,
          }}
        >
          {/* 名字可以截斷，價格不行：要按下去的人需要的是完整的數字，
              名字截掉還看得出是哪一支，價格截掉就不能看了 */}
          <p className={`min-w-0 flex-1 truncate text-[15px] font-semibold ${ink}`}>
            {detail?.fullName ?? card.name}
          </p>
          <p className={`ml-3 shrink-0 text-[15px] font-bold ${ink}`}>
            NT${card.price.toLocaleString()}
          </p>
        </div>

        <div
          ref={scrollRef}
          onScroll={() => {
            const t = titleRef.current;
            const sc = scrollRef.current;
            if (!t || !sc) return;
            // 標題整個捲出去才換手，用矩形比對而不是記死一個數字：
            // 票券、盲盒、一般商品上面的區塊高度都不一樣
            const passed =
              t.getBoundingClientRect().bottom <
              sc.getBoundingClientRect().top + 44;
            setTitlePassed((prev) => (prev === passed ? prev : passed));
          }}
          className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <div className="flex flex-col" style={contentStyle}>
            {/* 有 Lottie 的商品（名莊藏酒盒）大圖換成動畫，其他用靜態圖 */}
            {PRODUCT_LOTTIE[card.id] ? (
              <LottieImage
                key={card.id}
                src={PRODUCT_LOTTIE[card.id]}
                className="aspect-square w-full shrink-0 bg-[#1e2939]"
              />
            ) : (
              <div className="relative w-full shrink-0">
                <div
                  role="img"
                  aria-label={card.name}
                  className="aspect-square w-full bg-[#eef0f2] bg-cover bg-center"
                  style={
                    card.image
                      ? { backgroundImage: `url('${card.image}')` }
                      : undefined
                  }
                />
              </div>
            )}

            <div className="px-5 pb-6 pt-[18px]">
              {/* 分類放在標題上方，跟對話卡同一個形狀，不壓在圖上 */}
              {voucher && (
                <div className="mb-1.5">
                  <VoucherTag />
                </div>
              )}
              <p
                ref={titleRef}
                className={`text-[21px] font-medium leading-[1.4] ${ink}`}
              >
                {detail?.fullName ?? card.name}
              </p>
              {/* 價格只報原價，跟對話商品卡一致：折抵是整筆共用的額度，
                  在單件商品上標折抵後，幾件加起來就不成立了，真正折多少到結帳才算 */}
              <div className="mt-2.5">
                <p className={`text-[24px] font-bold ${ink}`}>
                  NT$ {card.price.toLocaleString()}
                </p>
              </div>

              {/* 票券沒有規格表，這張券換得到什麼就接在價格下面。
                  品牌已經在標題裡，面額則是把售價講成「原價多少」，我們不走這個敘事 */}
              {voucher && (
                <p className="mt-2.5 text-[14px] leading-[20px] text-gray-600">
                  {voucher.summary}
                </p>
              )}

              {detail?.odds && overviewBlock}

              {/* 盒內酒款：參考 IcyBox 的 What's inside，每一層一個標題（色塊＋機率＋價值區間），
                  底下是酒單列表（只有酒名），一眼看到會開到什麼。不用橫向捲動，
                  才不會跟細節頁左右滑換商品的手勢打架 */}
              {detail?.odds && (
                <div className="mt-7">
                  <div className="mb-3 flex items-baseline justify-between">
                    <p className="text-[15px] font-bold text-white">盒內酒款</p>
                    <p className="text-[13px] text-[#a1a5ac]">
                      {detail.odds.tiers.reduce(
                        (n, t) => n + t.wines.length,
                        0,
                      )}{" "}
                      款
                    </p>
                  </div>
                  <div className="flex flex-col gap-5">
                    {detail.odds.tiers.map((t) => (
                      <div key={t.label}>
                        {/* 層級標題：色塊一行，下一行左邊價值區間、右邊大字機率，兩邊小字對齊同一條基線。
                            不放機率長條，長條容易被看成開盒進度 */}
                        <div className="mb-3">
                          <span
                            className="inline-block rounded-[6px] px-2 py-0.5 text-[12px] font-semibold leading-[18px]"
                            style={{ background: t.color, color: t.text }}
                          >
                            {t.label}
                          </span>
                          <div className="mt-1 flex items-baseline justify-between gap-3">
                            <p className="min-w-0 text-[13px] text-white/55">
                              {t.range}
                            </p>
                            <p className="shrink-0 leading-none">
                              <span className="mr-1 text-[13px] text-white/55">
                                機率
                              </span>
                              <span className="text-[24px] font-bold tabular-nums text-white">
                                {t.pct}%
                              </span>
                            </p>
                          </div>
                        </div>
                        {/* 酒單列表：不放酒瓶照、不放單支市值（層級標題已有價值區間），一支酒一行，點了開酒款細節頁 */}
                        <div className="flex flex-col">
                          {t.wines.map((w) => (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() =>
                                WINE_DETAILS[w.id] && setWineId(w.id)
                              }
                              className="flex min-w-0 items-center gap-3 border-t border-white/10 py-3 text-left"
                            >
                              <p className="line-clamp-2 min-w-0 flex-1 text-[14px] leading-[1.4] text-white/90">
                                {w.name}
                              </p>
                              <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="#a1a5ac"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="-ml-1 shrink-0"
                                aria-hidden
                              >
                                <path d="m9 6 6 6-6 6" />
                              </svg>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 保底區塊（盲盒）：放在盒內酒款下面，看完酒款再看保底跟最高可以開到多少。
                  各層級機率已經寫在盒內酒款的層級標題，這裡不再重複 */}
              {detail?.odds && (
                <div className="mt-6 overflow-hidden rounded-[16px]">
                  {/* 保底跟最高市值是買之前最想知道的兩個數字：比頁面亮一階的深灰底、大字。
                      不用紅色，紅色留給結帳按鈕 */}
                  <div className="flex bg-white/[0.08] px-[18px] py-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] text-white/60">保底市值</p>
                      <p className="mt-1 text-[24px] font-bold leading-8 text-white">
                        {detail.odds.floor}
                      </p>
                    </div>
                    <div className="min-w-0 flex-1 border-l border-white/15 pl-4">
                      <p className="text-[13px] text-white/60">最高市值</p>
                      <p className="mt-1 text-[24px] font-bold leading-8 text-white">
                        {detail.odds.max}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* 怎麼開：三步，一步一句，取代長段說明 */}
              {detail?.odds && (
                <div className="mt-7">
                  <p className="mb-3 text-[15px] font-bold text-white">
                    怎麼開
                  </p>
                  {/* 一張卡分三欄，中間細線隔開；每欄由上往下是步驟編號、圖示（禮物、盒子、酒瓶）、一句話 */}
                  <div className="flex rounded-[16px] bg-white/[0.06] px-1 py-4">
                    {detail.odds.steps.map((s, i) => (
                      <Fragment key={s}>
                        {i > 0 && (
                          <div
                            aria-hidden
                            className="w-px shrink-0 bg-white/10"
                          />
                        )}
                        <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 px-1 text-center">
                          <span className="text-[12px] tabular-nums text-white/50">
                            {i + 1}
                          </span>
                          <svg
                            width="26"
                            height="26"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="white"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden
                          >
                            {STEP_ICONS[i]}
                          </svg>
                          <p className="mt-0.5 whitespace-pre-line text-[13px] leading-[1.4] text-white/90">
                            {s}
                          </p>
                        </div>
                      </Fragment>
                    ))}
                  </div>
                </div>
              )}

              {/* 一般商品的概覽、規格、重點卡、大家怎麼說。盲盒（有機率卡）的內容已經畫成
                  上面的酒款卡與保底區塊，這幾段都不放 */}
              {detail && !detail.odds && !voucher && (
                <>
                  {overviewBlock}

                  <div className="mt-7 border-t border-[#eef0f1] pt-6">
                    <p className="mb-3.5 text-[15px] font-bold text-gray-800">
                      規格
                    </p>
                    {detail.specs.map((row, i) => (
                      <div
                        key={row.label}
                        className="flex rounded-[8px] px-1 py-2.5"
                        style={{
                          background: i % 2 ? "#f8f9fa" : "transparent",
                        }}
                      >
                        <p className="w-[34%] shrink-0 text-[13.5px] text-[#a1a5ac]">
                          {row.label}
                        </p>
                        <p className="flex-1 text-[13.5px] font-semibold text-gray-800">
                          {row.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  {detail.highlights.length > 0 && (
                    <div className="mt-7 rounded-[16px] border border-[#e8eaed] p-[18px]">
                      {detail.highlightSummary && (
                        <>
                          <p className="mb-3.5 text-[13.5px] text-[#a1a5ac]">
                            {detail.highlightSummary}
                          </p>
                          <div className="mb-4 h-px bg-[#eef0f1]" />
                        </>
                      )}
                      <div className="flex">
                        {detail.highlights.map((h, i) => (
                          <div
                            key={h.title}
                            className="min-w-0 flex-1 px-1.5"
                            style={{
                              borderLeft:
                                i === 0 ? "none" : "1px solid #eef0f1",
                            }}
                          >
                            <p className="text-[13.5px] font-bold leading-[1.4] text-gray-800">
                              {h.title}
                            </p>
                            <p className="mt-1.5 text-[13px] text-[#a1a5ac]">
                              {h.sub}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 淺灰塊，跟票券那幾塊同一個底色：都是「補充說明」這一類的東西，
                      不該一個有框一個有底，看起來像兩套系統。
                      內容來源的說明不放在塊裡，跟其他注意事項一起收到頁面最後 */}
                  <div className="mt-7 rounded-[16px] bg-[#f7f8f9] p-4">
                    <p className="mb-3 text-[15px] font-bold text-gray-800">
                      大家怎麼說
                    </p>
                    {detail.reviewText ? (
                      <>
                        <p className="text-[14px] leading-[1.85] text-gray-800">
                          {detail.reviewText}
                        </p>
                        <div className="mt-3.5 flex flex-wrap gap-2">
                          {detail.reviewTags.map((t) => (
                            <span
                              key={t}
                              className="rounded-full bg-white px-3.5 py-1.5 text-[13px] text-gray-800"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="text-[14px] leading-[1.7] text-[#a1a5ac]">
                        這個還沒人討論過，要不要第一個試試看
                      </p>
                    )}
                  </div>
                </>
              )}

              {/* 票券的內容：使用說明、適用範圍、有效期限、退訂規定，一塊一張淺灰卡。
                  使用說明是 3TEZ 的商品說明原文，整段照搬：拆不出「粗體標題：說明」
                  那種結構，硬拆就變成我們自己編的摘要，跟他們的原文對不起來。
                  原文自己的換行要留著，不然會變成一面讀不下去的灰牆。
                  退訂規定放在買之前講，不是等人想退的時候才說 */}
              {voucher && (
                <div className="mt-6 flex flex-col gap-3">
                  <VoucherBlock title="使用說明">
                    <p className="whitespace-pre-line text-[14px] leading-[22px] text-gray-600">
                      {voucher.terms}
                    </p>
                  </VoucherBlock>
                  <VoucherBlock title="適用範圍">
                    <VoucherWhereBody where={voucher.where} />
                  </VoucherBlock>
                  <VoucherBlock title="有效期限">
                    <p className="text-[14px] leading-[22px] text-gray-600">
                      {expiryLabel(voucher.expiry)}
                    </p>
                  </VoucherBlock>
                  <VoucherBlock title="退訂規定">
                    <p className="text-[14px] leading-[22px] text-gray-600">
                      {voucher.refundPolicy}
                    </p>
                  </VoucherBlock>
                </div>
              )}

              {/* 商品圖多半直接取自來源網站，圖上常印著那邊的活動訊息，在這裡買並不適用。
                放在內容最後，不壓在圖上、也不擋在商品資訊前面。
                頁面上的注意事項（這句跟「大家怎麼說」裡的 AI 說明）共用 Note，
                同一個字級跟灰，各自貼著它說明的東西，看起來才像同一類小字。
                沒有圖的商品不顯示；藏酒盒的圖是自己做的，沒有活動訊息，也不顯示 */}
              {detail?.reviewText && (
                <Note className="mt-6">
                  大家怎麼說由 AI 整理自社群公開討論，非逐字引用
                </Note>
              )}
              {card.image && !isBlindBoxProduct(card.id) && !voucher && (
                <Note className={detail?.reviewText ? "mt-1.5" : "mt-6"}>
                  圖片上的活動優惠不適用於 AIFIAN 購買
                </Note>
              )}
              {/* 盲盒的機率說明、交易與酒類警語：跟其他注意事項一起放在最下面 */}
              {detail?.odds &&
                [detail.odds.note, ...detail.odds.legal].map((line, i) => (
                  <Note key={line} className={i === 0 ? "mt-6" : "mt-1.5"}>
                    {line}
                  </Note>
                ))}

              {/* 延伸商品：看完一個還有下一個。
                  放在最後、在注意事項下面，是因為它不是這個商品的資訊，
                  是「看完了要去哪」的出口。點進去接在這一串後面，
                  往回滑就回得到剛剛那個，所以可以一直逛不會迷路。
                  深色的藏酒盒頁另有一套視覺，這一區先不進去 */}
              {!dark && (
                <RelatedGrid
                  cards={relatedCards(
                    card,
                    trail.map((t) => t.id),
                  )}
                  onOpen={openRelated}
                />
              )}
            </div>
          </div>
        </div>

        {/* 底部固定的操作列（照參考圖）：左邊文字按鈕「繼續聊」帶著這個商品回對話，
            右邊兩顆膠囊按鈕是加入購物車跟立即結帳 */}
        <div
          className={`flex shrink-0 items-center gap-2.5 border-t px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 ${
            dark ? "border-white/10 bg-gray-800" : "border-[#eef0f1] bg-white"
          }`}
        >
          <button
            onClick={() => onAsk(card)}
            className={`flex shrink-0 items-center gap-1 px-1.5 text-[15px] ${
              dark ? "text-white/70" : "text-[#4a5565]"
            }`}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10 4.5c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6Z" />
              <path d="M18 3v4M16 5h4" />
              <path d="M18.5 16.5v3M17 18h3" />
            </svg>
            繼續聊
          </button>
          {added ? (
            <button
              onClick={() => onToggleCart(card)}
              className="flex h-11 flex-1 items-center justify-center gap-1 rounded-full border-[1.5px] border-[#1f8a5b] bg-[rgba(31,138,91,0.08)] text-[15px] font-semibold text-[#1f8a5b]"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
              已加入
            </button>
          ) : (
            <button
              onClick={() => onToggleCart(card)}
              className={`flex h-11 flex-1 items-center justify-center rounded-full border-[1.5px] text-[15px] font-semibold ${
                dark
                  ? "border-white text-white"
                  : "border-gray-800 text-gray-800"
              }`}
            >
              加入購物車
            </button>
          )}
          <button
            onClick={() => onBuy(card)}
            className="flex h-11 flex-1 items-center justify-center rounded-full bg-[#ef4d4d] text-[15px] font-semibold text-white shadow-[0_4px_12px_rgba(239,77,77,0.35)]"
          >
            立即結帳
          </button>
        </div>
      </div>

      {/* 酒款細節頁：從盲盒盒內點酒打開，蓋在整個細節頁上面，返回就回到盲盒 */}
      {wineId &&
        (() => {
          const pool = BLIND_BOXES.flatMap((b) => b.pool).find(
            (w) => w.id === wineId,
          );
          const detailOfWine = WINE_DETAILS[wineId];
          const photo = detail?.odds?.tiers
            .flatMap((t) => t.wines)
            .find((w) => w.id === wineId)?.image;
          if (!pool || !detailOfWine || !photo) return null;
          return (
            <WineDetail
              key={wineId}
              wine={detailOfWine}
              name={pool.name}
              value={pool.value}
              image={photo}
              onClose={() => setWineId(null)}
            />
          );
        })()}
    </>,
    frame,
  );
}

// 延伸商品的格子：兩欄、直式、沒有按鈕。
//
// 用兩欄不用橫滑：橫滑要換一個手勢，而人逛到這裡已經在往下捲了，
// 讓他繼續捲就好。兩欄也看得到比較多個，一眼掃得過去。
function RelatedGrid({
  cards,
  onOpen,
}: {
  cards: RecCard[];
  onOpen: (card: RecCard) => void;
}) {
  if (cards.length === 0) return null;
  return (
    <>
      {/* 這一區不是這個商品的資訊，是看完之後的出口，所以不能只是空一段：
          用一條通到兩邊的粗灰帶把頁面切斷，上面那些講完了，下面是另一件事。
          細線不夠，細線讀起來還是同一篇裡的分段 */}
      <div className="-mx-5 mt-8 h-2.5 bg-[#eceef1]" />
      <div className="mt-6">
        <p className="mb-3 text-[15px] font-bold text-gray-800">還有這些</p>
        <div className="grid grid-cols-2 gap-x-3 gap-y-5">
          {cards.map((c) => (
            <button
              key={c.id}
              onClick={() => onOpen(c)}
              className="flex flex-col gap-2 text-left"
            >
              <div className="aspect-square w-full overflow-hidden rounded-[12px] bg-[#f0f2f5]">
                {c.image && (
                  <img
                    src={c.image}
                    alt={c.name}
                    className="size-full object-cover"
                  />
                )}
              </div>
              {/* 品名留滿兩行：名字長短不一的時候價格才會對齊成一列 */}
              <p className="line-clamp-2 min-h-[40px] text-[14px] leading-[20px] text-gray-800">
                {c.name}
              </p>
              <p className="text-[15px] font-semibold leading-5 text-gray-800">
                NT${c.price.toLocaleString()}
              </p>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

// 票券內容區的一塊：淺灰卡、粗體小標，跟商品的規格／重點卡同一個節奏
function VoucherBlock({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[16px] bg-[#f7f8f9] p-4">
      <p className="mb-2 text-[15px] font-bold leading-[22px] text-gray-800">
        {title}
      </p>
      {children}
    </div>
  );
}
