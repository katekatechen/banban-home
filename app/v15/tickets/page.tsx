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
  EXPIRING_DAYS,
  issuingTickets,
  pastTickets,
  placeOrder,
  ticketBadge,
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
// 一進來就是還能用的那幾張，沒有分頁。打開這一頁想問的幾乎都是
// 「我現在有什麼能用」，而分頁會讓人先做一次選擇才看得到答案，
// 而且三個分頁裡有兩個平常根本不會點。
//
// 用掉的、過期的收進右上角的「使用紀錄」：它們是查詢用的，不是每天要看的。
// 兩種放同一份紀錄裡沒問題，因為每一列都帶著自己的狀態膠囊，
// 「已核銷」跟「已到期」一眼分得出來，不需要再切兩個分頁。
//
// 列表上每一列都有狀態膠囊，跟訂單紀錄同一套：左邊講時間，右邊講狀態。
// 快到期的那幾張因此在清單上就看得出來，不用點進去。

// 票根左邊圖的寬度，缺口就咬在這個位置上
const IMAGE_W = 96;
const NOTCH = 8;

export default function TicketsPage() {
  const router = useRouter();
  const { style, exit } = usePageSlide();
  useTickets();
  const [openId, setOpenId] = useState<string | null>(null);
  // 使用紀錄做成蓋在上面的一層，不是另一頁：購物車、結帳、憑證那套東西
  // 都在這一頁裡，開一個新路由等於把它們整組複製一份
  const [history, setHistory] = useState(false);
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

  // 開立中排在最上面：剛買完進來，第一眼要看到的就是它
  const list = [...issuingTickets(), ...usableTickets()];
  const past = pastTickets();

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white" style={style}>
      <StatusBar />
      <BackHeader
        title="我的票券"
        onBack={() => exit(() => router.back())}
        right={
          <button
            onClick={() => setHistory(true)}
            className="text-[15px] text-[#00b8d4]"
          >
            使用紀錄
          </button>
        }
      />

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10 pt-4">
        {list.length === 0 ? (
          <p className="px-5 py-[60px] text-center text-[14px] text-[#a1a5ac]">
            目前沒有可以用的票券
          </p>
        ) : (
          <div className="flex flex-col gap-3 px-4">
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

      {/* 使用紀錄：整片蓋上來，返回鍵收掉。用掉的跟沒用到的排在一起，
          依「結束的那一天」倒序，誰是哪一種看膠囊 */}
      {history && (
        <div className="absolute inset-0 z-[80] flex flex-col bg-white">
          <StatusBar />
          <BackHeader title="使用紀錄" onBack={() => setHistory(false)} />
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10 pt-4">
            {past.length === 0 ? (
              <p className="px-5 py-[60px] text-center text-[14px] text-[#a1a5ac]">
                還沒有用掉或失效的票券
              </p>
            ) : (
              <div className="flex flex-col gap-3 px-4">
                {past.map((t) => (
                  <TicketCard
                    key={t.id}
                    ticket={t}
                    onOpen={() => setOpenId(t.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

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
  // 不再把結束的票刷淡。刷淡是用來說「這張已經不能用了」，
  // 但狀態現在由右邊的膠囊講，再淡一次是同一句話講兩遍，
  // 而且使用紀錄整頁都是結束的票，整頁灰掉只會變得難讀
  // 日期一律取這張票自己的到期日，不是商品的：同一張券買兩次，到期日可能不同。
  // 三種情況沒有日期：還在開立、無使用期限、期限只給一段文字說明
  const expiresAt = ticketExpiry(ticket);
  const left = daysLeft(expiresAt);
  const expiring = state === "usable" && left <= EXPIRING_DAYS;

  // 狀態交給右邊的膠囊講，這一行只留時間，不要兩邊重複同一個詞
  const badge = ticketBadge(ticket);
  const note =
    state === "issuing"
      ? "通常幾秒內就好"
      : state === "used"
        ? ticket.usedAt
        : state === "expired"
          ? `${expiresAt} 到期`
          : state === "voided"
            ? ticket.refunded
              ? "訂單已退款"
              : "訂單已取消"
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
          className="shrink-0 bg-[#f3f4f6] bg-cover bg-center"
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
          <span className="text-[17px] font-semibold leading-6 text-gray-800">
            {voucherTitle(v)}
          </span>
          {/* 時間靠左、狀態靠右，跟訂單紀錄的卡片同一個排法 */}
          <span className="flex items-center justify-between gap-2">
            <span
              className={`min-w-0 flex-1 truncate text-[13px] leading-[18px] ${
                expiring ? "font-semibold text-[#f0a020]" : "text-[#9aa3af]"
              }`}
            >
              {note}
            </span>
            <span
              className="shrink-0 rounded-[5px] px-2 py-0.5 text-[13px] font-semibold text-white"
              style={{ backgroundColor: badge.bg }}
            >
              {badge.label}
            </span>
          </span>
        </span>
      </span>
    </button>
  );
}
