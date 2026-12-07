"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  addToCart,
  cartCountOf,
  removeFromCart,
  type CartItem,
  type RecCard,
} from "../_lib/chat-storage";
import { isVoucher } from "../_lib/vouchers";

// 這次結哪一種。票券是 3TEZ 開的、商品要備貨出貨，兩邊訂單走不一樣的流程，
// 所以一次只能結一種
export type CartMode = "voucher" | "goods";
import ProductSheet from "./ProductSheet";

// 購物車頁：照現行 App 的購物車，點右上角購物車進來，是結帳前獨立的一頁。
// 這裡只做兩件事：看有什麼、把不要的移除；數量、備註、地址都留到結帳頁，
// 所以這頁沒有數量加減也沒有勾選。
//
// 底部只報商品原價的合計，不在這裡講回饋折抵：折抵多少是結帳頁才決定的事
// （可以改折抵金額、還要加運費），在這裡先給一個數字，到結帳頁又變一個，反而更亂。
// 跟結帳頁一樣用 portal 掛到 #v15-frame，才蓋得過 tabbar
const money = (n: number) => `NT$${n.toLocaleString()}`;

export default function Cart({
  cart,
  onCartChange,
  onCheckout,
  onClose,
  onAsk,
}: {
  cart: CartItem[];
  onCartChange: (cart: CartItem[]) => void;
  // onlyId：從購物車裡的細節頁直接結帳時，只結那一件
  onCheckout: (mode: CartMode, onlyId?: string) => void;
  onClose: () => void;
  // 從細節頁的「繼續聊」回到對話，由外面的分頁決定怎麼帶過去
  onAsk?: (card: RecCard) => void;
}) {
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  // 點商品列開出的細節頁。開的瞬間把當下的清單拍一份快照帶進去，
  // 之後在細節頁把商品移除時，左右滑動的那一疊不會跟著少一張、跳到別的商品
  const [detail, setDetail] = useState<{
    cards: RecCard[];
    index: number;
  } | null>(null);
  // 這次要結哪一組。預設跟著最後加進購物車的那一件走，那是人最後的意圖
  const [mode, setMode] = useState<CartMode>(() =>
    cart.length > 0 && isVoucher(cart[cart.length - 1].card.id)
      ? "voucher"
      : "goods",
  );
  useEffect(() => {
    setFrame(document.getElementById("v15-frame"));
  }, []);
  if (!frame) return null;

  // ── 票券與一般商品分組，一次只結一組 ──────────────────────
  //
  // 兩種東西混在一起列的時候，看不出它們待會要分開結帳。
  // 分組是把這件事提前講，選一組是把這個決定提前做：
  // 在購物車就選好，進結帳頁看到的金額才是真的要付的金額。
  //
  // 不做成兩個 tab：東西一旦被藏到另一個 tab，人就會忘記自己放過什麼。
  // 只有一種的時候不分組、也不用選，那是多餘的框。
  const vouchers = cart.filter((it) => isVoucher(it.card.id));
  const goods = cart.filter((it) => !isVoucher(it.card.id));
  const grouped = vouchers.length > 0 && goods.length > 0;
  // 細節頁靠索引認商品，所以左右滑的那一疊要跟畫面上的順序一致
  const ordered = grouped ? [...vouchers, ...goods] : cart;
  const sumOf = (list: CartItem[]) =>
    list.reduce((sum, it) => sum + it.card.price * it.qty, 0);

  // 一邊的東西被移光的時候，選到的那一組可能已經不存在了，
  // 這時候就跟著剩下的那一種走，不然底部會是一顆結不出東西的按鈕
  const effectiveMode: CartMode = !grouped
    ? vouchers.length > 0
      ? "voucher"
      : "goods"
    : mode;
  const picked = effectiveMode === "voucher" ? vouchers : goods;
  // 合計只算這次要結的那一組：把結不到的東西也加進去，那個數字會騙人
  const count = cartCountOf(picked);
  const total = sumOf(picked);

  return createPortal(
    <div
      className="absolute inset-0 z-[60] flex flex-col bg-white"
      style={{ animation: "fadeIn 200ms ease" }}
    >
      <div className="h-[env(safe-area-inset-top)] shrink-0 sm:h-10" />
      {/* 標題置中，返回鍵壓在左邊（跟現行 App 一樣） */}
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
        <p className="text-[17px] font-bold text-gray-800">購物車</p>
      </div>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {cart.length === 0 ? (
          <p className="px-5 py-[60px] text-center text-[14px] text-[#a1a5ac]">
            購物車是空的
          </p>
        ) : (
          (grouped
            ? [
                { title: "電子票券", items: vouchers, mode: "voucher" as const },
                { title: "一般商品", items: goods, mode: "goods" as const },
              ]
            : [{ title: "", items: ordered, mode: effectiveMode }]
          ).map((group) => {
            const on = group.mode === effectiveMode;
            return (
            <div key={group.title}>
              {grouped && (
                // 整條標題都能點，不是只有那顆圈圈：手指點的是「這一組」，
                // 不是一個 18 像素的目標
                // 黏在最上面：東西多的時候捲到一半，要還看得出自己在哪一組、
                // 這組有沒有被選到，不然底部那個金額會不知道是從哪來的
                <button
                  onClick={() => setMode(group.mode)}
                  aria-pressed={on}
                  className="sticky top-0 z-[2] flex w-full items-center gap-2.5 bg-[#f7f8f9] px-4 py-2.5 text-left"
                >
                  <span
                    aria-hidden
                    className="flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors"
                    style={{
                      borderColor: on ? "#ff5050" : "#cfd3d8",
                      background: on ? "#ff5050" : "transparent",
                    }}
                  >
                    {on && (
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#fff"
                        strokeWidth="3.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="m5 13 4 4L19 7" />
                      </svg>
                    )}
                  </span>
                  <span className="min-w-0 flex-1 text-[13px] font-semibold text-gray-800">
                    {group.title}
                  </span>
                  <span className="shrink-0 text-[13px] text-[#9aa3af]">
                    {cartCountOf(group.items)} 件・{money(sumOf(group.items))}
                  </span>
                </button>
              )}
              {group.items.map((it, i) => (
                <div
                  key={it.card.id}
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    setDetail({
                      cards: ordered.map((c) => c.card),
                      index: ordered.indexOf(it),
                    })
                  }
                  className="flex items-start gap-3 px-4 py-3.5 text-left active:bg-[#f7f8f9]"
                  style={{
                    borderTop: i === 0 ? "none" : "1px solid #f0f2f4",
                    // 沒選到的那一組壓淡，但照樣點得進去、移得掉：
                    // 它只是這次不結，不是壞了
                    opacity: on ? 1 : 0.45,
                  }}
                >
                  <div
                    role="img"
                    aria-label={it.card.name}
                    className="size-12 shrink-0 rounded-[8px] bg-[#f0f2f4] bg-cover bg-center"
                    style={{
                      backgroundImage: it.card.image
                        ? `url('${it.card.image}')`
                        : undefined,
                    }}
                  />
                  {/* 品名自己一行、金額自己一行：現行版的品名很長（常含括號規格），
                      跟金額擠在同一列的話，品名被壓到剩一半寬、四五個字就斷一次，
                      金額也會被推成每一列都不同的起點，一排看下來是歪的。
                      拆成上下之後品名有整行可用，金額全部對齊同一個左緣 */}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[15px] font-semibold leading-[1.4] text-gray-800">
                      {it.card.name}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-3">
                      <p className="text-[15px] text-gray-800">
                        {money(it.card.price * it.qty)}
                      </p>
                      {/* 垃圾桶取代「移除」兩個字：這一列右邊只會有這一個動作，
                          不用讀字也知道是什麼。按鈕本身留 40 的寬高當觸控範圍，
                          圖形只有 19。顏色用灰的不是紅的：一排全是紅色垃圾桶，
                          整頁的重心會跑到「刪掉東西」上，但這頁是來買東西的 */}
                      <button
                        onClick={(e) => {
                          // 不要連帶開啟細節頁
                          e.stopPropagation();
                          onCartChange(removeFromCart(cart, it.card.id));
                        }}
                        aria-label={`移除 ${it.card.name}`}
                        className="-my-2 -mr-2.5 flex size-10 shrink-0 items-center justify-center text-[#9aa3af]"
                      >
                        <svg
                          width="19"
                          height="19"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden
                        >
                          <path d="M3 6h18" />
                          <path d="M8 6V4h8v2" />
                          <path d="M6 6l1 14h10l1-14" />
                          <path d="M10 10v6M14 10v6" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            );
          })
        )}
      </div>

      {cart.length > 0 && (
        <div className="shrink-0 border-t border-[#e8eaed] bg-white px-4 pb-[calc(14px+env(safe-area-inset-bottom))] pt-3">
          <div className="flex items-end justify-between gap-3">
            <p className="text-[13px] text-[#a1a5ac]">{count} 件合計</p>
            <p className="shrink-0 text-[26px] font-bold text-gray-800">
              {money(total)}
            </p>
          </div>
          <button
            onClick={() => onCheckout(effectiveMode)}
            className="mt-3 flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#ff5050] text-[16px] font-semibold text-white"
          >
            立即結帳
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </div>
      )}

      {/* 商品細節頁：從購物車點進來，跟兌換分頁一樣從右邊推進來。
          購物車本身是 z-60，所以細節頁要往上疊才蓋得過去 */}
      {detail && (
        <ProductSheet
          cards={detail.cards}
          startIndex={detail.index}
          addedIds={cart.map((it) => it.card.id)}
          present="push"
          z={70}
          onToggleCart={(card) =>
            onCartChange(
              cart.some((it) => it.card.id === card.id)
                ? removeFromCart(cart, card.id)
                : addToCart(cart, card),
            )
          }
          onBuy={(card) => {
            if (!cart.some((it) => it.card.id === card.id))
              onCartChange(addToCart(cart, card));
            // 細節頁留著：結帳頁疊在上面，返回就回到這一頁
            onCheckout(isVoucher(card.id) ? "voucher" : "goods", card.id);
          }}
          onAsk={(card) => {
            setDetail(null);
            onClose();
            onAsk?.(card);
          }}
          onClose={() => setDetail(null)}
        />
      )}
    </div>,
    frame,
  );
}
