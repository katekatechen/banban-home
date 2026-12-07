"use client";

import { useState } from "react";
import type { VoucherWhere } from "../_lib/vouchers";

// 適用範圍。3TEZ 給的有時候是門市清單（店名加地址），有時候只有一句地區說明。
//
// 清單會很長：全台連鎖的券動輒幾十上百間，整串攤開會把整頁灌爆，
// 下面的使用說明、有效期限全被推到看不到的地方。所以先給三間，
// 其餘收起來，想看的人自己展開。
//
// 商品頁跟票券憑證頁用的是同一塊，兩邊講的是同一件事，不該長得不一樣。
const PREVIEW = 3;

export default function VoucherWhereBody({ where }: { where: VoucherWhere }) {
  const [open, setOpen] = useState(false);

  if (where.kind === "area") {
    return (
      <p className="text-[14px] leading-[22px] text-gray-600">{where.text}</p>
    );
  }

  const shown = open ? where.stores : where.stores.slice(0, PREVIEW);
  const rest = where.stores.length - shown.length;

  return (
    <div className="flex flex-col gap-2.5">
      {shown.map((s) => (
        <div key={s.name + s.address}>
          <p className="text-[14px] leading-[20px] font-semibold text-gray-800">
            {s.name}
          </p>
          <p className="text-[13px] leading-[19px] text-[#9aa3af]">
            {s.address}
          </p>
        </div>
      ))}
      {(rest > 0 || open) && (
        <button
          onClick={() => setOpen((o) => !o)}
          className="self-start text-[14px] font-semibold text-gray-800 underline underline-offset-2"
        >
          {open ? "收合" : `查看全部 ${where.stores.length} 處`}
        </button>
      )}
    </div>
  );
}
