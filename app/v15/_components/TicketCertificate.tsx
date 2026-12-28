"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import BackHeader from "./BackHeader";
import RedeemSheet from "./RedeemSheet";
import StatusBar from "./StatusBar";
import UsedAskSheet from "./UsedAskSheet";
import {
  daysLeft,
  EXPIRING_DAYS,
  getTicket,
  ticketExpiry,
  ticketState,
  ticketUrl,
  useTickets,
} from "../_lib/orders";
import { EASING, PAGE_TRANSITION_MS } from "../_lib/page-transition";
import { expiryLabel, getVoucher, voucherTitle } from "../_lib/vouchers";
import VoucherWhereBody from "./VoucherWhere";

// 票券憑證頁：一張票券一頁。從訂單詳情點某一張票券進來，由右往左推上去。
//
// 廠商不給條碼或 QR 的圖，只給一張票一條連結，點開是他們自己的核銷頁，
// 條碼、序號、可用憑證數都長在那一頁上。所以這裡不畫憑證，
// 只留這張票是什麼、能不能用、有什麼限制。
//
// 「怎麼出示」的步驟也不寫：真正要做的事都在廠商那一頁上，
// 先在這裡講一次等於同一件事講兩次，而且我們講的還不一定跟他們的頁面一致。
// 出示就是置底那顆「開啟票券」，一個動作，不需要說明書。

export default function TicketCertificate({
  ticketId,
  onClose,
  onRebuy,
}: {
  ticketId: string;
  onClose: () => void;
  // 再買一張：只在還買得到的時候給，下架了就不給，免得把人帶到不存在的地方
  onRebuy?: (voucherId: string) => void;
}) {
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);
  // 核銷頁的內嵌 webview 是不是開著
  const [redeeming, setRedeeming] = useState(false);
  // 從核銷頁回來之後問一次「用掉了嗎」。問的時機正好是他記得最清楚的時候，
  // 比事後自己想起來要去標記可靠得多
  const [asking, setAsking] = useState(false);
  // 訂閱票券：核銷之後這一頁要馬上變樣子
  useTickets();
  const ticket = getTicket(ticketId);
  const voucher = ticket ? getVoucher(ticket.voucherId) : undefined;

  useEffect(() => {
    setFrame(document.getElementById("v15-frame"));
  }, []);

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

  if (!frame) return null;

  // 狀態由 ticketState 判，過期跟訂單取消也算不能用，不是只看有沒有核銷
  const state = ticket ? ticketState(ticket) : "usable";
  const usable = state === "usable";
  // 開立中：付款完成了，3TEZ 還沒把票開出來。這時候什麼都還沒有，
  // 序號、到期日都還沒定下來，所以不能開啟，也不給再買一次
  const issuing = state === "issuing";
  const stateLabel =
    state === "issuing"
      ? "開立中"
      : state === "used"
        ? "已核銷"
        : state === "expired"
          ? "已過期"
          : "已失效";
  // 失效的票都給再買，取消的也給：取消可能是我們取消的（缺貨、付款失敗），
  // 那種人本來就想要這張券卻沒拿到，補救的需求比用過的人更強。自己取消的人
  // 忽略一顆次要按鈕的代價很小，把需要補救的人留在死胡同的代價大。
  // 只有券本身下架了不給，不然會把人帶到一個買不到的地方
  const canRebuy =
    !!onRebuy && !!voucher && !usable && !issuing && !!getVoucher(voucher.id);

  // 標題底下那一行，規則跟列表完全一樣：狀態名由右上角的標籤講，
  // 這裡只講時間。同一張票在列表跟這一頁看到的那行字是同一句，
  // 點進來不用重新找自己在看什麼
  // 到期日不一定有：3TEZ 的期限有「無使用期限」跟「只給一段文字說明」兩種，
  // 那兩種算不出日期，也就沒有剩幾天、沒有過期，直接把商品頁那句話搬過來
  const expiry = ticket ? ticketExpiry(ticket) : undefined;
  const expiryNote = expiry
    ? `${expiry} 到期`
    : voucher
      ? expiryLabel(voucher.expiry)
      : "";
  const left = daysLeft(expiry);
  const expiring = usable && left <= EXPIRING_DAYS;
  const note =
    state === "issuing"
      ? "票券開立中，通常幾秒內就好"
      : state === "used"
        ? `${ticket?.usedAt ?? ""} 已核銷`
        : state === "expired"
          ? `${expiry ?? ""} 已到期`
          : state === "voided"
            ? ticket?.refunded
              ? "這張票券已退訂"
              : "這筆訂單已取消"
            : expiring
              ? `剩 ${Math.max(left, 0)} 天・${expiry} 到期`
              : expiryNote;

  return createPortal(
    <div
      className="absolute inset-0 z-[80] flex flex-col overflow-hidden bg-white"
      style={{
        transform: entered && !closing ? "translateX(0)" : "translateX(100%)",
        transition: entered
          ? `transform ${PAGE_TRANSITION_MS}ms ${EASING}`
          : "none",
      }}
    >
      <StatusBar />
      <BackHeader title="票券憑證" onBack={close} />

      {!ticket || !voucher ? (
        <p className="px-5 py-[60px] text-center text-[14px] text-[#a1a5ac]">
          找不到這張票券
        </p>
      ) : (
        <>
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 pt-3">
            <div className="flex items-start gap-3">
              <div
                role="img"
                aria-label={voucher.name}
                className="size-12 shrink-0 rounded-[8px] bg-[#f3f4f6] bg-cover bg-center"
                style={{ backgroundImage: `url('${voucher.image}')` }}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-semibold leading-6 text-gray-800">
                  {voucherTitle(voucher)}
                </p>
                <p
                  className={`mt-1 text-[13px] leading-[18px] ${
                    expiring ? "font-semibold text-[#00c07f]" : "text-[#9aa3af]"
                  }`}
                >
                  {note}
                </p>
              </div>
              <span
                className="shrink-0 rounded-[6px] px-2.5 py-1 text-[14px] font-semibold"
                style={{
                  backgroundColor: usable ? "#00c07f" : "#9aa3af",
                  color: "#ffffff",
                }}
              >
                {usable ? "未使用" : stateLabel}
              </span>
            </div>

            {/* 憑證底下的說明都是灰塊，跟上面那張白卡分開。
                不放面額：面額是把售價講成「原價多少」，我們不走這個敘事。
                使用說明是 3TEZ 的原文一整段，換行照原文留著 */}
            <Block title="適用範圍">
              <VoucherWhereBody where={voucher.where} />
            </Block>

            <Block title="使用說明">
              <p className="whitespace-pre-line text-[14px] leading-[22px] text-gray-600">
                {voucher.terms}
              </p>
            </Block>
          </div>

          {/* 置底單一動作：能用的票是「開啟票券」，不能用的票是「再買一次」。
              憑證改成廠商的連結之後，出示這件事就是一個動作，放在詳情頁
              固定的那個位置，不要混在說明裡變成一行字 */}
          {issuing ? (
            // 開立中：按鈕留在原位但不能按。拿掉按鈕的話，票開好的那一刻
            // 底下會突然長出一顆東西，頁面跳一下
            <div className="shrink-0 bg-white px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-2">
              <div className="flex h-[52px] w-full items-center justify-center rounded-full bg-[#f2f3f5] text-[17px] font-semibold text-[#9aa3af]">
                票券開立中
              </div>
            </div>
          ) : usable ? (
            <div className="shrink-0 bg-white px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-2">
              <button
                onClick={() => setRedeeming(true)}
                className="h-[52px] w-full rounded-full bg-[#ff3b3b] text-[17px] font-semibold text-white"
              >
                開啟票券
              </button>
              {/* 這一頁什麼都不說明。核銷怎麼運作、哪顆按鈕不能取消，
                  都等他關掉票券頁之後那張 sheet 再講：那時候他看過那一頁，
                  知道「已使用」長在哪裡，話才有對象。在他還沒看過之前就警告
                  一顆他沒見過的按鈕，只是噪音。

                  也不放「我已經使用了」。廠商的票券頁上已經有一顆「已使用」，
                  我們再放一顆，兩顆長得像同一件事但份量完全不同 */}

            </div>
          ) : (
            canRebuy && (
              <div className="shrink-0 bg-white px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-2">
                <button
                  onClick={() => onRebuy?.(voucher.id)}
                  className="h-[52px] w-full rounded-full border border-[#d3d8de] bg-white text-[17px] font-semibold text-gray-800 active:bg-gray-50"
                >
                  再買一次
                </button>
              </div>
            )
          )}
        </>
      )}

      {ticket && (
        <RedeemSheet
          url={ticketUrl(ticket)}
          host="ez.3tgds.com"
          open={redeeming}
          onClose={() => {
            setRedeeming(false);
            // 只有還沒標記過的才問。已經是已使用了就不用再問一次
            if (ticketState(ticket) === "usable") setAsking(true);
          }}
        />
      )}

      {ticket && (
        <UsedAskSheet
          open={asking}
          // 「還沒點」就把票券頁再開一次：他已經說用掉了，少按一次是一次。
          // 這裡不改任何狀態，核銷只能由他在那一頁上點，通知才會回來
          onReopen={() => {
            setAsking(false);
            setRedeeming(true);
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </div>,
    frame,
  );
}

function Block({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-3 rounded-[14px] bg-[#f7f8f9] px-4 py-3.5">
      {title && (
        <p className="mb-2 text-[15px] font-bold text-gray-800">{title}</p>
      )}
      {children}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start gap-6 py-1">
      <p className="w-[72px] shrink-0 text-[15px] text-[#9aa3af]">{label}</p>
      <p className="min-w-0 flex-1 text-[15px] leading-[22px] text-gray-800">
        {value}
      </p>
    </div>
  );
}
