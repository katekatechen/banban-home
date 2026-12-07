"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import BackHeader from "../_components/BackHeader";
import type { CartMode } from "../_components/Cart";
import Checkout from "../_components/Checkout";
import ProductSheet from "../_components/ProductSheet";
import StatusBar from "../_components/StatusBar";
import TicketCertificate from "../_components/TicketCertificate";
import {
  addToCart,
  loadCart,
  removeFromCart,
  saveCart,
  setPendingPrompt,
  type CartItem,
  type RecCard,
} from "../_lib/chat-storage";
import {
  daysLeft,
  deadTickets,
  EXPIRING_DAYS,
  issuingTickets,
  placeOrder,
  ticketExpiry,
  ticketState,
  usableTickets,
  useTickets,
  type Ticket,
} from "../_lib/orders";
import { usePageSlide } from "../_lib/page-transition";
import {
  expiryLabel,
  getVoucher,
  isVoucher,
  voucherCardOf,
  voucherTitle,
} from "../_lib/vouchers";

// 我的票券：買來的票券集中在這裡，跟訂單分開。
//
// 分開的理由不只是「訂單裡藏太深」：訂單是買賣紀錄，看一次就結束，依購買日排；
// 票券是資產，會反覆打開，而且有期限壓力，要依到期日排。同一張票券在訂單裡
// 是一筆付款明細，在這裡是一張能用的券。
//
// 只有兩個分頁：可使用、已失效。沒有「全部」——打開這一頁的時候想問的幾乎
// 都是「我現在有什麼能用」，全部會把能用的跟死掉的混在一起。
// 分頁一分，清單裡也不需要小標題了：同一個分頁狀態類別一致，細節由每一列自己講。

type Tab = "usable" | "dead";

// 票根左邊圖的寬度，缺口就咬在這個位置上
const IMAGE_W = 96;
const NOTCH = 8;

export default function TicketsPage() {
  const router = useRouter();
  const { style, exit } = usePageSlide();
  useTickets();
  const [openId, setOpenId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("usable");
  // ?order=GO-xxx：從訂單詳情的「查看票券」進來，只看那一筆訂單開出來的票。
  // 不篩的話，買五張的人進來要在整個清單裡自己認哪幾張是這筆訂單的。
  // 用 window.location.search 不用 useSearchParams()，避免整頁進 Suspense
  const [orderId, setOrderId] = useState<string | null>(null);
  useEffect(() => {
    setOrderId(new URLSearchParams(window.location.search).get("order"));
  }, []);
  // 再買一張走的是一般購物流程：細節頁、購物車、結帳，跟其他地方同一套
  const [cart, setCart] = useState<CartItem[]>([]);
  const [sheetCard, setSheetCard] = useState<RecCard | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutMode, setCheckoutMode] = useState<CartMode | undefined>();
  const [checkoutOnly, setCheckoutOnly] = useState<string | undefined>();
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => setCart(loadCart()), []);
  useEffect(() => saveCart(cart), [cart]);
  const addedIds = cart.map((it) => it.card.id);

  const showToast = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(null), 2200);
  };

  // 開立中排在可使用那一組的最上面：剛買完進來，第一眼要看到的就是它
  const all =
    tab === "usable"
      ? [...issuingTickets(), ...usableTickets()]
      : deadTickets();
  const list = orderId ? all.filter((t) => t.orderId === orderId) : all;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white" style={style}>
      <StatusBar />
      <BackHeader
        title={orderId ? "這筆訂單的票券" : "我的票券"}
        onBack={() => exit(() => router.back())}
      />

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10">
        {/* 狀態切換用膠囊，跟訂單紀錄的狀態篩選同一套控制項 */}
        <div className="flex gap-2.5 px-4 pb-2 pt-4">
          {(
            [
              ["usable", "可使用"],
              ["dead", "已失效"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`rounded-full px-5 py-2 text-[15px] font-semibold ${
                tab === key
                  ? "bg-[#1e2939] text-white"
                  : "border border-[#e5e7eb] text-gray-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 篩在某一筆訂單的時候，要給一條回得去看全部的路，
            不然人會以為自己其他的票不見了 */}
        {orderId && (
          <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-1">
            <p className="min-w-0 flex-1 truncate text-[13px] text-[#9aa3af]">
              只顯示訂單 {orderId}
            </p>
            <button
              onClick={() => setOrderId(null)}
              className="shrink-0 text-[13px] font-semibold text-gray-800 underline underline-offset-2"
            >
              看全部票券
            </button>
          </div>
        )}

        {list.length === 0 ? (
          <p className="px-5 py-[60px] text-center text-[14px] text-[#a1a5ac]">
            {tab === "usable" ? "目前沒有可以使用的票券" : "沒有失效的票券"}
          </p>
        ) : (
          <div className="flex flex-col gap-3 px-4 pt-1">
            {list.map((t) => (
              <TicketCard
                key={t.id}
                ticket={t}
                onOpen={() => setOpenId(t.id)}
              />
            ))}
          </div>
        )}
      </div>

      {openId && (
        <TicketCertificate
          ticketId={openId}
          onClose={() => setOpenId(null)}
          onRebuy={(voucherId) => {
            // 先收掉憑證頁，再開細節頁：兩層疊著會看不出自己在哪
            setOpenId(null);
            setSheetCard(voucherCardOf(voucherId) ?? null);
          }}
        />
      )}

      {sheetCard && (
        <ProductSheet
          cards={[sheetCard]}
          startIndex={0}
          addedIds={addedIds}
          onToggleCart={(card) =>
            setCart(
              addedIds.includes(card.id)
                ? removeFromCart(cart, card.id)
                : addToCart(cart, card),
            )
          }
          onBuy={(card) => {
            if (!addedIds.includes(card.id)) setCart(addToCart(cart, card));
            // 細節頁不收：返回就回到剛才在看的那一張券
            setCheckoutMode(isVoucher(card.id) ? "voucher" : "goods");
            setCheckoutOnly(card.id);
            setCheckoutOpen(true);
          }}
          onAsk={(card) => {
            setSheetCard(null);
            setPendingPrompt(`我想多了解「${card.name}」`);
            router.push("/v15");
          }}
          onClose={() => setSheetCard(null)}
        />
      )}

      {checkoutOpen && (
        <Checkout
          cart={cart}
          initialMode={checkoutMode}
          onlyId={checkoutOnly}
          onCartChange={setCart}
          onClose={() => setCheckoutOpen(false)}
          onPaid={(paidIds, totals) => {
            placeOrder(
              cart.filter((it) => paidIds.includes(it.card.id)),
              totals,
            );
            setCart(cart.filter((it) => !paidIds.includes(it.card.id)));
            setCheckoutOpen(false);
            setSheetCard(null);
            // 買完就留在這一頁：新的票券會直接出現在「可使用」最上面
            showToast("訂單已成立，票券開立中");
          }}
        />
      )}

      {toast && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-[calc(24px+env(safe-area-inset-bottom))] z-[95] flex justify-center px-4"
          aria-live="polite"
        >
          <p className="corp-toast rounded-lg bg-[#0c0e11]/80 px-4 py-3 text-[16px] leading-6 text-white backdrop-blur-[4px]">
            {toast}
          </p>
        </div>
      )}
    </div>
  );
}

function TicketCard({
  ticket,
  onOpen,
}: {
  ticket: Ticket;
  onOpen: () => void;
}) {
  const v = getVoucher(ticket.voucherId);
  if (!v) return null;
  const state = ticketState(ticket);
  // 開立中不是失效，不該整張變灰；但也還不能用，所以也不是一般可使用的樣子
  const issuing = state === "issuing";
  const dead = state !== "usable" && !issuing;
  // 日期一律取這張票自己的到期日，不是商品的：同一張券買兩次，到期日可能不同。
  // 三種情況沒有日期：還在開立、無使用期限、期限只給一段文字說明
  const expiresAt = ticketExpiry(ticket);
  const left = daysLeft(expiresAt);
  const expiring = state === "usable" && left <= EXPIRING_DAYS;

  // 每一列自己交代是哪一種狀態、什麼時候，分頁就不用再掛小標題
  const note =
    state === "issuing"
      ? "開立中，通常幾秒內就好"
      : state === "used"
        ? `${ticket.usedAt} 已核銷`
        : state === "expired"
          ? `${expiresAt} 已到期`
          : state === "voided"
            ? ticket.refunded
              ? "已退訂"
              : "訂單已取消，票券失效"
            : expiring
              ? `剩 ${Math.max(left, 0)} 天・${expiresAt} 到期`
              : expiresAt
                ? `${expiresAt} 到期`
                : expiryLabel(v.expiry);

  // 票根造型：左邊圖滿版、右邊白色券面，兩塊交界處上下各挖一個圓缺口，
  // 中間一條虛線當撕線。缺口是用兩個 radial-gradient 遮罩把卡片咬掉，
  // 不是疊白色圓形，所以列表底色換成什麼都不會露餡。
  // 陰影放在外層並用 filter 畫，這樣陰影會跟著咬過的輪廓走，不會補回缺口。
  const notch = `radial-gradient(circle ${NOTCH}px at ${IMAGE_W}px 0, transparent ${NOTCH}px, #000 ${
    NOTCH + 0.5
  }px), radial-gradient(circle ${NOTCH}px at ${IMAGE_W}px 100%, transparent ${NOTCH}px, #000 ${
    NOTCH + 0.5
  }px)`;

  return (
    <button
      onClick={onOpen}
      className="block w-full text-left"
      style={{ filter: "drop-shadow(0 1px 6px rgba(30, 41, 57, 0.12))" }}
    >
      <span
        className="flex w-full items-stretch overflow-hidden rounded-[14px] bg-white"
        style={{
          minHeight: 92,
          WebkitMaskImage: notch,
          maskImage: notch,
          WebkitMaskComposite: "source-in",
          maskComposite: "intersect",
        }}
      >
        <span
          role="img"
          aria-label={v.name}
          className={`shrink-0 bg-[#f3f4f6] bg-cover bg-center ${
            dead ? "opacity-45" : ""
          }`}
          style={{ width: IMAGE_W, backgroundImage: `url('${v.image}')` }}
        />
        <span className="relative flex min-w-0 flex-1 flex-col justify-center gap-1 py-3.5 pl-4 pr-4">
          {/* 撕線：上下留一點，不要直直撞進缺口裡 */}
          <span
            aria-hidden
            className="absolute bottom-2.5 left-0 top-2.5 border-l border-dashed border-[#d3d8de]"
          />
          {/* 標題帶著【品牌】，長的就讓它斷行，不截斷：票券名稱的後半段
              （哪一種房型、哪一種杯型）正是分辨兩張券的關鍵 */}
          <span
            className={`text-[17px] font-semibold leading-6 ${
              dead ? "text-[#9aa3af]" : "text-gray-800"
            }`}
          >
            {voucherTitle(v)}
          </span>
          <span
            className={`text-[13px] leading-[18px] ${
              expiring ? "font-semibold text-[#00c07f]" : "text-[#9aa3af]"
            }`}
          >
            {note}
          </span>
        </span>
      </span>
    </button>
  );
}
