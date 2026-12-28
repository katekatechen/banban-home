"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { EASING } from "../_lib/page-transition";

// 從廠商的票券頁回來之後提醒一次：用掉了的話，回去確認一下核銷了沒。
//
// 這張 sheet 不改任何狀態，它只是提醒。核銷只有一條路：廠商那邊把通知傳回來，
// App 這邊跟著更新。我們不需要問他「要不要幫你標記」，那會多出一個假的核銷入口。
//
// 為什麼還是要問：有些店家會自動核銷，有些不會。不會的那些要由用戶在票券頁上
// 自己點「已使用」，他忘了點，那張票就會一直掛在未使用。
// 寫「部分店家」不寫「店家不會」：兩種店家都有，說死了對自動核銷的那些是錯的，
// 也會讓用戶每次都白跑一趟。
//
// 用詞跟著廠商那一頁走：那顆按鈕叫「自行點擊已使用」，所以這裡寫「自行點選」，
// 他過去才認得出要找的是同一個東西。
//
// 按鈕寫「回去確認」不寫「回去點一下」：自動核銷的店家那一頁已經是已使用，
// 沒有東西可以點，叫他去點會讓他找不到。
//
// 條件不能寫成「這裡沒變成已核銷的話」：這張 sheet 蓋住整個畫面，
// 他當下看不到票的狀態，沒辦法判斷。所以把判斷的地點移到票券頁上，
// 叫他回去看，那裡才有答案。
export default function UsedAskSheet({
  open,
  onReopen,
  onClose,
}: {
  open: boolean;
  onReopen: () => void;
  onClose: () => void;
}) {
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    setFrame(document.getElementById("v15-frame"));
  }, []);

  useEffect(() => {
    if (!frame || !open) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setShown(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [frame, open]);

  if (!frame || !open) return null;

  const close = (done: () => void) => {
    setShown(false);
    window.setTimeout(done, 280);
  };

  return createPortal(
    <div className="absolute inset-0 z-[90]" role="dialog" aria-modal="true">
      <div
        className="absolute inset-0 bg-[#111827]/50"
        style={{ opacity: shown ? 1 : 0, transition: "opacity 250ms ease" }}
        onClick={() => close(onClose)}
      />
      <div
        className="absolute inset-x-0 bottom-0 flex flex-col rounded-t-3xl bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-7 sm:pb-[30px]"
        style={{
          transform: shown ? "translateY(0)" : "translateY(100%)",
          transition: `transform 300ms ${EASING}`,
        }}
      >
        <p className="text-[20px] font-semibold leading-[1.4] text-gray-800">
          這張票券已經使用了嗎？
        </p>
        {/* 先講原因再講動作：不說「店家不會自動核銷」，他會覺得多此一舉。
            也先說清楚點了不能取消，不然他會以為這只是一個整理用的標記 */}
        <p className="mt-3 text-[14.5px] leading-[1.7] text-[#4a5565]">
          {"部分店家不會自動核銷。請回到票券頁確認狀態，若仍顯示可使用，請自行點選「已使用」。此動作無法取消。"}
        </p>

        <div className="mt-6 flex flex-col gap-2">
          <button
            onClick={() => close(onReopen)}
            className="h-12 w-full rounded-2xl bg-[#ff3b3b] text-[16px] font-semibold text-white active:scale-[0.98]"
            style={{ transition: "transform 150ms ease" }}
          >
            已經用了，前往確認
          </button>
          <button
            onClick={() => close(onClose)}
            className="h-12 w-full rounded-2xl text-[16px] font-semibold text-[#6b7280] active:bg-gray-50"
          >
            還沒使用
          </button>
        </div>
      </div>
    </div>,
    frame,
  );
}
