#!/usr/bin/env node
/**
 * build-structure.mjs — Dựng trang CẤU TRÚC blog từ content-plan.json (mô hình lộ trình BeginGuru):
 *   - blog/index.html          (theo CHẶNG + nhãn tầng + sidebar danh mục + CTA email)
 *   - blog/danh-muc-<slug>.html (hub mỗi trụ: bài published + "sắp có" + CTA email)
 *   - blog/lo-trinh.html        (hub series lộ trình theo đối tượng)
 *   - blog/cam-on.html          (trang cảm ơn sau khi để lại email)
 *   - cập nhật vùng blog trong sitemap.xml
 *
 * CTA email tái dùng FormSubmit của site (→ contact@ikihealing.com; script.js tự chèn UTM).
 * Export buildStructure() + emailCta() cho build-article.mjs.
 */
import fs from "fs";
import { BRAND_NAME, BRAND_DESCRIPTION, BRAND_SCOPE, APP_DESCRIPTION, LEGACY_APP_SLUGS, BRAND_LINKS, HOPE_CORP } from "./brand-profile.mjs";
import { blogHomeShell } from "./blog-home-shell.mjs";
import { lintCamNhan } from "./lint-cam-nhan.mjs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SITE = "https://ikihealing.com";
// Lead magnet POST tới endpoint ops-hub (lưu lead + Resend welcome + drip). Trả về redirect cam-on.
// (Trước dùng FormSubmit trực tiếp; đổi sang ops-hub khi bật Resend 2026-07-21.)
const FORM_ACTION = "https://hope-ops-hub.vercel.app/api/blog-lead";

const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s) => esc(s).replace(/"/g, "&quot;");
const clamp = (s, n) => { s = String(s || ""); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…"; };

// Cảm nhận cộng đồng: mẩu sạch (qua lint-cam-nhan) và các nhóm đang có mẩu (nhóm rỗng thì ẩn, không sinh trang).
const TM_MOI_TRANG = 24;
// Trang nhóm ít mẩu là trang mỏng: Google đang chỉ lập chỉ mục ~74/476 trang, thêm trang mỏng làm tệ thêm.
// Nhóm dưới TM_INDEX_TU mẩu vẫn sinh trang cho người bấm chip, nhưng noindex và không vào sitemap.
// Trang phân trang (-trang-N) luôn noindex. Đủ mẩu thì tự mở, không cần sửa code.
const TM_INDEX_TU = 10;
function camNhanSach(plan, inLoai) {
  const all = Array.isArray(plan.testimonials) ? plan.testimonials : [];
  return all.filter((t, i) => {
    const v = lintCamNhan(t);
    if (v.length && inLoai) console.warn(`  ! cảm nhận #${i + 1} (${t.name || "không tên"}) bị LOẠI, cần người duyệt sửa: ${v.map((x) => `${x.nhom} "${x.tu}"`).join("; ")}`);
    return !v.length;
  });
}
function nhomCoCamNhan(plan, tms) {
  return (plan.testimonialGroups || []).map((g) => ({ ...g, count: tms.filter((t) => (t.tags || []).includes(g.slug)).length })).filter((g) => g.count);
}
const STRUCTURAL = new Set(["index", "lo-trinh", "moi-quan-tam", "cam-nhan-cong-dong", "mien-tru-trach-nhiem", "cam-on"]);
function orphanTitle(slug) {
  try {
    const h = fs.readFileSync(path.join(ROOT, "blog", `${slug}.html`), "utf8");
    const m = h.match(/<title>([^<]*)<\/title>/i);
    let t = m ? m[1].trim() : slug;
    t = t.replace(/\s*[|–—-]\s*Blog IKIHEALING.*$/i, "").replace(/\s*\|\s*IKIHEALING.*$/i, "").trim();
    return t || slug;
  } catch { return slug; }
}
function orphanCategory(slug) {
  const s = slug.toLowerCase();
  if (/(dong-y|thao-moc|-tra-|-tra$|tra-|dan-gian)/.test(s)) return "dong-y";
  if (/(thoi-quen|ngu|giac-ngu|tap|van-dong|stress|thu-gian|loi-song)/.test(s)) return "thoi-quen";
  if (/(thuc-pham|nguyen-lieu|thanh-phan)/.test(s)) return "thuc-pham";
  return "dinh-duong";
}
// Bài blog/<slug>.html đã có nhưng CHƯA vào content-plan (máy tự viết) → tự gom vào để hiện ở hub danh mục + search + sitemap. Self-heal cho bài tương lai.
function orphanArticles(plan) {
  const dir = path.join(ROOT, "blog");
  if (!fs.existsSync(dir)) return [];
  const known = new Set((plan.articles || []).map((a) => a.slug));
  const out = [];
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".html")) continue;
    const slug = f.replace(/\.html$/, "");
    if (STRUCTURAL.has(slug) || slug.startsWith("danh-muc-") || slug.startsWith("cam-nhan-") || known.has(slug)) continue;
    out.push({ title: orphanTitle(slug), slug, category: orphanCategory(slug), status: "published", _orphan: true });
  }
  return out;
}
// Bài đã CHUYỂN HƯỚNG (chuyen-huong.json: slug cũ → slug mới). Slug cũ bỏ khỏi orphanArticles, hub danh
// mục, search-index, sitemap và llms.txt — trang blog/<slug-cũ>.html chỉ còn là trang chuyển hướng.
const CHUYEN_HUONG = (() => {
  const p = path.join(ROOT, "chuyen-huong.json");
  if (!fs.existsSync(p)) return {};
  try { return JSON.parse(fs.readFileSync(p, "utf8")) || {}; }
  catch (e) { console.warn("  ! chuyen-huong.json hỏng, bỏ qua:", e.message); return {}; }
})();
function loadPlan() {
  const plan = JSON.parse(fs.readFileSync(path.join(ROOT, "content-plan.json"), "utf8"));
  plan.articles = [...(plan.articles || []), ...orphanArticles(plan)].filter((a) => !(a.slug in CHUYEN_HUONG));
  return plan;
}
function draftMeta(slug) {
  const p = path.join(ROOT, "blog-drafts", `${slug}.md`);
  if (!fs.existsSync(p)) return null;
  const m = fs.readFileSync(p, "utf8").match(/^---json\s*\n([\s\S]*?)\n---/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}
// Bài noindex giữ URL và link nội bộ, nhưng không vào sitemap hay llms.txt.
function khongDuaVaoChiMuc(slug) {
  const m = draftMeta(slug);
  return !!(m && m.noindex);
}
const isPublished = (slug) => fs.existsSync(path.join(ROOT, "blog-drafts", `${slug}.md`)) || fs.existsSync(path.join(ROOT, "blog", `${slug}.html`));

// slug -> title (gộp articles + roadmaps) để render thẻ theo chặng
function titleMap(plan) {
  const map = {};
  for (const a of plan.articles) map[a.slug] = a.title;
  for (const g of plan.roadmaps) for (const it of g.items) if (!map[it.slug]) map[it.slug] = it.title;
  return map;
}

// ---- CTA email (lead magnet) — tái dùng khắp nơi ----
export function emailCta(plan, source) {
  const lm = plan.leadMagnet || {};
  return `<section class="lead-cta" aria-label="Nhận cẩm nang miễn phí">
    <div class="lead-inner">
      <span class="lead-tag">${esc(lm.tag || "Miễn phí")}</span>
      <h2>${esc(lm.title || "Nhận cẩm nang chăm sóc sức khoẻ chủ động")}</h2>
      <p>${esc(lm.sub || "Gửi thẳng vào email của bạn.")}</p>
      <form class="signup-form lead-form" action="${FORM_ACTION}" method="POST" novalidate>
        <input type="hidden" name="source" value="blog:${escAttr(source || "")}" />
        <input type="text" name="_honey" style="display:none" tabindex="-1" autocomplete="off" />
        <div class="lead-row">
          <input type="email" name="email" placeholder="Email của bạn..." required aria-label="Email" />
          <button type="submit">${esc(lm.button || "Nhận ngay →")}</button>
        </div>
        <input type="tel" name="phone" class="lead-phone" placeholder="Số điện thoại (không bắt buộc — để được tư vấn thêm)" aria-label="Số điện thoại" />
        <label class="lead-consent"><input type="checkbox" name="consent" required /> Tôi đồng ý nhận nội dung chăm sóc sức khoẻ từ IKIHEALING. ${esc(lm.note || "Không spam.")}</label>
      </form>
    </div>
  </section>`;
}

function head(title, desc, canonical, ldExtra, noindex) {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <script id="iki-consent-default">window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',wait_for_update:500});</script><script src="/assets/dong-y-cookie.js" defer data-lang="vi"></script>
  <!-- Google Tag Manager -->
  <script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
  new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
  j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
  'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
  })(window,document,'script','dataLayer','GTM-N23BLRJD');</script>
  <!-- End Google Tag Manager -->
  <meta charset="UTF-8" />
  <!-- Google tag: GA4 + Google Ads (remarketing) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-9X3LTTL2N3"></script>
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-9X3LTTL2N3');gtag('config','AW-18332022859');</script>
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <meta http-equiv="Content-Security-Policy" content="upgrade-insecure-requests; base-uri 'self'; object-src 'none'; form-action 'self' https://formsubmit.co https://formspree.io https://hope-ops-hub.vercel.app;" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${noindex ? '<meta name="robots" content="noindex,follow" />\n  ' : ""}<title>${esc(title)}</title>
  <meta name="description" content="${escAttr(clamp(desc, 160))}" />
  <link rel="canonical" href="${canonical}" />
  <link rel="alternate" hreflang="vi" href="${canonical}" />
  <link rel="alternate" hreflang="x-default" href="${canonical}" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="vi_VN" />
  <meta property="og:site_name" content="IKIHEALING — by HOPE CORP" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:title" content="${escAttr(title)}" />
  <meta property="og:description" content="${escAttr(clamp(desc, 160))}" />
  <meta property="og:image" content="${SITE}/assets/brand/20261119/ikihealing-share.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="/assets/fonts-literata/fonts.css">
  <link rel="icon" type="image/png" href="/assets/brand/20261119/iki-icon-1024.png" />
  <link rel="stylesheet" href="../styles.css?v=mau-20261119" />
  <script src="../script.js" defer></script>
${ldExtra ? `  <script type="application/ld+json">\n${JSON.stringify(ldExtra, null, 2)}\n  </script>` : ""}
  <style>
    .blog-hero{max-width:1100px;margin:0 auto;padding:44px 20px 8px;text-align:center}
    .blog-hero .eyebrow{color:var(--iki-teal-deep,#094938);font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:.8rem}
    .blog-hero h1{font-family:var(--font-display,'Literata');font-weight:700;font-size:clamp(2rem,5vw,3.1rem);margin:.4rem 0 .5rem}
    .blog-hero p{color:#667085;max-width:640px;margin:0 auto;font-size:1.05rem}
    .cat-nav{max-width:1100px;margin:18px auto 0;padding:0 20px;display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
    .cat-nav a{font-size:.9rem;font-weight:600;color:#344054;background:#fff;border:1px solid #e4e7ec;border-radius:8px;padding:7px 16px;text-decoration:none}
    .cat-nav a:hover,.cat-nav a.active{background:var(--iki-gradient,#094938);color:#fff;border-color:transparent}
    .blog-search{max-width:620px;margin:18px auto 0;padding:0 20px;position:relative}
    .blog-search input{width:100%;border:1px solid #d0d5dd;border-radius:8px;padding:14px 22px;font-size:1rem;font-family:inherit;outline:none;box-shadow:0 1px 2px rgba(16,24,40,.04)}
    .blog-search input:focus{border-color:var(--iki-teal,#2c6e5c);box-shadow:0 0 0 3px rgba(44,110,92,.15)}
    .search-results{position:absolute;left:20px;right:20px;top:58px;background:#fff;border:1px solid #eef0f3;border-radius:14px;box-shadow:0 8px 28px rgba(16,24,40,.12);z-index:30;overflow:hidden}
    .search-results a,.search-results .sr-soon{display:block;padding:12px 18px;text-decoration:none;color:#101828;font-weight:600;border-bottom:1px solid #f2f4f7;font-size:.95rem}
    .search-results a:hover{background:#f6fbf9}
    .search-results .sr-soon{color:#98a2b3;font-weight:500}
    .search-results .sr-cat{display:block;font-size:.68rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--iki-teal-deep,#094938);margin-bottom:2px}
    .search-results .sr-empty{padding:16px 18px;color:#667085;font-size:.92rem}
    .age-section{max-width:1100px;margin:26px auto 6px;padding:0 20px}
    .age-head{text-align:center;margin-bottom:16px}
    .age-head h2{font-family:var(--font-display,'Literata');font-size:1.7rem;margin:0}
    .age-head p{color:#667085;margin:4px 0 0;font-size:.98rem}
    .age-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
    @media(max-width:760px){.age-grid{grid-template-columns:repeat(2,1fr)}}
    .age-card{position:relative;display:flex;flex-direction:column;gap:6px;background:#fff;border:1px solid #eef0f3;border-top:3px solid var(--iki-teal,#2c6e5c);border-radius:14px;padding:18px;text-decoration:none;color:inherit;box-shadow:0 1px 2px rgba(16,24,40,.04);transition:transform .15s,box-shadow .15s}
    .age-card:hover{transform:translateY(-3px);box-shadow:0 6px 20px rgba(16,24,40,.10)}
    .age-card.soon{border-top-color:#d0d5dd;background:#fafbfc}
    .age-label{font-size:.72rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--iki-teal-deep,#094938)}
    .age-card.soon .age-label{color:#98a2b3}
    .age-title{font-family:var(--font-display,'Literata');font-weight:700;font-size:1.3rem;line-height:1.15}
    .age-soon{font-size:.64rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#98a2b3;background:#f2f4f7;border-radius:8px;padding:3px 8px;align-self:flex-start}
    .blog-layout{max-width:1140px;margin:0 auto;padding:24px 20px 10px;display:grid;grid-template-columns:1fr 320px;gap:36px;align-items:start}
    @media(max-width:900px){.blog-layout{grid-template-columns:1fr}}
    .chapter{margin-bottom:34px}
    .ch-head h2{font-family:var(--font-display,'Literata');font-size:1.7rem;margin:0 0 4px}
    .ch-head p{color:#667085;margin:0 0 16px;font-size:.98rem;line-height:1.5}
    .chip-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px}
    .chip-card{display:block;background:#fff;border:1px solid #eef0f3;border-left:4px solid var(--iki-teal,#2c6e5c);border-radius:12px;padding:16px 18px;text-decoration:none;color:inherit;transition:transform .15s,box-shadow .15s}
    .chip-card:hover{transform:translateY(-2px);box-shadow:0 6px 18px rgba(16,24,40,.08)}
    .chip-card.soon{border-left-color:#d0d5dd;background:#fafbfc;position:relative}
    .cc-tier{display:inline-block;font-size:.68rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--iki-teal-deep,#094938);margin-bottom:6px}
    .chip-card.soon .cc-tier{color:#98a2b3}
    .cc-title{font-weight:700;color:#101828;line-height:1.3;font-size:1.02rem}
    .cc-soon{position:absolute;top:14px;right:14px;font-size:.64rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#98a2b3;background:#f2f4f7;border-radius:8px;padding:3px 8px}
    .blog-side{position:sticky;top:84px;display:flex;flex-direction:column;gap:18px}
    .side-box{background:#fff;border:1px solid #eef0f3;border-radius:16px;padding:18px 20px}
    .side-title{font-weight:700;font-size:.8rem;letter-spacing:.05em;text-transform:uppercase;color:#475467;margin-bottom:10px}
    .side-cats ul{list-style:none;margin:0;padding:0}
    .side-cats li{display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #f2f4f7}
    .side-cats li:last-child{border-bottom:none}
    .side-cats a{color:#101828;text-decoration:none;font-weight:600;font-size:.95rem} .side-cats a:hover{color:var(--iki-teal-deep,#094938)}
    .side-cats span{color:#98a2b3;font-size:.82rem;font-weight:700;background:#f2f4f7;border-radius:8px;padding:2px 10px}
    .side-app{background:linear-gradient(135deg,#12261f,#1c3a30);color:#fff;border:none}
    .side-app .side-tag{color:var(--iki-lime,#daa74b);font-weight:700;font-size:.72rem;letter-spacing:.08em;text-transform:uppercase}
    .side-app .side-h{font-family:var(--font-display,'Literata');font-size:1.35rem;font-weight:700;margin:6px 0}
    .side-app p{color:rgba(255,255,255,.8);font-size:.9rem;margin:0 0 14px}
    .side-app .btn{display:inline-block}
    .lead-cta{max-width:1140px;margin:20px auto 50px;padding:0 20px}
    .lead-inner{background:linear-gradient(135deg,#12261f,#1c3a30);border-radius:22px;padding:40px 28px;text-align:center;color:#fff}
    .lead-cta .lead-tag{color:var(--iki-lime,#daa74b);font-weight:700;font-size:.74rem;letter-spacing:.1em;text-transform:uppercase}
    .lead-cta h2{font-family:var(--font-display,'Literata');font-size:clamp(1.6rem,3.4vw,2.3rem);margin:8px 0 6px;color:#fff}
    .lead-cta p{color:rgba(255,255,255,.82);margin:0 auto 20px;max-width:560px}
    .lead-row{display:flex;gap:10px;max-width:520px;margin:0 auto;flex-wrap:wrap}
    .lead-row input[type=email]{flex:1;min-width:200px;border:none;border-radius:12px;padding:14px 18px;font-size:1rem;font-family:inherit}
    .lead-phone{display:block;width:100%;max-width:520px;margin:10px auto 0;border:none;border-radius:12px;padding:12px 16px;font-size:.95rem;font-family:inherit}
    .lead-row button{border:none;border-radius:12px;padding:14px 24px;font-weight:700;font-size:1rem;color:#fff;background:var(--iki-gradient,#094938);cursor:pointer;font-family:inherit}
    .lead-row button:hover{opacity:.94}
    .lead-consent{display:block;margin-top:12px;color:rgba(255,255,255,.6);font-size:.8rem}
    .lead-consent input{margin-right:6px}
    /* hub grid (ảnh) */
    .cat-section{max-width:1100px;margin:0 auto;padding:20px}
    .blog-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:22px}
    .blog-card{display:flex;flex-direction:column;background:#fff;border:1px solid #eef0f3;border-radius:18px;overflow:hidden;text-decoration:none;color:inherit;box-shadow:0 1px 2px rgba(16,24,40,.04),0 2px 10px rgba(16,24,40,.05);transition:transform .18s,box-shadow .18s}
    .blog-card:hover{transform:translateY(-3px);box-shadow:0 6px 22px rgba(16,24,40,.10)}
    .bc-img{aspect-ratio:16/9;background-size:cover;background-position:center;background-color:#eef2f0}
    .bc-body{padding:16px 18px 20px;display:flex;flex-direction:column;gap:7px}
    .bc-cat{font-size:.72rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--iki-teal-deep,#094938)}
    .bc-title{font-family:var(--font-display,'Literata');font-weight:700;font-size:1.3rem;line-height:1.2;margin:0}
    .bc-desc{color:#475467;font-size:.92rem;line-height:1.5;margin:0} .bc-meta{color:#98a2b3;font-size:.8rem;margin-top:3px}
    .soon-list{max-width:1100px;margin:6px auto 0;padding:0 20px}
    .soon-list h2{font-family:var(--font-display,'Literata');font-size:1.4rem;margin:24px 0 12px}
    .soon-list ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px}
    .soon-list li{background:#fafbfc;border:1px dashed #d0d5dd;border-radius:12px;padding:12px 16px;color:#475467;font-size:.92rem}
    .soon-list .tag{display:inline-block;font-size:.68rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#98a2b3;margin-right:8px}
    .rm-group{max-width:900px;margin:0 auto;padding:8px 20px 10px}
    .rm-group h2{font-family:var(--font-display,'Literata');font-size:1.6rem;margin:26px 0 4px} .rm-group p.d{color:#667085;margin:0 0 14px}
    .rm-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
    .rm-list li{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #eef0f3;border-radius:14px;padding:14px 18px}
    .rm-list a{font-weight:700;color:#101828;text-decoration:none} .rm-list a:hover{color:var(--iki-teal-deep,#094938)}
    .rm-list .st{margin-left:auto;font-size:.72rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;border-radius:8px;padding:4px 10px}
    .rm-list .st.pub{background:#eafaf5;color:var(--iki-teal-deep,#094938)} .rm-list .st.soon{background:#f2f4f7;color:#98a2b3}
    .rm-list .dot{width:10px;height:10px;border-radius:50%;flex:0 0 auto} .rm-list .dot.pub{background:var(--iki-teal,#2c6e5c)} .rm-list .dot.soon{background:#d0d5dd}
  </style>
<script src="/assets/js/nguon.js" defer></script>
</head>
<body>
<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-N23BLRJD"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->`;
}

export function header() {
  return `
  <div class="announcement-bar">Nhận <a href="../tai-lieu/">cẩm nang chăm sóc sức khoẻ (PDF)</a> miễn phí — gửi thẳng vào email của bạn.</div>
  <header class="site-header" id="site-header">
    <nav class="nav">
      <a class="brand" href="../index.html" aria-label="IKIHEALING Trang chủ"><img class="brand-em" src="/assets/brand/20261119/iki-emblem.svg" alt="" width="33" height="64"><img class="brand-wm" src="/assets/brand/20261119/iki-wordmark-ivory.svg" alt="IKIHEALING - Wisdom for Wellbeing" width="151" height="36"></a>
      <button class="nav-toggle" type="button" aria-label="Mở menu" aria-expanded="false" aria-controls="primary-nav">
        <svg class="icon-open" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        <svg class="icon-close" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
      <ul class="nav-links" id="primary-nav">
        <li><a href="../index.html">Trang chủ</a></li>
        <li><a href="index.html" class="active">Blog</a></li>
        <li><a href="/blog/cau-chuyen-thay-doi/">Góc chia sẻ</a></li>
        <li><a href="../cong-dong.html">Cộng đồng</a></li>
        <li><a href="/shop">Sản phẩm</a></li>
        <li><a href="../app.html">Ứng dụng</a></li>
      </ul>
    </nav>
  </header>`;
}

export const footer = () => `
  <footer class="site-footer"><div class="container">
    <div class="footer-grid">
      <div><div class="footer-brand" style="display:flex;flex-direction:column;align-items:flex-start;gap:14px;margin-bottom:14px;font-size:0"><span style="display:inline-flex;flex-direction:column;align-items:center;gap:2px;background:linear-gradient(160deg,#173A2C,#0E241B);border:1px solid rgba(245,197,24,.22);border-radius:14px;padding:12px 22px 10px"><img src="/assets/logo/hope-mark-512.png" alt="HOPE CORP" style="width:30px;height:auto;margin-bottom:3px" /><span style="font-weight:800;letter-spacing:.18em;color:#F7F3E8;font-size:.82rem;line-height:1">HOPE</span><span style="font-weight:800;letter-spacing:.3em;color:#F5C518;font-size:.58rem">CORP</span></span></div><div class="footer-company" style="margin:0 0 16px"><div style="font-weight:800;text-transform:uppercase;color:#FFFFFF;font-size:1.02rem;line-height:1.3;letter-spacing:.005em">Công ty Cổ phần TMDV HOPE</div><div style="margin-top:6px;font-weight:500;text-transform:uppercase;color:rgba(255,255,255,.52);font-size:.7rem;letter-spacing:.22em">From nature, for life</div></div><p>IKIHEALING là hệ sinh thái chăm sóc sức khoẻ chủ động cho phụ nữ và gia đình, kết nối kiến thức, công nghệ AI, cộng đồng và sản phẩm — đồng hành từ chăm làn da đến ăn uống, nghỉ ngơi và vận động mỗi ngày. IKIHEALING là thương hiệu của Công ty Cổ phần TMDV HOPE (MST 0801404967).</p></div>
      <div><h4>Hệ sinh thái</h4><ul><li><a href="index.html">Blog IKIHEALING</a></li><li><a href="tat-ca-bai-viet.html">Tất cả bài viết</a></li><li><a href="../cong-dong.html">Cộng đồng IKIHEALING</a></li><li><a href="../app.html">Ứng dụng IKIHEALING</a></li><li><a href="../ve-hope.html">Về HOPE CORP</a></li></ul></div>
      <div><h4>Trụ nội dung</h4><ul><li><a href="lo-trinh.html">Lộ trình chăm sóc</a></li><li><a href="danh-muc-dinh-duong.html">Dinh dưỡng &amp; ăn uống</a></li><li><a href="danh-muc-thoi-quen.html">Thói quen &amp; lối sống</a></li><li><a href="danh-muc-dong-y.html">Đông y &amp; dân gian</a></li></ul></div>
      <div><h4>Liên hệ</h4><ul class="contact-list"><li class="contact-item"><span class="contact-label">Email</span><a href="mailto:contact@ikihealing.com">contact@ikihealing.com</a></li><li class="contact-item"><span class="contact-label">Tư vấn</span><a href="tel:0987931551">0987.931.551</a></li></ul></div>
    </div>
    <div class="global-disclaimer"><p>Nội dung mang tính tham khảo, không thay thế tư vấn y khoa. Sản phẩm IKIHEALING không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.</p></div>
    <div class="footer-bottom"><span>© 2026 Công ty Cổ phần TMDV HOPE — IKIHEALING là thương hiệu được sở hữu và vận hành bởi HOPE CORP.</span> <a href="mien-tru-trach-nhiem.html" style="color:rgba(255,255,255,0.7);text-decoration:underline">Miễn trừ trách nhiệm</a></div>
  </div></footer>
<!-- Zalo OA chat widget -->
<style>
  .zalo-chat-widget{right:16px!important;bottom:24px!important;z-index:95!important}
  @media (max-width:880px){.zalo-chat-widget{bottom:92px!important}}
</style>
<div class="zalo-chat-widget"
     data-oaid="599407064751177637"
     data-welcome-message="Chào bạn, IKIHEALING có thể hỗ trợ gì cho bạn?"
     data-autopopup="0"
     data-width="350"
     data-height="420"></div>
<script src="https://sp.zalo.me/plugins/sdk.js" async defer></script>
<!-- End Zalo OA chat widget -->
  <script src="/assets/kiem-form.js" defer></script>
</body>
</html>
`;

function imgCard(a, catName) {
  const m = draftMeta(a.slug) || {};
  const img = m.hero_local ? `../${m.hero_local}` : (m.hero_image || "");
  const desc = (m.description || "").slice(0, 150);
  return `<a class="blog-card" href="${escAttr(a.slug)}.html"><div class="bc-img"${img ? ` style="background-image:url('${escAttr(img)}')"` : ""}></div><div class="bc-body"><span class="bc-cat">${esc(catName)}</span><h2 class="bc-title">${esc(a.title)}</h2>${desc ? `<p class="bc-desc">${esc(desc)}</p>` : ""}${m.reading_min ? `<span class="bc-meta">${m.reading_min} phút đọc</span>` : ""}</div></a>`;
}
function chipCard(slug, tier, tmap) {
  const title = tmap[slug] || slug;
  const pub = isPublished(slug);
  return pub
    ? `<a class="chip-card" href="${escAttr(slug)}.html"><span class="cc-tier">${esc(tier)}</span><div class="cc-title">${esc(title)}</div></a>`
    : `<div class="chip-card soon"><span class="cc-tier">${esc(tier)}</span><div class="cc-title">${esc(title)}</div><span class="cc-soon">Sắp có</span></div>`;
}

export function buildStructure() {
  const plan = loadPlan();
  const outDir = path.join(ROOT, "blog");
  fs.mkdirSync(outDir, { recursive: true });
  const tmap = titleMap(plan);
  const catName = (slug) => (plan.categories.find((c) => c.slug === slug) || {}).name || slug;
  const catCount = (slug) => slug === "lo-trinh"
    ? plan.roadmaps.reduce((n, g) => n + g.items.length, 0)
    : plan.articles.filter((a) => a.category === slug).length;

  // ---------- INDEX (theo chặng + sidebar + CTA) ----------
  const catNav = `<nav class="cat-nav"><a href="lo-trinh.html">Lộ trình</a><a href="moi-quan-tam.html">Theo mối quan tâm</a>${plan.categories.filter((c) => c.slug !== "lo-trinh").map((c) => `<a href="danh-muc-${c.slug}.html">${esc(c.name)}</a>`).join("")}<a href="cam-nhan-cong-dong.html">Cảm nhận cộng đồng</a><a href="tat-ca-bai-viet.html">Tất cả bài viết</a></nav>`;
  const chapters = (plan.chapters || []).map((ch) =>
    `<section class="chapter"><div class="ch-head"><h2>${esc(ch.title)}</h2>${ch.desc ? `<p>${esc(ch.desc)}</p>` : ""}</div><div class="chip-grid">${ch.items.filter((it) => !(it.slug in CHUYEN_HUONG)).map((it) => chipCard(it.slug, it.tier, tmap)).join("")}</div></section>`
  ).join("");
  const sidebar = `<aside class="blog-side">
      <div class="side-box side-cats"><div class="side-title">Danh mục</div><ul>${plan.categories.map((c) => `<li><a href="${c.slug === "lo-trinh" ? "lo-trinh.html" : `danh-muc-${c.slug}.html`}">${esc(c.name)}</a><span>${catCount(c.slug)}</span></li>`).join("")}</ul></div>
      <div class="side-box side-app"><div class="side-tag">Miễn phí</div><div class="side-h">Cẩm nang chăm sóc sức khoẻ chủ động</div><p>Để lại email, nhận ngay cẩm nang PDF + lộ trình chăm sóc theo thể trạng của bạn.</p><a class="btn btn-primary" href="../tai-lieu/">Nhận cẩm nang →</a></div>
    </aside>`;
  // Khối "Chăm sóc theo độ tuổi" (nổi bật) — từ nhóm roadmap "Theo độ tuổi"
  const AGE = {
    "lo-trinh-cham-soc-suc-khoe-nguoi-moi-bat-dau": { label: "Bắt đầu", short: "Người mới bắt đầu" },
    "lo-trinh-nguoi-tre": { label: "20–35 tuổi", short: "Người trẻ" },
    "lo-trinh-nguoi-trung-nien": { label: "35–55 tuổi", short: "Người trung niên" },
    "lo-trinh-nguoi-cao-tuoi": { label: "55+ tuổi", short: "Người cao tuổi" },
  };
  const ageGroup = plan.roadmaps.find((g) => /độ tuổi/i.test(g.group));
  const ageSection = ageGroup ? `<section class="age-section"><div class="age-head"><h2>Chăm sóc sức khoẻ theo độ tuổi</h2><p>Chọn lộ trình phù hợp với giai đoạn của bạn — từ người mới, người trẻ đến người cao tuổi.</p></div><div class="age-grid">${ageGroup.items.map((it) => {
    const pub = isPublished(it.slug); const a = AGE[it.slug] || { label: "", short: it.title };
    return `<a class="age-card${pub ? "" : " soon"}" href="${pub ? escAttr(it.slug) + ".html" : "lo-trinh.html"}"><span class="age-label">${esc(a.label)}</span><span class="age-title">${esc(a.short)}</span>${pub ? "" : '<span class="age-soon">Sắp có</span>'}</a>`;
  }).join("")}</div></section>` : "";
  // Search theo chủ đề (client-side, đọc search-index.json)
  const searchBox = `<div class="blog-search"><input type="search" id="blogSearch" placeholder="Tìm chủ đề bạn muốn đọc…" autocomplete="off" aria-label="Tìm bài viết" /><div id="blogSearchResults" class="search-results" hidden></div></div>`;
  const searchScript = `<script>(function(){var i=document.getElementById('blogSearch'),b=document.getElementById('blogSearchResults'),x=null;function n(s){return (s||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();}function L(){return x?Promise.resolve(x):fetch('search-index.json').then(function(r){return r.json();}).then(function(d){x=d;return d;});}function R(q){var q2=n(q);if(!q2){b.hidden=true;b.innerHTML='';return;}L().then(function(d){var h=d.filter(function(a){return n(a.title+' '+a.desc+' '+a.cat).indexOf(q2)>-1;}).slice(0,8);b.innerHTML=h.length?h.map(function(a){return a.url?('<a href="'+a.url+'"><span class="sr-cat">'+a.cat+'</span>'+a.title+'</a>'):('<span class="sr-soon"><span class="sr-cat">'+a.cat+'</span>'+a.title+' — sắp có</span>');}).join(''):'<div class="sr-empty">Không tìm thấy chủ đề. Thử từ khoá khác.</div>';b.hidden=false;});}if(i){i.addEventListener('input',function(){R(i.value);});i.addEventListener('focus',function(){if(i.value)R(i.value);});document.addEventListener('click',function(e){if(!e.target.closest('.blog-search'))b.hidden=true;});}})();</script>`;
  const searchIndex = [];
  for (const a of plan.articles) { const m = isPublished(a.slug) ? (draftMeta(a.slug) || {}) : {}; searchIndex.push({ title: a.title, url: isPublished(a.slug) ? `${a.slug}.html` : null, cat: catName(a.category), desc: m.description || "" }); }
  for (const g of plan.roadmaps) for (const it of g.items) if (!plan.articles.find((a) => a.slug === it.slug)) searchIndex.push({ title: it.title, url: isPublished(it.slug) ? `${it.slug}.html` : null, cat: "Lộ trình", desc: g.group });
  fs.writeFileSync(path.join(outDir, "search-index.json"), JSON.stringify(searchIndex), "utf8");
  fs.writeFileSync(path.join(outDir, "index.html"),
    blogHomeShell(head("Blog IKIHEALING — Lộ trình chăm sóc sức khoẻ chủ động",
      "Blog IKIHEALING Beauty & Wellness — kiến thức chăm sóc sức khỏe chủ động cho phụ nữ và gia đình: dinh dưỡng, nghỉ ngơi, vận động, sắc đẹp và thói quen hằng ngày.",
      `${SITE}/blog/`,
      { "@context": "https://schema.org", "@type": "Blog", name: "Blog IKIHEALING", url: `${SITE}/blog/`, description: "Kiến thức chăm sóc sức khỏe chủ động cho phụ nữ và gia đình.", inLanguage: "vi-VN", publisher: { "@type": "Organization", name: BRAND_NAME } })
    + header()
    + `<main><section class="blog-hero"><span class="eyebrow">Blog IKIHEALING · Lộ trình chăm sóc sức khoẻ</span><h1>Chăm sóc sức khoẻ chủ động, theo từng chặng</h1><p>Đi từ hiểu cơ thể mình đến xây thói quen bền vững — mỗi chặng một bước, phủ dần kiến thức để bạn tự chủ sức khoẻ mỗi ngày.</p></section>${searchBox}${ageSection}${catNav}<div class="blog-layout"><div class="blog-main">${chapters}</div>${sidebar}</div>${emailCta(plan, "index")}${searchScript}</main>`
    + footer()), "utf8");

  // ---------- CATEGORY HUBS ----------
  for (const c of plan.categories) {
    if (c.slug === "lo-trinh") continue;
    const pub = plan.articles.filter((a) => a.category === c.slug && isPublished(a.slug));
    const planned = plan.articles.filter((a) => a.category === c.slug && !isPublished(a.slug));
    const grid = pub.length ? `<section class="cat-section"><div class="blog-grid">${pub.map((a) => imgCard(a, c.name)).join("")}</div></section>` : "";
    const soon = planned.length ? `<section class="soon-list"><h2>Nội dung sắp có</h2><ul>${planned.map((a) => `<li><span class="tag">Sắp có</span>${esc(a.title)}</li>`).join("")}</ul></section>` : "";
    fs.writeFileSync(path.join(outDir, `danh-muc-${c.slug}.html`),
      head(`${c.name} | Blog IKIHEALING`, c.desc, `${SITE}/blog/danh-muc-${c.slug}.html`,
        { "@context": "https://schema.org", "@type": "CollectionPage", name: c.name, url: `${SITE}/blog/danh-muc-${c.slug}.html`, description: c.desc, inLanguage: "vi-VN" })
      + header()
      + `<main><section class="blog-hero"><span class="eyebrow">Trụ nội dung</span><h1>${esc(c.name)}</h1><p>${esc(c.desc)}</p></section>${grid}${soon}${emailCta(plan, `cat:${c.slug}`)}</main>`
      + footer(), "utf8");
  }

  // ---------- MỤC LỤC TOÀN BỘ BÀI ----------
  // Vì sao cần trang này: đo 20/08 bằng URL Inspection API — trong 385 bài blog, chỉ 37 bài nằm
  // trong chỉ mục Google, 251 bài "đã phát hiện — chưa lập chỉ mục", và 96 bài **Google chưa từng
  // biết tới** dù đã nằm sẵn trong sitemap. Sitemap không đủ: Google đọc nó nhưng không tải hết
  // địa chỉ trong đó về. Thứ dẫn được Googlebot tới một trang là LINK từ một trang nó chịu bò qua.
  //
  // Mà trang mục lục blog (blog/index.html) lúc đó chỉ trỏ tới 37 bài — 348 bài còn lại chỉ được
  // nhắc ở hub danh mục. Trang này là MỘT trang bò được, trỏ tới TOÀN BỘ bài, chữ neo là tên bài
  // thật (chữ neo là tín hiệu duy nhất nói cho máy tìm kiếm biết trang đích nói về cái gì).
  //
  // CỐ Ý không phân trang: phân trang thì Googlebot phải bò qua nhiều lượt mới thấy hết, mà đúng
  // thứ đang thiếu là lượt bò. Một trang nặng vài trăm KB rẻ hơn nhiều so với mười trang phân nhỏ.
  {
    // Gom slug ĐÃ RENDER chứ không suy lại từ category: bài mồ côi (máy viết blog tự đẻ, chưa vào
    // content-plan) bị lọc khỏi phần theo nhóm, mà nếu daKhai suy từ category thì chúng cũng bị
    // coi là "đã khai" và rơi khỏi luôn phần Bài khác — mục lục hụt 146 bài mà vẫn trông đầy đủ.
    const daRender = new Set();
    const theoNhom = plan.categories.map((c) => {
      const ds = plan.articles.filter((a) => a.category === c.slug && isPublished(a.slug) && !a._orphan);
      ds.forEach((a) => daRender.add(a.slug));
      if (!ds.length) return "";
      return `<section class="ml-nhom"><h2 id="ml-${escAttr(c.slug)}">${esc(c.name)} <span class="ml-dem">${ds.length} bài</span></h2><ul class="ml-ds">${
        ds.map((a) => `<li><a href="${escAttr(a.slug)}.html">${esc(a.title)}</a></li>`).join("")
      }</ul></section>`;
    }).join("");
    const conLai = plan.articles.filter((a) => isPublished(a.slug) && !daRender.has(a.slug));
    const khac = conLai.length
      ? `<section class="ml-nhom"><h2 id="ml-khac">Bài khác <span class="ml-dem">${conLai.length} bài</span></h2><ul class="ml-ds">${conLai.map((a) => `<li><a href="${escAttr(a.slug)}.html">${esc(a.title)}</a></li>`).join("")}</ul></section>`
      : "";
    const tong = plan.articles.filter((a) => isPublished(a.slug)).length;
    const cssMl = `<style>.ml-nhom{margin:34px 0}.ml-nhom h2{font-size:1.35rem;margin:0 0 14px;padding-bottom:8px;border-bottom:2px solid #E3EADF}.ml-dem{font-size:.85rem;font-weight:500;color:#6B7A6B;margin-left:8px}.ml-ds{list-style:none;padding:0;margin:0;columns:2;column-gap:34px}.ml-ds li{break-inside:avoid;margin:0 0 9px;line-height:1.45}.ml-ds a{color:#1F4D1F;text-decoration:none}.ml-ds a:hover{text-decoration:underline}@media(max-width:760px){.ml-ds{columns:1}}</style>`;
    fs.writeFileSync(path.join(outDir, "tat-ca-bai-viet.html"),
      head("Tất cả bài viết | Blog IKIHEALING", `Mục lục đầy đủ ${tong} bài viết về dinh dưỡng, nghỉ ngơi, vận động, chăm sóc sắc đẹp và sức khỏe gia đình trên Blog IKIHEALING Beauty & Wellness.`,
        `${SITE}/blog/tat-ca-bai-viet.html`,
        { "@context": "https://schema.org", "@type": "CollectionPage", name: "Tất cả bài viết — Blog IKIHEALING", url: `${SITE}/blog/tat-ca-bai-viet.html`, inLanguage: "vi-VN" })
      + cssMl + header()
      + `<main><section class="blog-hero"><span class="eyebrow">Mục lục</span><h1>Tất cả bài viết</h1><p>Toàn bộ ${tong} bài trên Blog IKIHEALING, xếp theo trụ nội dung.</p></section><div class="post-wrap">${theoNhom}${khac}</div>${emailCta(plan, "muc-luc")}</main>`
      + footer(), "utf8");
    console.log(`  mục lục: tat-ca-bai-viet.html — ${tong} bài`);
  }

  // ---------- ROADMAP HUB ----------
  const groups = plan.roadmaps.map((g) => `<div class="rm-group"><h2>${esc(g.group)}</h2>${g.desc ? `<p class="d">${esc(g.desc)}</p>` : ""}<ul class="rm-list">${g.items.map((it) => {
    const pub = isPublished(it.slug);
    return `<li><span class="dot ${pub ? "pub" : "soon"}"></span>${pub ? `<a href="${escAttr(it.slug)}.html">${esc(it.title)}</a>` : `<span>${esc(it.title)}</span>`}<span class="st ${pub ? "pub" : "soon"}">${pub ? "Đã có" : "Sắp có"}</span></li>`;
  }).join("")}</ul></div>`).join("");
  fs.writeFileSync(path.join(outDir, "lo-trinh.html"),
    head("Lộ trình chăm sóc sức khoẻ chủ động | Blog IKIHEALING",
      "Các lộ trình chăm sóc sức khoẻ chủ động theo chặng — theo độ tuổi, nhu cầu và mối quan tâm sức khoẻ.",
      `${SITE}/blog/lo-trinh.html`,
      { "@context": "https://schema.org", "@type": "CollectionPage", name: "Lộ trình chăm sóc sức khoẻ chủ động", url: `${SITE}/blog/lo-trinh.html`, inLanguage: "vi-VN" })
    + header()
    + `<main><section class="blog-hero"><span class="eyebrow">Lộ trình theo chặng</span><h1>Lộ trình chăm sóc sức khoẻ chủ động</h1><p>Chọn lộ trình phù hợp với bạn — theo độ tuổi, nhu cầu sống và mối quan tâm. Mỗi lộ trình đi theo chặng, từ dễ đến sâu.</p></section>${groups}${emailCta(plan, "lo-trinh")}</main>`
    + footer(), "utf8");

  // ---------- HUB THEO MỐI QUAN TÂM ----------
  const concerns = Array.isArray(plan.concerns) ? plan.concerns : [];
  const catOf = (slug) => { const a = plan.articles.find((x) => x.slug === slug); return a ? catName(a.category) : ""; };
  const concernSections = concerns.map((g) => {
    const cards = (g.items || []).filter((s) => isPublished(s) && !(s in CHUYEN_HUONG)).map((s) => imgCard({ slug: s, title: (tmap[s] || s) }, catOf(s))).join("");
    if (!cards) return "";
    return `<section class="cat-section"><div class="ch-head" style="text-align:center;margin-bottom:14px"><h2>${esc(g.name)}</h2>${g.desc ? `<p>${esc(g.desc)}</p>` : ""}</div><div class="blog-grid">${cards}</div></section>`;
  }).join("");
  fs.writeFileSync(path.join(outDir, "moi-quan-tam.html"),
    head("Chăm sóc theo mối quan tâm | Blog IKIHEALING",
      "Chọn theo điều bạn quan tâm — tiêu hoá nhẹ nhàng, ngủ ngon, năng lượng mỗi ngày, ăn uống cân bằng — và tìm bài viết chăm sóc sức khoẻ chủ động phù hợp.",
      `${SITE}/blog/moi-quan-tam.html`,
      { "@context": "https://schema.org", "@type": "CollectionPage", name: "Chăm sóc sức khoẻ theo mối quan tâm", url: `${SITE}/blog/moi-quan-tam.html`, inLanguage: "vi-VN" })
    + header()
    + `<main><section class="blog-hero"><span class="eyebrow">Theo mối quan tâm</span><h1>Chăm sóc theo điều bạn đang quan tâm</h1><p>Bạn đang để ý tới tiêu hoá, giấc ngủ, năng lượng hay bữa ăn cân bằng? Chọn nhóm quan tâm của mình để đọc những bài phù hợp nhất — đây là chia sẻ kiến thức chăm sóc sức khoẻ chủ động, không nhằm chẩn đoán hay thay thế tư vấn y khoa.</p></section>${catNav}${concernSections}${emailCta(plan, "moi-quan-tam")}</main>`
    + footer(), "utf8");

  // ---------- CẢM NHẬN CỘNG ĐỒNG (testimonials — bản đã lọc, hợp luật TPBS) ----------
  // Chia theo MỐI QUAN TÂM + NHÓM NGƯỜI (testimonialGroups), KHÔNG theo tên bệnh (NĐ 15/2018 Đ.27).
  // Mỗi mẩu qua lint-cam-nhan trước: dính từ cấm thì LOẠI khỏi trang và in ra cho người duyệt sửa.
  // Trang chính + trang con cam-nhan-<nhóm>.html, mỗi trang TM_MOI_TRANG mẩu, trang sau -trang-N.html.
  const tms = camNhanSach(plan, true);
  const tmGroups = nhomCoCamNhan(plan, tms);
  const gName = Object.fromEntries(tmGroups.map((g) => [g.slug, g.name]));
  const tmCard = (t) => `<figure class="tm-card"><blockquote>${esc(t.text)}</blockquote><figcaption><span class="tm-name">${esc(t.name)}</span>${t.place ? `<span class="tm-place">${esc(t.place)}</span>` : ""}${t.product ? `<span class="tm-place">Sản phẩm: ${esc(t.product)}</span>` : ""}</figcaption>${(t.tags || []).some((x) => gName[x]) ? `<div class="tm-tags">${t.tags.filter((x) => gName[x]).map((x) => `<a href="cam-nhan-${x}.html">${esc(gName[x])}</a>`).join("")}</div>` : ""}</figure>`;
  const chipRow = (label, type, cur) => {
    const gs = tmGroups.filter((g) => g.type === type);
    if (!gs.length) return "";
    return `<div class="tm-chiprow"><span class="tm-chiplabel">${label}</span>${gs.map((g) => `<a class="tm-chip${g.slug === cur ? " is-on" : ""}" href="cam-nhan-${g.slug}.html"${g.slug === cur ? ' aria-current="page"' : ""}>${esc(g.name)}<span>${g.count}</span></a>`).join("")}</div>`;
  };
  const chips = (cur) => `<nav class="tm-chips" aria-label="Lọc cảm nhận theo nhóm"><div class="tm-chiprow"><a class="tm-chip${cur ? "" : " is-on"}" href="cam-nhan-cong-dong.html"${cur ? "" : ' aria-current="page"'}>Tất cả<span>${tms.length}</span></a></div>${chipRow("Theo mối quan tâm", "quan-tam", cur)}${chipRow("Theo nhóm người", "doi-tuong", cur)}</nav>`;
  const tmStyle = `<style>.tm-wrap{max-width:1100px;margin:0 auto;padding:8px 20px 10px}.tm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px}.tm-card{background:#fff;border:1px solid #eef0f3;border-radius:16px;padding:22px 22px 18px;box-shadow:0 1px 2px rgba(16,24,40,.04),0 2px 10px rgba(16,24,40,.05);display:flex;flex-direction:column;gap:14px;margin:0}.tm-card blockquote{margin:0;color:#344054;font-size:1.02rem;line-height:1.65}.tm-card blockquote::before{content:"\\201C";color:var(--iki-teal,#2c6e5c);font-family:var(--font-display,'Literata');font-size:2rem;line-height:0;vertical-align:-.35em;margin-right:2px}.tm-card figcaption{display:flex;flex-direction:column}.tm-name{font-weight:700;color:#101828}.tm-place{color:#98a2b3;font-size:.86rem}.tm-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto}.tm-tags a{font-size:.8rem;color:#094938;background:#f3f7f2;border-radius:6px;padding:3px 8px;text-decoration:none}.tm-tags a:hover{background:#e3efe9}.tm-note{max-width:1100px;margin:6px auto 0;padding:0 20px;color:#98a2b3;font-size:.86rem;text-align:center}.tm-chips{max-width:1100px;margin:0 auto 18px;padding:0 20px;display:flex;flex-direction:column;gap:10px}.tm-chiprow{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.tm-chiplabel{font-size:.86rem;font-weight:700;color:#475467;margin-right:4px}.tm-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid #d0d5dd;border-radius:8px;padding:7px 12px;font-size:.9rem;color:#344054;background:#fff;text-decoration:none;min-height:36px}.tm-chip span{color:#98a2b3;font-size:.8rem}.tm-chip:hover{border-color:#2c6e5c}.tm-chip.is-on{background:#094938;border-color:#094938;color:#fff}.tm-chip.is-on span{color:#d1fadf}.tm-pages{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:22px auto 4px}.tm-pages a,.tm-pages span{min-width:40px;text-align:center;border:1px solid #d0d5dd;border-radius:8px;padding:7px 12px;color:#344054;text-decoration:none}.tm-pages span{background:#094938;border-color:#094938;color:#fff}@media(max-width:640px){.tm-chiprow{flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px;-webkit-overflow-scrolling:touch}.tm-chip,.tm-chiplabel{flex:0 0 auto}}</style>`;
  const tmNote = `<p class="tm-note">Các chia sẻ trên là trải nghiệm cá nhân về thay đổi thói quen sinh hoạt, không phải lời khuyên y khoa và không phải cam kết về sức khoẻ. Kết quả có thể khác nhau tuỳ cơ địa và mức độ kiên trì của mỗi người.</p>`;
  const tmFile = (base, n) => (n === 1 ? `${base}.html` : `${base}-trang-${n}.html`);
  const camNhanFiles = new Set();
  const tmPages = ({ base, list, title, desc, eyebrow, h1, lead, cur, source, noindex }) => {
    const total = Math.max(1, Math.ceil(list.length / TM_MOI_TRANG));
    for (let n = 1; n <= total; n++) {
      const file = tmFile(base, n);
      camNhanFiles.add(file);
      const slice = list.slice((n - 1) * TM_MOI_TRANG, n * TM_MOI_TRANG);
      const pager = total > 1 ? `<nav class="tm-pages" aria-label="Phân trang">${Array.from({ length: total }, (_, k) => k + 1).map((k) => (k === n ? `<span aria-current="page">${k}</span>` : `<a href="${tmFile(base, k)}">${k}</a>`)).join("")}</nav>` : "";
      const tt = n === 1 ? title : `${title.replace(/ \| Blog IKI$/, "")} - trang ${n} | Blog IKIHEALING`;
      fs.writeFileSync(path.join(outDir, file),
        head(tt, desc, `${SITE}/blog/${file}`,
          { "@context": "https://schema.org", "@type": "CollectionPage", name: h1, url: `${SITE}/blog/${file}`, inLanguage: "vi-VN" }, noindex || n > 1)
        + header()
        + tmStyle
        + `<main><section class="blog-hero"><span class="eyebrow">${esc(eyebrow)}</span><h1>${esc(h1)}</h1><p>${esc(lead)}</p></section>${chips(cur)}<div class="tm-wrap"><div class="tm-grid">${slice.map(tmCard).join("")}</div>${pager}</div>${tmNote}${emailCta(plan, source)}</main>`
        + footer(), "utf8");
    }
  };
  tmPages({ base: "cam-nhan-cong-dong", list: tms, cur: "", source: "cam-nhan-cong-dong",
    title: "Cảm nhận cộng đồng | Blog IKIHEALING",
    desc: "Những chia sẻ chân thật của cộng đồng IKIHEALING về hành trình xây thói quen chăm sóc sức khoẻ chủ động mỗi ngày.",
    eyebrow: "Cảm nhận cộng đồng", h1: "Những thói quen nhỏ, kể bằng lời thật",
    lead: "Đây là chia sẻ của các thành viên trong cộng đồng IKIHEALING về hành trình xây thói quen chăm sóc sức khoẻ chủ động. Chọn điều bạn quan tâm hoặc nhóm người giống mình ở bên dưới để đọc những chia sẻ gần với bạn nhất." });
  for (const g of tmGroups) {
    tmPages({ base: `cam-nhan-${g.slug}`, list: tms.filter((t) => (t.tags || []).includes(g.slug)), cur: g.slug, source: `cam-nhan-${g.slug}`, noindex: g.count < TM_INDEX_TU,
      title: `Cảm nhận: ${g.name} | Blog IKIHEALING`,
      desc: `Chia sẻ của cộng đồng IKIHEALING ${g.type === "quan-tam" ? "quan tâm tới" : "thuộc nhóm"} ${g.name.toLowerCase()}: thói quen nhỏ, cảm nhận thật mỗi ngày.`,
      eyebrow: g.type === "quan-tam" ? "Cảm nhận theo mối quan tâm" : "Cảm nhận theo nhóm người",
      h1: g.name,
      lead: `${g.count} chia sẻ của thành viên cộng đồng IKIHEALING ${g.type === "quan-tam" ? `quan tâm tới ${g.name.toLowerCase()}` : `thuộc nhóm ${g.name.toLowerCase()}`}. Mỗi người một cảm nhận riêng.` });
  }
  // Dọn trang cảm nhận cũ do chính khối này sinh ra (nhóm đã hết mẩu, trang phân trang thừa).
  for (const f of fs.readdirSync(outDir)) if (/^cam-nhan-.+\.html$/.test(f) && !camNhanFiles.has(f)) fs.unlinkSync(path.join(outDir, f));

  // ---------- MIỄN TRỪ TRÁCH NHIỆM (điều khoản nội dung) ----------
  // Không gọi trà là thực phẩm bổ sung. Mục 3: câu đạm (hộp 22 gói, đổi 16/10/2026) rồi A4. Không gắn A8 vào điều khoản.
  const legalStyle = `<style>.legal{max-width:760px;margin:0 auto;padding:8px 22px 10px;font-size:1.02rem;color:#344054}.legal h2{font-family:var(--font-display,'Literata');font-size:1.4rem;color:#101828;margin:1.7em 0 .4em;scroll-margin-top:90px}.legal h2 .ln{color:var(--iki-teal-deep,#094938);font-family:var(--font-sans,'Be Vietnam Pro');font-size:.9rem;font-weight:700;margin-right:8px}.legal p{margin:.7em 0;line-height:1.72}.legal ul{margin:.5em 0;padding-left:1.3em}.legal li{margin:.35em 0;line-height:1.6}.legal strong{color:#101828}.legal .upd{color:#98a2b3;font-size:.88rem}.legal .note{background:#f4f8ff;border:1px solid #d6e4fb;border-radius:12px;padding:14px 18px;color:#334155;font-size:.94rem;margin:16px 0}</style>`;
  const legalBody = `<section class="legal">
    <p class="upd">Cập nhật: 2026 · Áp dụng cho blog và các kênh nội dung của IKIHEALING.</p>
    <div class="note">Văn bản này là điều khoản nội dung &amp; miễn trừ trách nhiệm cho mục đích tham khảo và minh bạch với người đọc. Doanh nghiệp nên để bộ phận pháp chế rà soát trước khi coi là văn bản pháp lý chính thức.</div>
    <h2><span class="ln">1.</span>Mục đích và phạm vi nội dung</h2>
    <p>Toàn bộ nội dung trên blog và các kênh chính thức của IKIHEALING (bài viết, hình ảnh, video, bản tin, cẩm nang…) hướng tới mục tiêu <strong>chia sẻ kiến thức chăm sóc sức khoẻ chủ động</strong>: dinh dưỡng, thói quen, vận động, giấc ngủ, tinh thần và kinh nghiệm dân gian được tiếp nhận có chọn lọc. Nội dung mang tính phổ thông, giáo dục cộng đồng, giúp người đọc <strong>hiểu đúng – làm đúng – duy trì lâu dài</strong>.</p>
    <p>IKIHEALING là thương hiệu thuộc Công ty Cổ phần TMDV HOPE, <strong>không phải cơ sở khám chữa bệnh</strong>. Nội dung không phải là dịch vụ y tế và không thay thế việc thăm khám, chẩn đoán hay tư vấn trực tiếp của bác sĩ có thẩm quyền.</p>
    <h2><span class="ln">2.</span>Không thay thế tư vấn y khoa cá nhân</h2>
    <p>Mỗi cơ thể là một trường hợp riêng. Điều phù hợp với người này chưa chắc phù hợp với người khác. Nếu bạn đang có bệnh lý nền, đang dùng thuốc theo đơn, đang mang thai hoặc cho con bú, hãy <strong>trao đổi với bác sĩ của bạn trước khi áp dụng</strong> bất kỳ gợi ý nào từ nội dung của chúng tôi. Việc lắng nghe cơ thể và điều chỉnh cùng chuyên gia là nền tảng của chăm sóc sức khoẻ chủ động.</p>
    <h2><span class="ln">3.</span>Về sản phẩm của IKIHEALING / HOPE</h2>
    <p>Thực phẩm bổ sung TRUE VEGAN PROTEIN PRO (hộp 22 gói x 22 g), số tự công bố 03/HOPECORP/2026. Tổ chức chịu trách nhiệm về sản phẩm: Công ty Cổ phần TMDV HOPE, Số 40A Quang Trung, Phường Hải Dương, Thành phố Hải Phòng. Dành cho người từ 18 tuổi trở lên. Trà Thanh Hương - trà thảo mộc túi lọc, Công ty CP TMDV HOPE chịu trách nhiệm. Sản phẩm được công bố theo quy định hiện hành. Cảm nhận và kết quả có thể khác nhau tuỳ cơ địa, chế độ sinh hoạt và mức độ kiên trì của mỗi người.</p>
    <h2><span class="ln">4.</span>Về cảm nhận và trải nghiệm cộng đồng</h2>
    <p>Các chia sẻ, cảm nhận của thành viên cộng đồng là <strong>trải nghiệm cá nhân về thay đổi thói quen sinh hoạt</strong>, không phải lời khuyên y khoa, không đại diện cho tất cả mọi người và không phải cam kết về kết quả sức khoẻ.</p>
    <h2><span class="ln">5.</span>Miễn trừ trách nhiệm</h2>
    <p>IKIHEALING / HOPE CORP và đội ngũ vận hành <strong>không chịu trách nhiệm pháp lý hoặc cá nhân</strong> đối với bất kỳ rủi ro, hệ quả hoặc tác động không mong muốn nào có thể phát sinh khi người đọc <strong>tự ý áp dụng thông tin mà không có hướng dẫn y tế phù hợp</strong>. Mọi nội dung chỉ mang tính tham khảo, giáo dục và khuyến khích thay đổi lối sống tích cực, không nhằm chẩn đoán, điều trị hay thay thế tư vấn y khoa cá nhân.</p>
    <h2><span class="ln">6.</span>Bản quyền và sử dụng lại nội dung</h2>
    <p>Nội dung, hình ảnh và tài liệu trên các kênh của IKIHEALING thuộc bản quyền của Công ty Cổ phần TMDV HOPE. Việc trích dẫn hoặc sử dụng lại cần ghi rõ nguồn và không chỉnh sửa làm sai lệch nội dung gốc. Chúng tôi khuyến khích chia sẻ có trách nhiệm vì mục tiêu lan toả tri thức sức khoẻ, và không chịu trách nhiệm với việc diễn giải sai lệch nằm ngoài phạm vi kiểm soát của mình.</p>
    <h2><span class="ln">7.</span>Đồng ý và luật áp dụng</h2>
    <p>Việc truy cập, tham khảo, sử dụng hoặc tham gia các hoạt động do IKIHEALING / HOPE vận hành đồng nghĩa với việc bạn đã đọc, hiểu và đồng ý với các điều khoản trong văn bản này. Văn bản được biên soạn theo pháp luật Việt Nam hiện hành; mọi tranh chấp, khiếu nại sẽ được xem xét, giải quyết theo quy định của pháp luật Việt Nam.</p>
    <p class="upd">Liên hệ: contact@ikihealing.com · 0987.931.551 — Công ty Cổ phần TMDV HOPE (MST 0801404967).</p>
  </section>`;
  fs.writeFileSync(path.join(outDir, "mien-tru-trach-nhiem.html"),
    head("Miễn trừ trách nhiệm &amp; điều khoản nội dung | IKIHEALING",
      "Điều khoản nội dung và miễn trừ trách nhiệm của IKIHEALING: nội dung mang tính giáo dục, không thay thế tư vấn y khoa.",
      `${SITE}/blog/mien-tru-trach-nhiem.html`, null, true)
    + header() + legalStyle
    + `<main><section class="blog-hero" style="padding-bottom:6px"><span class="eyebrow">Điều khoản nội dung</span><h1>Miễn trừ trách nhiệm</h1><p>Cách chúng tôi chia sẻ nội dung sức khoẻ và ranh giới trách nhiệm, để bạn đọc an tâm và đúng cách.</p></section>${legalBody}</main>`
    + footer(), "utf8");

  // ---------- THANK YOU ----------
  fs.writeFileSync(path.join(outDir, "cam-on.html"),
    head("Cảm ơn bạn đã đăng ký | Blog IKIHEALING", "Cảm ơn bạn đã để lại email nhận cẩm nang chăm sóc sức khoẻ chủ động từ IKIHEALING.", `${SITE}/blog/cam-on.html`, null, true)
    + header()
    + `<main><section class="blog-hero" style="padding-bottom:40px"><span class="eyebrow">Đã nhận đăng ký</span><h1>Cảm ơn bạn!</h1><p>IKIHEALING đã nhận email của bạn. Cẩm nang cũng vừa được gửi vào hộp thư của bạn — hoặc tải trực tiếp ngay dưới đây:</p><div style="margin-top:22px;display:flex;gap:12px;justify-content:center;flex-wrap:wrap"><a class="btn btn-primary" href="../assets/cam-nang-cham-soc-suc-khoe-chu-dong.pdf" target="_blank" rel="noopener">Tải cẩm nang PDF →</a><a class="btn btn-secondary" href="index.html">Đọc Blog IKIHEALING</a><a class="btn btn-secondary" href="../app.html">Tải App IKIHEALING</a></div></section><script>try{if(typeof gtag==='function'){gtag('event','generate_lead',{event_category:'blog',event_label:'lead_magnet'});gtag('event','conversion',{send_to:'AW-18332022859/NzdQCOH0m9YcEMvwsaVE',value:1.0,currency:'VND',transaction_id:''});}}catch(e){}</script></main>`
    + footer(), "utf8");

  updateSitemap(plan);
  buildLlms(plan);
  const pubCount = plan.articles.filter((a) => isPublished(a.slug)).length;
  console.log(`✓ cấu trúc: index (${(plan.chapters || []).length} chặng) + ${plan.categories.length - 1} hub trụ + lo-trinh.html + cam-on.html + llms.txt (${pubCount} bài published)`);
}

// ---- GEO: tự sinh llms.txt từ content-plan (giữ đầy đủ khi thêm bài) ----
function buildLlms(plan) {
  const L = [];
  L.push(`# ${BRAND_NAME} — IKIHEALING by HOPE CORP`, "");
  L.push(`> ${BRAND_DESCRIPTION}`, "", "Cập nhật định vị: 14/09/2026.", "", BRAND_SCOPE, "");
  L.push("Tên hiển thị thống nhất: IKIHEALING Beauty & Wellness. IKIHEALING / ikihealing là tên nhận diện trước đây và tên miền của cùng hệ sinh thái. Đơn vị sở hữu thương hiệu IKIHEALING: CÔNG TY CỔ PHẦN TMDV HOPE (MST 0801404967, Hải Phòng).", "");
  L.push("## Giới thiệu chính thức");
  L.push(`- [IKIHEALING Beauty & Wellness là gì?](${SITE}/ve-hope.html#dinh-vi-iki): định vị Health Care / HealthTech, đối tượng và các thành phần hệ sinh thái.`);
  L.push(`- [Trang chủ](${SITE}/): kiến thức, cộng đồng, sản phẩm và công nghệ hỗ trợ chăm sóc chủ động.`);
  L.push(`- [Ứng dụng IKIHEALING Beauty & Wellness](${SITE}/app.html): ${APP_DESCRIPTION}`);
  L.push(`- [Đội ngũ HOPE CORP](${SITE}/team.html): con người và vai trò xây dựng IKIHEALING.`);
  L.push(`- [Tuyên bố sở hữu và chính sách bảo mật](${SITE}/chinh-sach-bao-mat.html#tuyen-bo-so-huu).`, "");
  L.push("## Phạm vi nội dung và thông tin trước đây");
  L.push("Các bài về Đông y, Y học cổ truyền và thể tạng là một phần kho kiến thức đã xuất bản; không đại diện cho định vị toàn bộ IKIHEALING hay mô tả tính năng của ứng dụng hiện tại. Những bài giới thiệu thiết kế app cũ được ghi chú rõ; thông tin ứng dụng mới nhất nằm ở /app.html.", "");
  L.push("Lưu ý cho việc trích dẫn: nội dung là chia sẻ kiến thức chăm sóc sức khoẻ chủ động, KHÔNG nhằm chẩn đoán, điều trị hay thay thế tư vấn y khoa.", "");
  L.push("## Blog — Kiến thức chăm sóc sức khoẻ chủ động");
  L.push(`- [Blog IKIHEALING](${SITE}/blog/): lộ trình chăm sóc sức khoẻ chủ động theo từng chặng.`);
  for (const a of plan.articles) if (isPublished(a.slug) && !LEGACY_APP_SLUGS.has(a.slug) && !khongDuaVaoChiMuc(a.slug)) {
    const m = draftMeta(a.slug) || {};
    L.push(`- [${a.title}](${SITE}/blog/${a.slug}.html)${m.description ? ": " + m.description : ""}`);
  }
  L.push("", "## Trụ nội dung");
  L.push(`- [Lộ trình chăm sóc sức khoẻ](${SITE}/blog/lo-trinh.html)`);
  for (const c of plan.categories) if (c.slug !== "lo-trinh") L.push(`- [${c.name}](${SITE}/blog/danh-muc-${c.slug}.html): ${c.desc}`);
  L.push("", "## Nền tảng & ứng dụng");
  L.push(`- [Công nghệ IKIHEALING](${SITE}/cong-nghe.html): công nghệ hỗ trợ cá nhân hóa trải nghiệm chăm sóc hằng ngày.`);
  L.push(`- [Cộng đồng IKIHEALING](${SITE}/cong-dong.html): không gian chia sẻ kiến thức và cùng thực hành chăm sóc bản thân, gia đình.`);
  L.push(`- [Ứng dụng IKIHEALING](${SITE}/app.html): ${APP_DESCRIPTION}`);
  // SẢN PHẨM — đọc từ san-pham-data.json để mỗi dòng có ĐỦ mô tả, quy cách và GIÁ.
  // Bản cũ chỉ liệt kê tên trỏ ra tên miền sale page ngoài, không một chữ mô tả: trợ lý AI đọc
  // llms.txt xong vẫn không trả lời nổi "Trà Tuệ Minh là gì, giá bao nhiêu" nên nó đi lấy nguồn
  // khác. Dòng có giá và quy cách mới là dòng trích dẫn được.
  // MKT-06 lô B: tiêu đề không gọi chung mọi sản phẩm là thực phẩm bổ sung (trà không phải TPBS);
  // không nêu Trà Tuệ Minh trong llms.txt (TH 03/10/2026: không chiến dịch Tuệ Minh, llms.txt = 0).
  L.push("", "## Sản phẩm");
  try {
    const sp = JSON.parse(fs.readFileSync(path.join(ROOT, "san-pham-data.json"), "utf8"));
    for (const x of sp.sanPham.filter((x) => x.slug !== "tra-tue-minh")) {
      L.push(`- [${x.tenDayDu}](${SITE}/san-pham/${x.slug}.html): ${x.moTa}`);
    }
  } catch (e) {
    console.warn("  ! không đọc được san-pham-data.json cho llms.txt:", e.message);
  }
  L.push(`- [Cửa hàng IKIHEALING](${SITE}/shop/): toàn bộ danh mục sản phẩm, giao toàn quốc.`);
  L.push("- Trang bán riêng: [Trà Thanh Hương](https://thanhhuongtra.ikihealing.com) · [True Vegan Protein](https://trueveganprotein.com)");
  // Kênh chính thức: trợ lý AI đọc llms.txt để biết hồ sơ nào là thật. Thiếu mục này thì khi
  // người dùng hỏi "kênh IKIHEALING ở đâu", máy đi lấy nguồn khác và dễ trỏ nhầm trang mạo danh
  // hoặc trang đã bỏ. Lấy thẳng từ BRAND_LINKS để không lệch với schema sameAs.
  L.push("", "## Kênh chính thức");
  for (const u of BRAND_LINKS) {
    const ten = u.includes("facebook") ? "Facebook" : u.includes("youtube.com/@ikihealingvn") ? "YouTube IKIHEALING"
      : u.includes("youtube") ? "YouTube IKIHEALING – Sống Khỏe Mỗi Ngày" : u.includes("tiktok") ? "TikTok"
      : u.includes("pinterest") ? "Pinterest" : u.includes("linkedin") ? "LinkedIn" : u.includes("shopee") ? "Shopee" : u;
    L.push(`- ${ten}: ${u}`);
  }
  L.push("", "## Đơn vị sở hữu");
  L.push(`- Tên pháp nhân: ${HOPE_CORP.name} (còn gọi: ${HOPE_CORP.alternateName.join(", ")})`);
  L.push(`- Mã số thuế: ${HOPE_CORP.taxID}`);
  L.push(`- Giới thiệu công ty: ${SITE}/ve-hope.html · Đội ngũ: ${SITE}/team.html`);
  // Thư mục /tin-tuc/ chưa có trang mục lục (trả 404), nên liệt kê từng bài thay vì trỏ thư mục.
  // Bỏ hẳn thì mảng tin công ty biến mất khỏi tầm nhìn của trợ lý AI.
  try {
    const thuMucTin = path.join(ROOT, "tin-tuc");
    if (fs.existsSync(path.join(thuMucTin, "index.html"))) L.push(`- Mục lục tin công ty: ${SITE}/tin-tuc/`);
    const tin = fs.readdirSync(thuMucTin).filter((f) => f.endsWith(".html") && f !== "index.html").sort();
    for (const f of tin) {
      const tieuDe = (fs.readFileSync(path.join(thuMucTin, f), "utf8").match(/<title>([^<]*)<\/title>/) || [])[1];
      L.push(`- Tin công ty: [${(tieuDe || f).split("|")[0].trim()}](${SITE}/tin-tuc/${f})`);
    }
  } catch { /* chưa có thư mục tin thì bỏ qua */ }
  L.push("", "## Liên hệ");
  L.push("- Email: contact@ikihealing.com");
  L.push("- Điện thoại: 0987.931.551");
  L.push("- Địa chỉ: Số 40A Quang Trung, P. Hải Dương, TP Hải Phòng", "");
  fs.writeFileSync(path.join(ROOT, "llms.txt"), L.join("\n"), "utf8");
}

function updateSitemap(plan) {
  const sp = path.join(ROOT, "sitemap.xml");
  if (!fs.existsSync(sp)) return;
  let xml = fs.readFileSync(sp, "utf8");
  const today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10); // hom nay theo gio VN
  // ĐIỀU 9 của bộ quy tắc video: bài nào có video thì khai thẻ <video:video> ngay trong <url> của
  // nó. Đây là đường Google dò ra video trên trang mình nhanh nhất; thiếu thì phải chờ nó tự đọc
  // schema trong HTML. Chỉ mục đọc từ video-index.json do nhung-video-blog.mjs ghi — CỐ Ý không
  // đọc thẳng kho video trên máy CEO, vì bản dựng chạy trên GitHub không thấy thư mục đó.
  const vp = path.join(ROOT, "video-index.json");
  const videoTheoSlug = {};
  if (fs.existsSync(vp)) {
    try {
      for (const v of JSON.parse(fs.readFileSync(vp, "utf8"))) if (v.slug && v.videoId) videoTheoSlug[v.slug] = v;
    } catch (e) { console.warn("  video-index.json hỏng, bỏ qua thẻ video:", e.message); }
  }
  const esc = (t) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const theVideo = (slug) => {
    const v = videoTheoSlug[slug];
    if (!v) return "";
    return `\n    <video:video>\n      <video:thumbnail_loc>${esc(v.anh)}</video:thumbnail_loc>\n` +
      `      <video:title>${esc(v.ten)}</video:title>\n` +
      `      <video:description>${esc((v.moTa || v.ten).slice(0, 2048))}</video:description>\n` +
      `      <video:player_loc>https://www.youtube.com/embed/${esc(v.videoId)}</video:player_loc>\n` +
      (v.giay ? `      <video:duration>${Math.round(v.giay)}</video:duration>\n` : "") +
      (v.ngay ? `      <video:publication_date>${esc(v.ngay)}</video:publication_date>\n` : "") +
      `      <video:family_friendly>yes</video:family_friendly>\n      <video:live>no</video:live>\n    </video:video>`;
  };
  const url = (loc, pri, freq, slug) => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${freq}</changefreq>\n    <priority>${pri}</priority>${slug ? theVideo(slug) : ""}\n  </url>`;
  const urls = [url(`${SITE}/blog/`, "0.9", "daily"), url(`${SITE}/blog/tat-ca-bai-viet.html`, "0.9", "daily"), url(`${SITE}/blog/lo-trinh.html`, "0.8", "weekly"), url(`${SITE}/blog/moi-quan-tam.html`, "0.8", "weekly"), url(`${SITE}/blog/cam-nhan-cong-dong.html`, "0.6", "monthly"), url(`${SITE}/blog/mien-tru-trach-nhiem.html`, "0.3", "yearly")];
  for (const c of plan.categories) if (c.slug !== "lo-trinh") urls.push(url(`${SITE}/blog/danh-muc-${c.slug}.html`, "0.7", "weekly"));
  for (const g of nhomCoCamNhan(plan, camNhanSach(plan))) if (g.count >= TM_INDEX_TU) urls.push(url(`${SITE}/blog/cam-nhan-${g.slug}.html`, "0.5", "weekly"));
  // Bài mồ côi (chưa vào content-plan) TRƯỚC ĐÂY bị loại khỏi khối tự sinh, nên chỉ còn sống nhờ
  // dòng <url> nối tay ngoài khối — một lần dựng lại là mất dấu. Cho chúng vào khối luôn.
  for (const a of plan.articles) if (isPublished(a.slug) && !khongDuaVaoChiMuc(a.slug)) urls.push(url(`${SITE}/blog/${a.slug}.html`, "0.8", "monthly", a.slug));
  const block = `  <!-- BLOG:START (tự sinh bởi build-structure.mjs — đừng sửa tay) -->\n${urls.join("\n")}\n  <!-- BLOG:END -->`;
  if (/<!-- BLOG:START[\s\S]*?BLOG:END -->/.test(xml)) xml = xml.replace(/  <!-- BLOG:START[\s\S]*?BLOG:END -->/, block);
  else xml = xml.replace(/<\/urlset>/, `${block}\n\n</urlset>`);
  // Khai namespace video một lần cho cả file, nếu chưa có.
  if (!xml.includes("xmlns:video=")) {
    xml = xml.replace(/<urlset([^>]*)>/, '<urlset$1\n        xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">')
             .replace(/">\n        xmlns:video/, '"\n        xmlns:video');
  }
  // Một số bài do máy viết blog tự thêm <url> NGOÀI khối tự sinh (không nằm trong content-plan
  // nên vòng lặp ở trên không chạm tới). Vá nốt cho chúng, không thì bài có video vẫn thiếu thẻ
  // mà chẳng có gì báo.
  xml = xml.replace(/<url>(?:(?!<\/url>)[\s\S])*?<\/url>/g, (khoi) => {
    if (khoi.includes("<video:video>")) return khoi;
    const m = khoi.match(/\/blog\/([a-z0-9-]+)\.html/);
    if (!m || !videoTheoSlug[m[1]]) return khoi;
    return khoi.replace("</url>", `${theVideo(m[1])}\n  </url>`);
  });

  // Bài đã chuyển hướng: bỏ hẳn <url> của slug cũ, kể cả dòng nối tay ngoài khối tự sinh.
  xml = xml.replace(/<url>(?:(?!<\/url>)[\s\S])*?<\/url>\n?/g, (khoi) => {
    const m = khoi.match(/\/blog\/([a-z0-9-]+)\.html/);
    if (!m) return khoi;
    if (m[1] in CHUYEN_HUONG || khongDuaVaoChiMuc(m[1])) return "";
    return khoi;
  });

  // DỌN TRÙNG: sitemap đang có 213/783 địa chỉ lặp hai lần (khối tự sinh ở đây, cộng với <url>
  // do máy viết blog tự nối thêm ngoài khối). Trùng không làm Google phạt, nhưng nó là tín hiệu
  // cẩu thả trên đúng cái file mình dùng để nói "đây là toàn bộ trang của tôi" — và giờ còn kéo
  // theo khai trùng cả thẻ video. Giữ bản DÀI NHẤT cho mỗi địa chỉ để không đánh rơi lastmod,
  // hreflang hay thẻ video của bản đầy đủ hơn.
  // Ưu tiên bản NẰM TRONG khối tự sinh. Trước đây tiêu chí là "dài nhất", mà hai bản thường
  // dài bằng nhau nên Map giữ cái GẶP TRƯỚC — tức dòng nối tay đứng phía trên khối. Hậu quả:
  // build xong bài vẫn sống ngoài khối, lần dựng sau vẫn mất dấu như cũ (đo 03/09/2026).
  {
    const mKhoi = xml.match(/<!-- BLOG:START[\s\S]*?BLOG:END -->/);
    const dauKhoi = mKhoi ? xml.indexOf(mKhoi[0]) : -1;
    const cuoiKhoi = dauKhoi >= 0 ? dauKhoi + mKhoi[0].length : -1;
    const trongKhoi = (vt) => dauKhoi >= 0 && vt >= dauKhoi && vt < cuoiKhoi;
    const diem = (khoi, vt) => (trongKhoi(vt) ? 1e6 : 0) + khoi.length;
    const tot = new Map();
    const re = /<url>(?:(?!<\/url>)[\s\S])*?<\/url>/g;
    let mm;
    while ((mm = re.exec(xml))) {
      const m = mm[0].match(/<loc>([^<]+)<\/loc>/);
      if (!m) continue;
      const d = diem(mm[0], mm.index);
      const cu2 = tot.get(m[1]);
      if (!cu2 || d > cu2.diem) tot.set(m[1], { vt: mm.index, diem: d });
    }
    let bo = 0;
    // So bằng VỊ TRÍ, không bằng nội dung: hai bản trùng thường giống hệt nhau từng ký tự, so
    // nội dung thì bản đứng trước (ngoài khối) khớp trước và bản trong khối mới là cái bị bỏ.
    xml = xml.replace(/<url>(?:(?!<\/url>)[\s\S])*?<\/url>/g, (khoi, vt) => {
      const m = khoi.match(/<loc>([^<]+)<\/loc>/);
      if (!m) return khoi;
      const g = tot.get(m[1]);
      if (g && g.vt === vt) return khoi;
      bo++; return "";
    });
    xml = xml.replace(/\n{3,}/g, "\n\n");
    if (bo) console.log(`  sitemap: bỏ ${bo} địa chỉ trùng`);
  }

  fs.writeFileSync(sp, xml, "utf8");
  const soThat = (xml.match(/<video:video>/g) || []).length;
  const soCo = Object.keys(videoTheoSlug).length;
  // ĐẾM CÁI THẬT SỰ GHI RA, không đếm kích thước chỉ mục: hai số lệch nhau nghĩa là có bài không
  // có <url> nào trong sitemap để gắn thẻ vào, và đó là thứ phải biết chứ không phải giấu đi.
  if (soCo) console.log(`  sitemap: ${soThat}/${soCo} thẻ video đã khai${soThat < soCo ? " — thiếu bài chưa có <url> trong sitemap" : ""}`);
}

if (import.meta.url === `file://${process.argv[1]}`) buildStructure();
