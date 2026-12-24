// QUÀ THEO THÁNG: combo tháng 1/2027 (CEO duyệt 22/12/2026), tự đổi 0h 26/12/2026, hết 31/01/2027 (giờ Việt Nam).
// Khớp trueveganprotein.com (qua-thang.js) và hope-ops-hub (lib/qua-thang.ts): đổi quà thì sửa cả ba nơi.
// Chữ quà cũ nằm sẵn trong trang; trong đợt thì thay cả câu. Ngoài đợt không làm gì.
(function () {
  var TU = Date.parse('2026-12-26T00:00:00+07:00'), DEN = Date.parse('2027-02-01T00:00:00+07:00');
  // CEO 24/12/2026: HOÃN combo này, chờ quà mới chị Tâm chốt. Có quà mới: sửa CHU rồi đặt HOAN = false.
  var HOAN = true;
  var luc = Date.now();
  if (HOAN || luc < TU || luc >= DEN) return;
  var CHU = {
    vi: { cu: /bình lắc|cẩm nang thực đơn 21 ngày/i,
      thanh: 'Mua Đạm thực vật: <b>tặng bộ túi quà Tết và thiệp</b>, từ 2 hộp tặng thêm Trà Tuệ Minh. Đến hết 31/01/2027.',
      thang: '<b>Ưu đãi tháng này:</b> mua Đạm thực vật, nhận bộ túi quà Tết và thiệp. Từ 2 hộp tặng thêm Trà Tuệ Minh.',
      cau: 'Tặng bộ túi quà Tết và thiệp cho mọi đơn Đạm thực vật, từ 2 hộp tặng thêm Trà Tuệ Minh. Đến hết 31/01/2027. Quà tặng thật, không quy đổi thành tiền.',
      goi: 'Đọc thành phần và cách dùng True Vegan Protein Pro.' },
    en: { cu: /shaker bottle|21-day menu guide/i,
      thanh: 'Every <b>Plant-Based Protein</b> order comes with a Tet gift bag and card. Buy 2 or more boxes and get Tuệ Minh Tea as well. Until January 31, 2027.',
      thang: '<b>This month:</b> every Plant-Based Protein order comes with a Tet gift bag and card. Buy 2 or more boxes and get Tuệ Minh Tea as well.',
      cau: 'Every Plant-Based Protein order comes with a Tet gift bag and card. Buy 2 or more boxes and get Tuệ Minh Tea as well. Until January 31, 2027. Not redeemable for cash.',
      goi: 'Read the ingredients and directions for True Vegan Protein Pro.' },
    ja: { cu: /シェイカーボトル|21日間メニューガイド/,
      thanh: '<b>植物性プロテイン</b>のご注文に、テトのギフトバッグとカードを進呈。2箱以上でTuệ Minh茶も進呈します。2027年1月31日まで。',
      thang: '<b>今月の特典:</b>植物性プロテインのご注文に、テトのギフトバッグとカードを進呈。2箱以上でTuệ Minh茶も進呈します。',
      cau: '植物性プロテインのご注文に、テトのギフトバッグとカードを進呈。2箱以上でTuệ Minh茶も進呈します。2027年1月31日まで。換金はできません。',
      goi: 'True Vegan Protein Proの原材料と使い方をご確認ください。' }
  };
  var c = CHU[(document.documentElement.lang || 'vi').slice(0, 2)] || CHU.vi;
  function thay() {
    document.querySelectorAll('.promo a, main p, p').forEach(function (e) {
      if (!c.cu.test(e.textContent) || e.textContent.length > 260) return;
      if (e.matches('.promo a')) e.innerHTML = c.thanh;
      else if (e.closest('.gift')) e.innerHTML = c.thang;
      else if (e.closest('#quiz, .quiz, #qbox') || /thành phần|ingredients|原材料/.test(e.textContent)) e.textContent = c.goi;
      else e.textContent = c.cau;
    });
  }
  function chay() {
    thay();
    // Ô gợi ý ở trang chủ và ô quà ở trang cửa hàng được vẽ lại khi khách bấm.
    new MutationObserver(thay).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', chay); else chay();
})();
