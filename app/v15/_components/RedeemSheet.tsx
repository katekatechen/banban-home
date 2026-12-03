"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { EASING } from "../_lib/page-transition";

// 內嵌 webview：票券的核銷頁是廠商的網頁，不是我們的畫面，
// 所以不走頁面之間那套由右往左推，改成由下往上蓋一層，
// 跟 App 內開外部連結的既有感覺一致（LINE、IG 點連結都是這樣）。
//
// 上面留一條細把手跟一列網址，讓人知道自己還在 App 裡、現在看的是誰的頁；
// 關掉就滑回去，不會把人丟出 App。

const SHEET_MS = 320;

export default function RedeemSheet({
  url,
  host,
  open,
  onClose,
}: {
  // iframe 要載的網址
  url: string;
  // 網址列上顯示的網域，讓人知道這一頁是誰的
  host: string;
  open: boolean;
  onClose: () => void;
}) {
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  // 關起來的時候先播完滑下去才卸載
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);

  useEffect(() => setFrame(document.getElementById("v15-frame")), []);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const r = requestAnimationFrame(() =>
        requestAnimationFrame(() => setShown(true)),
      );
      return () => cancelAnimationFrame(r);
    }
    setShown(false);
    const t = window.setTimeout(() => setMounted(false), SHEET_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!frame || !mounted) return null;

  return createPortal(
    <div className="absolute inset-0 z-[90]">
      {/* 後面那層壓暗，點一下也能關 */}
      <button
        aria-label="關閉"
        onClick={onClose}
        className="absolute inset-0 bg-black/35"
        style={{
          opacity: shown ? 1 : 0,
          transition: `opacity ${SHEET_MS}ms ${EASING}`,
        }}
      />

      {/* 頂端留一截不蓋滿：露出後面的畫面，這層才讀得出來是暫時蓋上去的 */}
      <div
        className="absolute inset-x-0 bottom-0 flex flex-col overflow-hidden rounded-t-[16px] bg-white"
        style={{
          top: 52,
          transform: shown ? "translateY(0)" : "translateY(100%)",
          transition: `transform ${SHEET_MS}ms ${EASING}`,
        }}
      >
        {/* 把手：給人「這層可以往下收」的提示 */}
        <div className="flex justify-center pt-2">
          <div aria-hidden className="h-1 w-9 rounded-full bg-[#d7dae0]" />
        </div>

        {/* 網址列：左邊關閉，中間網域。這是別人的頁，講清楚是誰的 */}
        <div className="flex items-center gap-2 px-3 py-2.5">
          <button
            onClick={onClose}
            aria-label="關閉"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-gray-800 active:bg-gray-100"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M6 6 18 18M18 6 6 18" />
            </svg>
          </button>
          <p className="min-w-0 flex-1 truncate text-center text-[14px] leading-5 text-[#6a7282]">
            {host}
          </p>
          {/* 右邊留一塊同寬的空白，中間那行才會真的置中 */}
          <span aria-hidden className="size-8 shrink-0" />
        </div>

        <div className="h-px shrink-0 bg-[#eceef1]" />

        <iframe
          src={url}
          title={`${host} 的票券核銷頁`}
          className="min-h-0 w-full flex-1 border-0"
        />
      </div>
    </div>,
    frame,
  );
}
