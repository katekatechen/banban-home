"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Barcode from "./Barcode";
import BackHeader from "./BackHeader";
import QrCode from "./QrCode";
import StatusBar from "./StatusBar";
import { getTicket, ticketState, useTickets } from "../_lib/orders";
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
}: {
  ticketId: string;
  onClose: () => void;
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

            {/* 憑證本體：店員要掃的是這一塊，所以它要是整頁最突出的東西。
                造型跟列表的票根同一套，只是這裡是上下切，撕線是水平的，
                缺口就改咬在左右兩側的撕線高度上。缺口一樣是遮罩咬出來的，
                陰影用 filter 畫，才會跟著咬過的輪廓走。
                核銷過就蓋起來，不會被誤認還能用 */}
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

                {!usable && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/85">
                    <span className="rounded-full bg-gray-800 px-5 py-2 text-[16px] font-semibold text-white">
                      {stateLabel}
                    </span>
                    {state === "used" && ticket.usedAt && (
                      <p className="text-[13px] text-gray-500">{ticket.usedAt}</p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 憑證底下的說明都是灰塊，跟上面那張白卡分開 */}
            <Block>
              <Info label="有效期限" value={`${voucher.expiresAt} 前`} />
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
