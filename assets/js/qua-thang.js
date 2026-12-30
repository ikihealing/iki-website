// QUÀ THEO CHƯƠNG TRÌNH: bảng ưu đãi Tết 2027 (soạn 29/12/2026, CEO bảo nạp 30/12/2026), tự đổi 0h 01/01/2027, hết 21h 02/02/2027.
// Khớp trueveganprotein.com (qua-thang.js) và hope-ops-hub (lib/qua-thang.ts): đổi quà thì sửa cả ba nơi.
// Chữ quà cũ nằm sẵn trong trang; trong đợt thì thay cả câu. Ngoài đợt không làm gì.
// Câu mới KHÔNG được chứa chữ khớp `cu`, nếu không máy sẽ thay lại mãi. Thùng 15 hộp chỉ mời qua Zalo, không ghi ở đây.
(function () {
  var TU = Date.parse('2027-01-01T00:00:00+07:00'), DEN = Date.parse('2027-02-02T21:00:00+07:00');
  var luc = Date.now();
  if (luc < TU || luc >= DEN) return;
  var CHU = {
    vi: { cu: /bình lắc|cẩm nang thực đơn 21 ngày/i,
      thanh: 'Mua Đạm thực vật <b>tặng Trà Tuệ Minh</b>, mua 2 hộp tặng Trà Thanh Hương và táo đỏ Hotan. Đến 21h ngày 2/2.',
      thang: '<b>Ưu đãi Tết:</b> mua 1 hộp Đạm thực vật tặng Trà Tuệ Minh, 2 hộp tặng Trà Thanh Hương và táo đỏ Hotan, 5 hộp tặng 1 hộp đạm và táo đỏ Hotan.',
      cau: 'Mua Đạm thực vật: 1 hộp tặng Trà Tuệ Minh, 2 hộp tặng Trà Thanh Hương và táo đỏ Hotan, 5 hộp tặng 1 hộp đạm và táo đỏ Hotan. Đến 21h ngày 2/2/2027. Quà không quy đổi thành tiền.',
      goi: 'Đọc thành phần và cách dùng True Vegan Protein Pro.' },
    en: { cu: /shaker bottle|21-day menu guide/i,
      thanh: 'Buy <b>Plant-Based Protein</b>, get Tuệ Minh Tea free. Buy 2 boxes, get Thanh Hương Tea and Hotan red dates. Until 9 pm, February 2.',
      thang: '<b>Tet gifts:</b> 1 box of Plant-Based Protein comes with Tuệ Minh Tea, 2 boxes with Thanh Hương Tea and Hotan red dates, 5 boxes with 1 extra box and Hotan red dates.',
      cau: 'Plant-Based Protein gifts: 1 box comes with Tuệ Minh Tea, 2 boxes with Thanh Hương Tea and Hotan red dates, 5 boxes with 1 extra box and Hotan red dates. Until 9 pm (Vietnam time), February 2, 2027. Not redeemable for cash.',
      goi: 'Read the ingredients and directions for True Vegan Protein Pro.' },
    ja: { cu: /シェイカーボトル|21日間メニューガイド/,
      thanh: '<b>植物性プロテイン</b>1箱でTuệ Minh茶、2箱でThanh Hương茶とホータン産なつめを進呈。2月2日21時まで。',
      thang: '<b>テトの特典:</b>植物性プロテイン1箱でTuệ Minh茶、2箱でThanh Hương茶とホータン産なつめ、5箱でプロテイン1箱とホータン産なつめを進呈します。',
      cau: '植物性プロテイン1箱でTuệ Minh茶、2箱でThanh Hương茶とホータン産なつめ、5箱でプロテイン1箱とホータン産なつめを進呈します。2027年2月2日21時(ベトナム時間)まで。換金はできません。',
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
