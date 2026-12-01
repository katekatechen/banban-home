"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Barcode from "./Barcode";
import BackHeader from "./BackHeader";
import QrCode from "./QrCode";
import StatusBar from "./StatusBar";
import { getTicket, ticketState, useTickets } from "../_lib/orders";
import { EASING, PAGE_TRANSITION_MS } from "../_lib/page-transition";
import { getVoucher } from "../_lib/vouchers";

// 票券憑證頁：一張票券一頁。從訂單詳情點某一張票券進來，由右往左推上去。
//
// 這一頁只負責「把票拿出來給人掃」：條碼、序號、QR，對應 3TEZ 的被掃核銷。
// 3TEZ 另外兩種核銷（消費者掃店家立牌、自主核銷）這裡不做，
// 參考 LINE 禮物的票券也是只出示不自己核銷。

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
    try {
      await navigator.clipboard.writeText(ticket.serial.replace(/\s/g, ""));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // 沒有剪貼簿權限就算了，序號本來就看得到
    }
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
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
            <div className="flex items-center gap-3">
              <div
                role="img"
                aria-label={voucher.name}
                className="size-12 shrink-0 rounded-[8px] bg-[#f3f4f6] bg-cover bg-center"
                style={{ backgroundImage: `url('${voucher.image}')` }}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] leading-[18px] text-[#9aa3af]">
                  {voucher.brand}
                </p>
                <p className="truncate text-[17px] font-semibold leading-6 text-gray-800">
                  {voucher.name}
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

            {/* 憑證本體：店員要掃的是這一塊。核銷過就蓋起來，不會被誤認還能用 */}
            <div className="relative mt-4 overflow-hidden rounded-[16px] border border-[#eef0f2] px-4 py-5">
              <div className="flex flex-col items-center">
                <Barcode value={ticket.serial} width={290} />
                <p className="mt-2 text-[18px] font-semibold tracking-[1px] text-gray-800">
                  {ticket.serial}
                </p>
                <button
                  onClick={copy}
                  className="mt-2 rounded-full border border-[#e5e7eb] px-3.5 py-1.5 text-[13px] text-gray-600 active:bg-gray-50"
                >
                  {copied ? "已複製" : "複製序號"}
                </button>
                <div className="my-5 h-px w-full bg-[#eef0f2]" />
                <QrCode value={ticket.serial} size={168} />
                <p className="mt-3 text-center text-[13px] leading-[18px] text-[#9aa3af]">
                  店員可以掃條碼或 QR，也可以手動輸入上面的序號
                </p>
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

            <div className="mt-5 flex flex-col gap-3">
              <Info label="有效期限" value={`${voucher.expiresAt} 前`} />
              <Info label="適用範圍" value={voucher.where} />
              <Info label="面額" value={`$${voucher.faceValue.toLocaleString()}`} />
            </div>

            <div className="mt-5">
              <p className="mb-2 text-[15px] font-bold text-gray-800">
                使用說明
              </p>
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
            </div>
          </div>

        </>
      )}

    </div>,
    frame,
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start gap-6">
      <p className="w-[72px] shrink-0 text-[15px] text-[#9aa3af]">{label}</p>
      <p className="min-w-0 flex-1 text-[15px] leading-[22px] text-gray-800">
        {value}
      </p>
    </div>
  );
}
