// 模擬廠商的核銷頁：真的上線時「開啟票券」會開到廠商自己的網址，
// 這裡只是讓 demo 點得完整，直接放廠商頁的截圖，不重畫一份。
// 不掛 StatusBar 跟 tabbar，因為它本來就不是 App 裡的畫面
export default function RedeemMockPage() {
  return (
    <main className="min-h-dvh bg-white">
      <img
        src="/v15/vouchers/redeem-mock.jpg"
        alt="廠商的票券核銷頁"
        className="mx-auto block w-full max-w-[577px]"
      />
    </main>
  );
}
