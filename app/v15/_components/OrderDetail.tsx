"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import BackHeader from "./BackHeader";
import StatusBar from "./StatusBar";
import type { Order } from "../_lib/orders";
import {
  cancelOrder,
  cancelable,
  getOrder,
  isTicketOrder,
  orderPaid,
  orderTotal,
  refundAmount,
  refundableTickets,
  ticketsAreRefundable,
  ticketsOfOrder,
  useOrders,
  STATUS_LABEL,
  STATUS_STYLE,
} from "../_lib/orders";
import { EASING, PAGE_TRANSITION_MS } from "../_lib/page-transition";

// 訂單詳情：從訂單紀錄點一筆進來。
//
// 這裡不是另一個路由，是疊在訂單紀錄上面的一層：由右往左推進來，
// 底下那一頁留在原位不動，關掉就往右推回去。用 portal 掛到 #v15-frame，
// 跟商品細節頁的 push 模式同一套做法。
//
// 這一頁只講買賣：買了什麼、付了多少、寄到哪裡。電子票券的序號、狀態與核銷
// 都在「我的票券」，不在這裡重複一份——同一件事有兩個地方做，狀態遲早會分岔。

const money = (n: number) => `NT$${n.toLocaleString()}`;

export default function OrderDetail({
  orderId,
  onClose,
}: {
  orderId: string;
  onClose: () => void;
}) {
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  // 取消的確認框：取消是退錢、而且退不回來，不能點一下就送出去
  const [confirming, setConfirming] = useState(false);
  // 訂閱訂單：取消之後這一頁的狀態標籤跟按鈕要馬上跟著變
  useOrders();
  const order = getOrder(orderId);

  useEffect(() => {
    setFrame(document.getElementById("v15-frame"));
  }, []);

  // 兩層 rAF 才切到「就位」，確保瀏覽器真的畫過畫面外那一幀，
  // 不然 transition 會被合併掉、頁面直接跳到定位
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

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text.replace(/\s/g, ""));
      setCopied(text);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      // 沒有剪貼簿權限就算了，號碼本來就看得到，手打也行
    }
  };

  if (!frame) return null;


  return createPortal(
    <div
      className="absolute inset-0 z-[70] flex flex-col overflow-hidden bg-white"
      style={{
        transform: entered && !closing ? "translateX(0)" : "translateX(100%)",
        transition: entered
          ? `transform ${PAGE_TRANSITION_MS}ms ${EASING}`
          : "none",
      }}
    >
      <StatusBar />
      <BackHeader title="訂單詳情" onBack={close} />

      {!order ? (
        <p className="px-5 py-[60px] text-center text-[14px] text-[#a1a5ac]">
          找不到這筆訂單
        </p>
      ) : (
        <>
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
            <span
              className="inline-block rounded-[6px] px-2.5 py-1 text-[15px] font-semibold"
              style={{
                backgroundColor: STATUS_STYLE[order.status].bg,
                color: STATUS_STYLE[order.status].text,
              }}
            >
              {STATUS_LABEL[order.status]}
            </span>

            <div className="mt-3 flex items-center gap-1.5">
              <p className="text-[15px] text-[#9aa3af]">{order.id}</p>
              <button
                onClick={() => copy(order.id)}
                aria-label="複製訂單編號"
                className="text-[#9aa3af]"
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
                  <rect x="9" y="9" width="11" height="11" rx="2" />
                  <path d="M5 15V5a2 2 0 0 1 2-2h10" />
                </svg>
              </button>
              <p className="text-[15px] text-[#9aa3af]">・{order.date}</p>
            </div>

            <Section title="商品">
              {order.items.map((it) => (
                <div key={it.id} className="flex items-start gap-3 py-2">
                  <div
                    role="img"
                    aria-label={it.name}
                    className="size-12 shrink-0 rounded-[8px] bg-[#f3f4f6] bg-cover bg-center"
                    style={{
                      backgroundImage: it.image
                        ? `url('${it.image}')`
                        : undefined,
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[17px] leading-6 text-gray-800">
                      {it.name}
                    </p>
                    <p className="mt-1 text-[15px] text-[#9aa3af]">
                      {money(it.price)}
                    </p>
                  </div>
                  <p className="shrink-0 pt-1 text-[15px] text-[#9aa3af]">
                    ×{it.qty}
                  </p>
                </div>
              ))}
            </Section>

            <div className="mt-6">
              <Line label="商品小計" value={money(order.subtotal)} />
              <Line label="運費" value={money(order.shipping)} />
              <div className="my-2 h-px bg-[#eef0f2]" />
              <Line label="總計" value={money(orderTotal(order))} bold />
              {order.rewardUsed > 0 && (
                <>
                  <Line
                    label="回饋折抵"
                    value={`−${money(order.rewardUsed)}`}
                    color="#00c07f"
                    bold
                  />
                  <Line label="實付金額" value={money(orderPaid(order))} bold />
                </>
              )}
            </div>

            <div className="mt-6 flex flex-col gap-3">
              <Info
                label="付款方式"
                value={order.payment === "reward" ? "回饋折抵" : "信用卡"}
              />
              {order.payment === "card" && order.cardLast4 && (
                <Info label="卡號" value={`**** ${order.cardLast4}`} />
              )}
              <Info label="收件人" value={order.recipient} />
              <Info label="電話" value={order.phone} />
              <Info label="地址" value={order.address} />
              <Info label="Email" value={order.email} />
            </div>
          </div>

          {/* 置底兩顆：取消訂單在上、再買一次在下，照現行 App 的順序。
              取消是破壞性的，用外框不用實心，不跟主要動作搶 */}
          <div className="shrink-0 bg-white px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-2">
            {cancelable(order) && (
              <button
                onClick={() => setConfirming(true)}
                className="mb-3 h-[52px] w-full rounded-full border border-[#ff3b3b] bg-white text-[17px] font-semibold text-[#ff3b3b] active:bg-[#fff5f5]"
              >
                取消訂單
              </button>
            )}
            {/* 不可退的票券不給按，但要說為什麼，不然按鈕就是莫名其妙不見 */}
            {order.status === "processing" &&
              isTicketOrder(order) &&
              !ticketsAreRefundable(order) && (
                <p className="mb-3 text-center text-[14px] leading-[20px] text-[#9aa3af]">
                  這筆訂單的票券不可退訂
                </p>
              )}
            <button
              onClick={close}
              className="h-[52px] w-full rounded-full bg-[#ff3b3b] text-[17px] font-semibold text-white"
            >
              再買一次
            </button>
          </div>
        </>
      )}

      {/* 取消的確認框。廠商那邊是整筆處理、不支援挑著退，所以這裡一定要把
          「會退幾張、退多少、用掉的那幾張退不了」講在按下去之前 */}
      {confirming && order && (
        <div className="absolute inset-0 z-[95] flex items-center justify-center px-8">
          <button
            aria-label="關閉"
            onClick={() => setConfirming(false)}
            className="absolute inset-0 bg-black/40"
          />
          <div className="relative w-full max-w-[300px] rounded-[18px] bg-white px-5 pb-4 pt-5">
            <p className="text-center text-[17px] font-bold text-gray-800">
              取消這筆訂單？
            </p>
            <p className="mt-2 text-center text-[15px] leading-[22px] text-[#6a7282]">
              {cancelNote(order)}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                onClick={() => {
                  cancelOrder(order.id);
                  setConfirming(false);
                }}
                className="h-[48px] w-full rounded-full bg-[#ff3b3b] text-[16px] font-semibold text-white"
              >
                確定取消
              </button>
              <button
                onClick={() => setConfirming(false)}
                className="h-[48px] w-full rounded-full bg-white text-[16px] font-semibold text-gray-800 active:bg-gray-50"
              >
                先不要
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    frame,
  );
}

// 確認框裡那句話。票券分成全退跟部份退兩種說法，
// 部份退一定要先講已經核銷的那幾張退不回來，再講退多少
function cancelNote(order: Order) {
  const amount = money(refundAmount(order));
  if (!isTicketOrder(order)) return `取消後會退回 ${amount}，這個動作無法復原。`;
  const all = ticketsOfOrder(order.id);
  const back = refundableTickets(order.id).length;
  const used = all.length - back;
  if (used === 0)
    return `${all.length} 張票券會一起退掉，退回 ${amount}，這個動作無法復原。`;
  return `已經核銷的 ${used} 張退不回來，剩下 ${back} 張會一起退掉，退回 ${amount}，這個動作無法復原。`;
}


function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-6">
      <p className="mb-2 text-[19px] font-bold text-gray-800">{title}</p>
      {children}
    </div>
  );
}

function Line({
  label,
  value,
  bold,
  color,
}: {
  label: string;
  value: string;
  bold?: boolean;
  color?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <p
        className={`text-[17px] ${bold ? "font-bold" : ""}`}
        style={{ color: color ?? "#1e2939" }}
      >
        {label}
      </p>
      <p
        className={`text-[17px] ${bold ? "font-bold" : ""}`}
        style={{ color: color ?? "#1e2939" }}
      >
        {value}
      </p>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start gap-6">
      <p className="w-[72px] shrink-0 text-[16px] text-[#9aa3af]">{label}</p>
      <p className="min-w-0 flex-1 text-[16px] leading-6 text-gray-800">
        {value}
      </p>
    </div>
  );
}
