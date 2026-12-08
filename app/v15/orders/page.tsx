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
// 一、有什麼、怎麼了：縮圖列在左，狀態標籤釘在右上角。標籤一律對齊右邊，
//     往下滑的時候整排狀態自己連成一欄，掃視不用在每張卡裡找它在哪。
// 二、這是什麼：商品名稱佔整行，件數接在後面。名稱太長就截斷，
//     件數釘住不跟著被吃掉，所以永遠看得到這筆有幾件。
// 三、什麼時候、多少錢：日期在左、金額在右收尾。
//
// 多品項不另立版型，只是縮圖多幾格、名稱後面多一個件數。
// 四格放得下就全放，放不下就三張圖加一格「+N」。
//
// 訂單編號不放在卡上。它是拿去跟客服對話用的，不是用來認東西的，
// 而且一串 GO-20261208-674139 會把那一列的重量整個吃掉。
// 需要的時候在詳情頁，那裡還有複製按鈕。
//
// 整張卡可點進詳情，所以用真的 button，不再是掛 role 的 div。
const THUMBS = 4;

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

  return (
    <button
      onClick={onOpen}
      className="block w-full rounded-[16px] border border-[#eef0f2] p-4 text-left active:bg-gray-50"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {thumbs.map((it) => (
            <Thumb key={it.id} item={it} />
          ))}
          {rest > 0 && (
            <div className="flex size-12 shrink-0 items-center justify-center rounded-[8px] bg-[#f3f4f6] text-[15px] font-semibold text-[#9aa3af]">
              +{rest}
            </div>
          )}
        </div>
        <Chip bg={st.bg} text={st.text} label={STATUS_LABEL[order.status]} />
      </div>

      {/* 名稱吃掉剩下的寬度並截斷，件數用 shrink-0 釘在後面：
          名稱愈長愈需要知道這筆不只一件，不能讓它被一起截掉 */}
      <div className="mt-2.5 flex items-baseline gap-1.5">
        <p className="truncate text-[17px] leading-[1.4] text-gray-800">
          {lead?.name}
        </p>
        {items.length > 1 && (
          <span className="shrink-0 text-[15px] leading-[1.4] text-[#9aa3af]">
            {items.length} 件
          </span>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="truncate text-[14px] text-[#9aa3af]">{order.date}</p>
        <p className="shrink-0 text-[19px] font-bold text-gray-800">
          {money(order.subtotal + order.shipping)}
        </p>
      </div>
    </button>
  );
}

// 詢問卡跟訂單卡是同一個骨架，兩個分頁切來切去不該像兩個產品：
// 狀態釘右上、主要內容在中間、日期在左下。差別只在詢問沒有商品也沒有
// 金額，所以第一列左邊沒有縮圖，右下放的是詢問編號不是價錢。
//
// 詢問編號留在卡上，是因為它沒有詳情頁可去。訂單編號拿掉是因為
// 詳情頁收得住它，這裡沒有那個地方，拿掉就等於整個消失。
//
// 卡不能點：詢問還沒有可以展開的東西，做成按鈕會是空頭支票
function InquiryCard({ inquiry }: { inquiry: Inquiry }) {
  const st = INQUIRY_STYLE[inquiry.status];

  return (
    <div className="rounded-[16px] border border-[#eef0f2] p-4">
      <div className="flex justify-end">
        <Chip bg={st.bg} text={st.text} label={INQUIRY_LABEL[inquiry.status]} />
      </div>

      <p className="mt-2.5 line-clamp-2 text-[17px] leading-[1.4] text-gray-800">
        {inquiry.text}
      </p>

      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="shrink-0 text-[14px] text-[#9aa3af]">{inquiry.date}</p>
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
