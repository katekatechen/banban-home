"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import BackHeader from "../_components/BackHeader";
import OrderDetail from "../_components/OrderDetail";
import StatusBar from "../_components/StatusBar";
import {
  allInquiries,
  isOpen,
  STATUS_LABEL,
  STATUS_STYLE,
  useOrders,
  type Order,
} from "../_lib/orders";
import { usePageSlide } from "../_lib/page-transition";

// 訂單紀錄：版型照現行 App——上面「訂單／詢問」兩個分頁，
// 訂單分頁再用「全部／進行中／已完成」三顆膠囊篩選，
// 清單按狀態分組，每一筆是一張卡，卡裡有狀態、日期、商品、訂單編號、金額跟「再買一次」。
//
// 電子票券跟實體商品在這裡長得一樣，只是票券結帳完就直接是已完成（不用出貨）。

const money = (n: number) => `NT$${n.toLocaleString()}`;

type Tab = "orders" | "inquiries";
type Filter = "all" | "open" | "done";

export default function OrdersPage() {
  const router = useRouter();
  const { style, exit } = usePageSlide();
  const orders = useOrders();
  const inquiries = allInquiries();
  const [tab, setTab] = useState<Tab>("orders");
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const shown = orders.filter((o) =>
    filter === "all" ? true : filter === "open" ? isOpen(o.status) : !isOpen(o.status),
  );
  const openOnes = shown.filter((o) => isOpen(o.status));
  const doneOnes = shown.filter((o) => !isOpen(o.status));

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white" style={style}>
      <StatusBar />
      <BackHeader title="訂單紀錄" onBack={() => exit(() => router.back())} />

      {/* 分頁：底線跟著選到的那個，選到的是深字，沒選到是灰字 */}
      <div className="flex shrink-0 gap-6 border-b border-[#eef0f2] px-5">
        {(
          [
            ["orders", "訂單"],
            ["inquiries", "詢問"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`relative pb-2.5 pt-1 text-[17px] font-semibold ${
              tab === key ? "text-gray-800" : "text-[#9aa3af]"
            }`}
          >
            {label}
            {tab === key && (
              <span className="absolute inset-x-0 -bottom-px h-[3px] rounded-full bg-[#ff3b3b]" />
            )}
          </button>
        ))}
      </div>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10">
        {tab === "orders" ? (
          <>
            <div className="flex gap-2.5 px-4 pb-1 pt-4">
              {(
                [
                  ["all", "全部"],
                  ["open", "進行中"],
                  ["done", "已完成"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`rounded-full px-5 py-2 text-[15px] font-semibold ${
                    filter === key
                      ? "bg-[#1e2939] text-white"
                      : "border border-[#e5e7eb] text-gray-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {shown.length === 0 && (
              <p className="px-5 py-[60px] text-center text-[14px] text-[#a1a5ac]">
                沒有符合的訂單
              </p>
            )}
            {openOnes.length > 0 && (
              <Group
                label="進行中"
                orders={openOnes}
                onOpen={setOpenId}
              />
            )}
            {doneOnes.length > 0 && (
              <Group
                label="已完成"
                orders={doneOnes}
                onOpen={setOpenId}
              />
            )}
          </>
        ) : (
          <div className="flex flex-col gap-3 px-4 pt-4">
            {inquiries.map((q) => (
              <div
                key={q.id}
                className="rounded-[16px] border border-[#eef0f2] p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <Chip bg="#9aa3af" text="#ffffff" label="待處理" />
                  <p className="text-[14px] text-[#9aa3af]">{q.date}</p>
                </div>
                <p className="mt-3 text-[17px] leading-6 text-gray-800">
                  {q.text}
                </p>
                <p className="mt-2 text-[14px] text-[#9aa3af]">
                  詢問編號 {q.id}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {openId && (
        <OrderDetail orderId={openId} onClose={() => setOpenId(null)} />
      )}
    </div>
  );
}

function Group({
  label,
  orders,
  onOpen,
}: {
  label: string;
  orders: Order[];
  onOpen: (id: string) => void;
}) {
  return (
    <>
      <p className="px-5 pb-2 pt-4 text-[14px] text-[#9aa3af]">{label}</p>
      <div className="flex flex-col gap-3 px-4">
        {orders.map((o) => (
          <OrderCard key={o.id} order={o} onOpen={() => onOpen(o.id)} />
        ))}
      </div>
    </>
  );
}

function OrderCard({ order, onOpen }: { order: Order; onOpen: () => void }) {
  const first = order.items[0];
  const more = order.items.length - 1;
  const st = STATUS_STYLE[order.status];
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen();
      }}
      className="cursor-pointer rounded-[16px] border border-[#eef0f2] p-4 active:bg-gray-50"
    >
      <div className="flex items-center justify-between gap-3">
        <Chip bg={st.bg} text={st.text} label={STATUS_LABEL[order.status]} />
        <p className="text-[14px] text-[#9aa3af]">{order.date}</p>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <div
          role="img"
          aria-label={first?.name}
          className="size-11 shrink-0 rounded-[8px] bg-[#f3f4f6] bg-cover bg-center"
          style={{
            backgroundImage: first?.image ? `url('${first.image}')` : undefined,
          }}
        />
        <p className="min-w-0 flex-1 truncate text-[17px] leading-6 text-gray-800">
          {first?.name}
          {more > 0 && `　等 ${order.items.length} 件`}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[14px] text-[#9aa3af]">
          訂單編號 {order.id}
        </p>
        <p className="shrink-0 text-[19px] font-bold text-gray-800">
          {money(order.subtotal + order.shipping)}
        </p>
      </div>

      <button
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        className="mt-3 rounded-full border border-[#ff3b3b] px-6 py-2 text-[16px] font-semibold text-[#ff3b3b]"
      >
        再買一次
      </button>
    </div>
  );
}

function Chip({
  bg,
  text,
  label,
}: {
  bg: string;
  text: string;
  label: string;
}) {
  return (
    <span
      className="rounded-[6px] px-2.5 py-1 text-[15px] font-semibold"
      style={{ backgroundColor: bg, color: text }}
    >
      {label}
    </span>
  );
}
