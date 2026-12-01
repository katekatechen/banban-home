"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import BackHeader from "./BackHeader";
import StatusBar from "./StatusBar";
import {
  getOrder,
  orderPaid,
  orderTotal,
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

          <div className="shrink-0 bg-white px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-2">
            <button
              onClick={close}
              className="h-[52px] w-full rounded-full bg-[#ff3b3b] text-[17px] font-semibold text-white"
            >
              再買一次
            </button>
          </div>
        </>
      )}

    </div>,
    frame,
  );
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
