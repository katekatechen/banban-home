"use client";

import { useEffect, useState } from "react";
import { applyDemoReward } from "../_lib/mock-data";

// 網址帶 ?reward=10 時，把假資料的回饋餘額換掉再讓整個 v15 重新掛載一次。
//
// 為什麼要等掛載後才換：伺服器端沒有 window，讀不到網址，算出來的是原本的 240；
// 瀏覽器讀得到就算 10，兩邊對不起來 React 會報 hydration 錯誤。
// 等掛載完再換，第一幀是 240、下一幀才是 10，沒有人會注意到那一幀，
// 但換掉之後 key 一變整棵樹重讀，商品卡跟結帳頁拿到的是同一個數字
export default function DemoReward({
  children,
}: {
  children: React.ReactNode;
}) {
  const [applied, setApplied] = useState(false);

  useEffect(() => {
    if (applyDemoReward()) setApplied(true);
  }, []);

  // contents 不產生任何排版，單純當一個可以換 key 的殼
  return (
    <div key={applied ? "demo" : "default"} className="contents">
      {children}
    </div>
  );
}
