"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import BackHeader from "./BackHeader";
import RedeemSheet from "./RedeemSheet";
import StatusBar from "./StatusBar";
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
import { getVoucher, voucherTitle } from "../_lib/vouchers";

// 票券憑證頁：一張票券一頁。從訂單詳情點某一張票券進來，由右往左推上去。
//
// 廠商不給條碼或 QR 的圖，只給一張票一條連結，點開是他們自己的核銷頁，
// 條碼、序號、可用憑證數都長在那一頁上。所以這裡不畫憑證，
// 只留這張票是什麼、能不能用、怎麼用，出示交給置底的「開啟票券」。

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
  const stateLabel =
    state === "used" ? "已核銷" : state === "expired" ? "已過期" : "已失效";
  // 失效的票都給再買，取消的也給：取消可能是我們取消的（缺貨、付款失敗），
  // 那種人本來就想要這張券卻沒拿到，補救的需求比用過的人更強。自己取消的人
  // 忽略一顆次要按鈕的代價很小，把需要補救的人留在死胡同的代價大。
  // 只有券本身下架了不給，不然會把人帶到一個買不到的地方
  const canRebuy = !!onRebuy && !!voucher && !usable && !!getVoucher(voucher.id);

  // 標題底下那一行，規則跟列表完全一樣：狀態名由右上角的標籤講，
  // 這裡只講時間。同一張票在列表跟這一頁看到的那行字是同一句，
  // 點進來不用重新找自己在看什麼
  const left = ticket ? daysLeft(ticketExpiry(ticket)) : 0;
  const expiring = usable && left <= EXPIRING_DAYS;
  const note =
    state === "used"
      ? `${ticket?.usedAt ?? ""} 於門市核銷`
      : state === "expired"
        ? `${ticket ? ticketExpiry(ticket) : ""} 到期`
        : state === "voided"
          ? "這筆訂單已取消"
          : expiring
            ? `剩 ${Math.max(left, 0)} 天・${ticket ? ticketExpiry(ticket) : ""} 到期`
            : `${ticket ? ticketExpiry(ticket) : ""} 到期`;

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
                {usable ? "可使用" : stateLabel}
              </span>
            </div>

            {/* 核銷方式：廠商只給一條連結，條碼、序號、可用憑證數都在他們的頁面上，
                我們這一頁不自己畫憑證。這裡只說清楚「點下去會發生什麼」，
                真正出示的動作交給底下那顆按鈕。
                失效的票連這段都不給：它已經沒有可以出示的東西 */}
            {usable && (
              <Block title="怎麼出示">
                <ul className="flex flex-col gap-2">
                  {[
                    "到店結帳時點下方的「開啟票券」，會開啟廠商的核銷頁面",
                    "把頁面上的條碼交給店員掃描，掃過就算核銷",
                    "核銷頁需要連網，建議到店再開啟",
                  ].map((t) => (
                    <li
                      key={t}
                      className="flex gap-1.5 text-[14px] leading-[22px] text-gray-600"
                    >
                      <span aria-hidden>•</span>
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </Block>
            )}

            {/* 憑證底下的說明都是灰塊，跟上面那張白卡分開 */}
            <Block>
              <Info label="適用範圍" value={voucher.where} />
              <Info label="面額" value={`$${voucher.faceValue.toLocaleString()}`} />
            </Block>

            <Block title="使用說明">
              <ul className="flex flex-col gap-2">
                {voucher.terms.map((t) => (
                  <li
                    key={t.title}
                    className="flex gap-1.5 text-[14px] leading-[22px] text-gray-600"
                  >
                    <span aria-hidden>•</span>
                    <span>
                      {t.title}：{t.sub}
                    </span>
                  </li>
                ))}
              </ul>
            </Block>
          </div>

          {/* 置底單一動作：能用的票是「開啟票券」，不能用的票是「再買一次」。
              憑證改成廠商的連結之後，出示這件事就是一個動作，放在詳情頁
              固定的那個位置，不要混在說明裡變成一行字 */}
          {usable ? (
            <div className="shrink-0 bg-white px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-2">
              <button
                onClick={() => setRedeeming(true)}
                className="h-[52px] w-full rounded-full bg-[#ff3b3b] text-[17px] font-semibold text-white"
              >
                開啟票券
              </button>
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
          onClose={() => setRedeeming(false)}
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
