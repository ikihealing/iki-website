// Public positioning approved on 2026-09-14; keep website and generated descriptions aligned.
export const BRAND_NAME = "IKIHEALING Beauty & Wellness";
export const BRAND_DESCRIPTION = "IKIHEALING Beauty & Wellness là hệ sinh thái chăm sóc sức khỏe chủ động cho phụ nữ và gia đình thuộc HOPE CORP, kết nối kiến thức, công nghệ hỗ trợ cá nhân hóa, cộng đồng và sản phẩm.";
export const BRAND_SCOPE = "Định hướng Health Care và HealthTech: dinh dưỡng cân bằng, nghỉ ngơi, vận động, chăm sóc sắc đẹp và sức khỏe gia đình. Chăm da là một điểm chạm trong hệ sinh thái.";
export const APP_DESCRIPTION = "Ứng dụng IKIHEALING Beauty & Wellness đang được phát triển: ghi nhận làn da, chụp nhãn sản phẩm, xây thói quen và trò chuyện với trợ lý Tiểu Nhã. Tính năng và kênh phát hành được cập nhật tại trang ứng dụng.";
// Kênh chính thức đã xác minh còn sống 02/12/2026. Đây là tín hiệu sameAs giúp Google và các
// trợ lý AI gộp đúng một thực thể IKIHEALING thay vì nhiều hồ sơ rời. Chỉ thêm kênh đã kiểm tận nơi.
export const BRAND_LINKS = [
  "https://www.facebook.com/profile.php?id=61572357961785",
  "https://www.youtube.com/@ikihealingvn",
  "https://www.youtube.com/@ikiwellnessvn",
  "https://www.tiktok.com/@ikihealing",
  "https://www.pinterest.com/ikihealing/",
  "https://www.linkedin.com/company/ikihealing",
  "https://shopee.vn/iki.healing",
];

// HOPE CORP là pháp nhân sở hữu thương hiệu. Tách thành thực thể có @id, địa chỉ và tên gọi khác
// nhau để truy vấn "HOPE CORP" có chỗ bám, thay vì chỉ là một cái tên trống trong schema.
export const HOPE_CORP = {
  "@type": "Organization",
  "@id": "https://ikihealing.com/ve-hope.html#hopecorp",
  name: "CÔNG TY CỔ PHẦN TMDV HOPE",
  alternateName: ["HOPE CORP", "HOPE Corp", "Hope Corp", "Công ty Cổ phần TMDV HOPE"],
  url: "https://ikihealing.com/ve-hope.html",
  taxID: "0801404967",
  address: {
    "@type": "PostalAddress",
    streetAddress: "Số 40A Quang Trung, P. Hải Dương",
    addressLocality: "Hải Phòng",
    addressCountry: "VN",
  },
};
export const LEGACY_APP_SLUGS = new Set(["app-iki-ca-nhan-hoa", "app-iki-lao-dong-hanh-tiet-khi", "app-iki-quet-bua-an-cham-am-duong", "app-iki-nhat-ky-30-giay-phan-tich"]);
export const ARCHIVE_NOTE = "Cập nhật 14/09/2026: Bài viết được lưu lại để tham khảo thiết kế ứng dụng IKIHEALING ở giai đoạn trước. Định hướng hiện tại là IKIHEALING Beauty & Wellness — hệ sinh thái chăm sóc sức khỏe chủ động cho phụ nữ và gia đình. Các tính năng, hình ảnh và giá trong bản cũ không phải thông tin phát hành của ứng dụng hiện tại.";
export function brandOrganization() {
  return { "@context": "https://schema.org", "@type": "Organization", "@id": "https://ikihealing.com/#organization", name: BRAND_NAME,
    // Phủ mọi cách người ta gõ tên: liền, cách, và kèm tên pháp nhân. Mất một biến thể ở đây là
    // mất một đường cho Google và trợ lý AI nối truy vấn về đúng thương hiệu.
    alternateName: ["IKIHEALING", "IKI", "IKI Healing", "IKIHEALING by HOPE CORP", "IKI by HOPE CORP"], description: BRAND_DESCRIPTION,
    url: "https://ikihealing.com/", logo: "https://ikihealing.com/assets/brand/20261119/iki-icon-1024.png",
    parentOrganization: HOPE_CORP, sameAs: BRAND_LINKS };
}

// WebSite nối với Organization qua @id. Google dùng cặp này để chọn tên site hiển thị trong kết
// quả tìm kiếm; thiếu nó thì tên site do Google tự đoán từ thẻ title. Không khai SearchAction vì
// ô tìm trên blog chạy phía trình duyệt, không có URL truy vấn thật để trỏ tới.
export function brandWebSite(lang = "vi") {
  const url = lang === "vi" ? "https://ikihealing.com/" : `https://ikihealing.com/${lang}/`;
  return { "@context": "https://schema.org", "@type": "WebSite", "@id": `${url}#website`,
    name: BRAND_NAME, alternateName: ["IKIHEALING", "IKI Healing", "ikihealing.com"],
    url, inLanguage: lang, publisher: { "@id": "https://ikihealing.com/#organization" } };
}
