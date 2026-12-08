"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import BackHeader from "../_components/BackHeader";
import OrderDetail from "../_components/OrderDetail";
import StatusBar from "../_components/StatusBar";
import {
  allInquiries,
  INQUIRY_LABEL,
  INQUIRY_STYLE,
  isOpen,
  STATUS_LABEL,
  STATUS_STYLE,
  useOrders,
  type Inquiry,
  type Order,
  type OrderItem,
} from "../_lib/orders";
import { usePageSlide } from "../_lib/page-transition";

// 訂單紀錄：版型照現行 App——上面「訂單／詢問」兩個分頁，
// 訂單分頁再用「全部／進行中／已完成」三顆膠囊篩選，
// 清單按狀態分組，每一筆是一張卡。卡上只放認得出這筆訂單需要的東西：
// 商品、狀態、日期、金額。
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
              <InquiryCard key={q.id} inquiry={q} />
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

// 一筆訂單一張卡，不分單品項多品項都是同一個版型，三層由上往下：
//
// 一、什麼時候、怎麼了：日期在左、狀態標籤在右。
// 二、有什麼、多少錢：名稱跟金額同一排，金額收在最右邊。
//     單品項的縮圖就接在名稱前面；多品項的縮圖會把一整排佔滿，
//     所以縮圖自己一列，名稱那列掉到下面，項數釘在名稱後面。
//
// 單品項因此只有兩列，連項數都不放：只有一樣東西還要被告知「1」是多餘的。
//
// 五格放得下就全放，放不下就四張圖加一格「+N」。
//
// 單位用「項」不用「件」：一筆訂單可能同一款買兩瓶，「件」會被讀成
// 總共幾瓶，跟縮圖的格數對不起來。「項」講的是幾種東西，跟縮圖一致
//
// 訂單編號不放在卡上。它是拿去跟客服對話用的，不是用來認東西的，
// 而且一串 GO-20261208-674139 會把那一列的重量整個吃掉。
// 需要的時候在詳情頁，那裡還有複製按鈕。
//
// 整張卡可點進詳情，所以用真的 button，不再是掛 role 的 div。
const THUMBS = 5;

function OrderCard({ order, onOpen }: { order: Order; onOpen: () => void }) {
  const st = STATUS_STYLE[order.status];
  const items = order.items;
  // 代表這筆訂單的是金額最高的那一項，不是加進購物車的第一項：
  // 那個順序對人沒有意義，但「那筆裡最貴的東西」通常就是人記得住的
  const lead = items.reduce(
    (a, b) => (b.price * b.qty > a.price * a.qty ? b : a),
    items[0],
  );
  // 代表的那一項排在最前面，不然名稱講的東西沒出現在圖裡會很怪
  const ordered = lead ? [lead, ...items.filter((it) => it !== lead)] : items;
  const thumbs =
    ordered.length <= THUMBS ? ordered : ordered.slice(0, THUMBS - 1);
  const rest = ordered.length - thumbs.length;
  const many = items.length > 1;

  return (
    <button
      onClick={onOpen}
      className="block w-full rounded-[16px] border border-[#eef0f2] p-4 text-left active:bg-gray-50"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="shrink-0 text-[14px] text-[#9aa3af]">{order.date}</p>
        <Chip bg={st.bg} text={st.text} label={STATUS_LABEL[order.status]} />
      </div>

      {/* 縮圖跟名稱同一排。縮圖是固定寬度，名稱吃掉剩下的並截斷，
          所以東西愈多、名字能講的愈少 */}
      <div className="mt-3 flex items-center gap-2">
        {thumbs.map((it) => (
          <Thumb key={it.id} item={it} />
        ))}
        {rest > 0 && (
          <div className="flex size-12 shrink-0 items-center justify-center rounded-[8px] bg-[#f3f4f6] text-[15px] font-semibold text-[#9aa3af]">
            +{rest}
          </div>
        )}
        {/* 單品項的名稱接在圖旁邊，金額收在同一排的最右邊；
            多品項的名稱擠不進來，見下面那行 */}
        {!many && (
          <>
            <p className="truncate text-[17px] leading-[1.4] text-gray-800">
              {lead?.name}
            </p>
            <p className="ml-auto shrink-0 text-[17px] font-bold text-gray-800">
              {money(order.subtotal + order.shipping)}
            </p>
          </>
        )}
      </div>

      {/* 多品項的名稱掉到縮圖下面，拿整個寬度，項數釘在尾巴。
          名稱講的是代表這筆的那一項，其他幾項由縮圖跟項數交代 */}
      {many && (
        <div className="mt-2 flex items-baseline gap-1.5">
          <p className="truncate text-[17px] leading-[1.4] text-gray-800">
            {lead?.name}
          </p>
          <span className="shrink-0 text-[15px] leading-[1.4] text-[#9aa3af]">
            {items.length} 項
          </span>
          <p className="ml-auto shrink-0 text-[17px] font-bold text-gray-800">
            {money(order.subtotal + order.shipping)}
          </p>
        </div>
      )}
    </button>
  );
}

// 詢問卡跟訂單卡是同一個骨架，兩個分頁切來切去不該像兩個產品：
// 日期在左上、狀態在右上、內容在中間。差別只在詢問沒有商品也沒有
// 金額，所以中間那排沒有縮圖，右下放的是詢問編號不是價錢。
//
// 詢問編號留在卡上，是因為它沒有詳情頁可去。訂單編號拿掉是因為
// 詳情頁收得住它，這裡沒有那個地方，拿掉就等於整個消失。
//
// 卡不能點：詢問還沒有可以展開的東西，做成按鈕會是空頭支票
function InquiryCard({ inquiry }: { inquiry: Inquiry }) {
  const st = INQUIRY_STYLE[inquiry.status];

  return (
    <div className="rounded-[16px] border border-[#eef0f2] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="shrink-0 text-[14px] text-[#9aa3af]">{inquiry.date}</p>
        <Chip bg={st.bg} text={st.text} label={INQUIRY_LABEL[inquiry.status]} />
      </div>

      <p className="mt-3 line-clamp-2 text-[17px] leading-[1.4] text-gray-800">
        {inquiry.text}
      </p>

      <div className="mt-3 flex justify-end">
        <p className="truncate text-[14px] text-[#9aa3af]">{inquiry.id}</p>
      </div>
    </div>
  );
}

function Thumb({ item }: { item?: OrderItem }) {
  return (
    <div
      role="img"
      aria-label={item?.name}
      className="size-12 shrink-0 rounded-[8px] bg-[#f3f4f6] bg-cover bg-center"
      style={{
        backgroundImage: item?.image ? `url('${item.image}')` : undefined,
      }}
    />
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
      className="shrink-0 rounded-[5px] px-2 py-0.5 text-[13px] font-semibold"
      style={{ backgroundColor: bg, color: text }}
    >
      {label}
    </span>
  );
}
