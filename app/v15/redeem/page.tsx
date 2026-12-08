"use client";

import { useEffect, useState } from "react";

// 模擬廠商的核銷頁：真的上線時「查看票券」會開到廠商自己的網址，
// 這裡只是讓 demo 點得完整，直接放廠商頁的截圖，不重畫一份。
// 不掛 StatusBar 跟 tabbar，因為它本來就不是 App 裡的畫面。
//
// 唯一要動的是「可用憑證」那一行：一次買三張的時候，整個設計就是靠
// 這個數字把三張講清楚，截圖上寫死的 1 會讓 demo 自相矛盾，
// 所以把那一行蓋掉重寫。位置用百分比，截圖縮放的時候才跟得上。
// 真的接上廠商網址之後這段就不需要了。
const COUNT_BOX = {
  left: "3.2%",
  top: "48.7%",
  width: "22%",
  height: "3.2%",
};

export default function RedeemMockPage() {
  // 網址列的 n 帶的是這一筆訂單裡還能用的張數
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get("n");
    setN(raw === null ? null : Number(raw));
  }, []);

  return (
    <main className="min-h-dvh bg-white">
      <div
        className="relative mx-auto w-full max-w-[577px]"
        style={{ containerType: "inline-size" }}
      >
        <img
          src="/v15/vouchers/redeem-mock.jpg"
          alt="廠商的票券核銷頁"
          className="block w-full"
        />
        {n !== null && (
          <div
            className="absolute flex items-center bg-white"
            style={COUNT_BOX}
          >
            <span style={{ fontSize: "2.6cqw", color: "#333" }}>
              可用憑證：{n}
            </span>
          </div>
        )}
      </div>
    </main>
  );
}
