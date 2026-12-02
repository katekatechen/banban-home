"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Barcode from "./Barcode";
import BackHeader from "./BackHeader";
import QrCode from "./QrCode";
import StatusBar from "./StatusBar";
import {
  daysLeft,
  EXPIRING_DAYS,
  getTicket,
  ticketExpiry,
  ticketState,
  useTickets,
} from "../_lib/orders";
import { EASING, PAGE_TRANSITION_MS } from "../_lib/page-transition";
import { getVoucher, voucherTitle } from "../_lib/vouchers";

// 票券憑證頁：一張票券一頁。從訂單詳情點某一張票券進來，由右往左推上去。
//
// 這一頁只負責「把票拿出來給人掃」：條碼、序號、QR，對應 3TEZ 的被掃核銷。
// 3TEZ 另外兩種核銷（消費者掃店家立牌、自主核銷）這裡不做，
// 參考 LINE 禮物的票券也是只出示不自己核銷。

// 撕線的高度，跟上半部的高度同一個數字；缺口就咬在這條線的兩端
const TEAR_Y = 142;
const CERT_NOTCH_R = 10;
const CERT_NOTCH = `radial-gradient(circle ${CERT_NOTCH_R}px at 0 ${TEAR_Y}px, transparent ${CERT_NOTCH_R}px, #000 ${
  CERT_NOTCH_R + 0.5
}px), radial-gradient(circle ${CERT_NOTCH_R}px at 100% ${TEAR_Y}px, transparent ${CERT_NOTCH_R}px, #000 ${
  CERT_NOTCH_R + 0.5
}px)`;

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
  const [copied, setCopied] = useState(false);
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

  const copy = async () => {
    if (!ticket) return;
    const serial = ticket.serial.replace(/\s/g, "");
    try {
      await navigator.clipboard.writeText(serial);
    } catch {
      // 視窗沒有焦點或沒給剪貼簿權限時 clipboard API 會直接拒絕，
      // 改用舊的選取複製；再失敗也沒關係，序號本來就看得到
      try {
        const ta = document.createElement("textarea");
        ta.value = serial;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        // 兩種都不行就算了
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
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

            {/* 失效的票不畫憑證：條碼跟 QR 對它已經沒有用處，留著只會變成
                一張蓋著灰幕、看起來壞掉的卡。什麼時候、因為什麼失效，
                標題底下那一行已經講完了 */}
            {usable && (
            <div
              className="relative mt-5"
              style={{ filter: "drop-shadow(0 4px 16px rgba(30, 41, 57, 0.14))" }}
            >
              <div
                className="relative overflow-hidden rounded-[20px] bg-white"
                style={{
                  WebkitMaskImage: CERT_NOTCH,
                  maskImage: CERT_NOTCH,
                  WebkitMaskComposite: "source-in",
                  maskComposite: "intersect",
                }}
              >
                {/* 上半：要掃的條碼跟要念的序號 */}
                <div
                  className="flex flex-col items-center justify-center"
                  style={{ height: TEAR_Y }}
                >
                  <Barcode value={ticket.serial} width={290} />
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <p className="text-[18px] font-semibold tracking-[1px] text-gray-800">
                      {ticket.serial}
                    </p>
                    {/* 複製只是順手的事，不值得一顆按鈕，貼著序號放一個 icon 就好 */}
                    <button
                      onClick={copy}
                      aria-label="複製序號"
                      className="shrink-0 p-1 text-[#9aa3af] active:text-gray-800"
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="9" y="9" width="11" height="11" rx="2" />
                        <path d="M5 15V5a2 2 0 0 1 2-2h10" />
                      </svg>
                    </button>
                  </div>
                </div>

                {/* 撕線：兩端留白，不要直直撞進缺口裡 */}
                <div
                  aria-hidden
                  className="absolute left-5 right-5 border-t border-dashed border-[#d3d8de]"
                  style={{ top: TEAR_Y }}
                />

                {/* 下半：掃不到條碼時掃這個 */}
                <div className="flex flex-col items-center px-4 pb-7 pt-7">
                  <QrCode value={ticket.serial} size={168} />
                </div>

              </div>
            </div>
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

          {/* 再買一次放置底，不放內容裡：失效的票內容很短，按鈕擺在中間會浮在
              半空中，而且會隨內容長短換位置。置底是這個 App 詳情頁單一動作
              的既有位置，長短都站得住 */}
          {canRebuy && (
            <div className="shrink-0 bg-white px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-2">
              <button
                onClick={() => onRebuy?.(voucher.id)}
                className="h-[52px] w-full rounded-full border border-[#d3d8de] bg-white text-[17px] font-semibold text-gray-800 active:bg-gray-50"
              >
                再買一次
              </button>
            </div>
          )}
        </>
      )}

      {copied && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-[calc(24px+env(safe-area-inset-bottom))] z-[90] flex justify-center px-4"
          aria-live="polite"
        >
          <p className="corp-toast rounded-lg bg-[#0c0e11]/80 px-4 py-3 text-[16px] leading-6 text-white backdrop-blur-[4px]">
            已複製序號
          </p>
        </div>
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
