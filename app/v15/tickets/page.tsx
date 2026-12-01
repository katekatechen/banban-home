"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import BackHeader from "../_components/BackHeader";
import StatusBar from "../_components/StatusBar";
import TicketCertificate from "../_components/TicketCertificate";
import {
  daysLeft,
  deadTickets,
  EXPIRING_DAYS,
  ticketExpiry,
  ticketState,
  usableTickets,
  useTickets,
  type Ticket,
} from "../_lib/orders";
import { usePageSlide } from "../_lib/page-transition";
import { getVoucher } from "../_lib/vouchers";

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

export default function TicketsPage() {
  const router = useRouter();
  const { style, exit } = usePageSlide();
  useTickets();
  const [openId, setOpenId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("usable");

  const list = tab === "usable" ? usableTickets() : deadTickets();

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white" style={style}>
      <StatusBar />
      <BackHeader title="我的票券" onBack={() => exit(() => router.back())} />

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
        <TicketCertificate ticketId={openId} onClose={() => setOpenId(null)} />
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
  const dead = state !== "usable";
  const left = daysLeft(ticketExpiry(ticket));
  const expiring = state === "usable" && left <= EXPIRING_DAYS;

  // 每一列自己交代是哪一種狀態、什麼時候，分頁就不用再掛小標題
  const note =
    state === "used"
      ? `${ticket.usedAt} 已核銷`
      : state === "expired"
        ? `${v.expiresAt} 已到期`
        : state === "voided"
          ? "訂單已取消，票券失效"
          : expiring
            ? `剩 ${Math.max(left, 0)} 天・${v.expiresAt} 到期`
            : `${v.expiresAt} 到期`;

  return (
    <button
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-[16px] border border-[#eef0f2] p-3 text-left active:bg-gray-50"
    >
      <span
        role="img"
        aria-label={v.name}
        className={`size-14 shrink-0 rounded-[10px] bg-[#f3f4f6] bg-cover bg-center ${
          dead ? "opacity-45" : ""
        }`}
        style={{ backgroundImage: `url('${v.image}')` }}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[13px] leading-[18px] text-[#9aa3af]">
          {v.brand}
        </span>
        <span
          className={`truncate text-[17px] font-semibold leading-6 ${
            dead ? "text-[#9aa3af]" : "text-gray-800"
          }`}
        >
          {v.name}
        </span>
        <span
          className={`text-[13px] leading-[18px] ${
            expiring ? "font-semibold text-[#ff3b3b]" : "text-[#9aa3af]"
          }`}
        >
          {note}
        </span>
      </span>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#9aa3af"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        className="shrink-0"
      >
        <path d="m9 18 6-6-6-6" />
      </svg>
    </button>
  );
}
