#!/usr/bin/env node
// Sinh trang mục lục /tin-tuc/ từ chính các bài tin đã xuất bản.
//
// Vì sao cần: hai bài tin công ty trước nay không có trang mục lục, không nằm trong menu cũng
// không nằm ở chân trang — chỉ vào được qua sitemap. Tin về Claude Startups và TECHFEST là
// chứng cứ bên thứ ba mạnh nhất đang có, để mồ côi thì cả người lẫn máy tìm đều không thấy.
//
// Trang này KHÔNG tự viết chữ mới: tiêu đề, mô tả, ngày và ảnh đều lấy nguyên từ bài.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const THU_MUC = path.join(ROOT, "tin-tuc");
const SITE = "https://ikihealing.com";
const esc = (s) => String(s ?? "").replace(/&(?![a-zA-Z#0-9]+;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const lay = (t, re) => (t.match(re) || [])[1] || "";

// --- đọc các bài tin ---
const bai = [];
for (const ten of fs.readdirSync(THU_MUC).filter((f) => f.endsWith(".html") && f !== "index.html")) {
  const t = fs.readFileSync(path.join(THU_MUC, ten), "utf8");
  if (/<meta\s+name="robots"[^>]*noindex/i.test(t)) continue;
  const eyebrow = lay(t, /<span class="eyebrow"[^>]*>([^<]*)<\/span>/);
  bai.push({
    file: ten,
    tieuDe: lay(t, /<title>([^<]*)<\/title>/),
    moTa: lay(t, /<meta name="description" content="([^"]*)"/),
    ngay: lay(t, /"datePublished"\s*:\s*"([^"]*)"/),
    anh: lay(t, /<meta property="og:image" content="([^"]*)"/),
    anhAlt: lay(t, /<figure class="leadimg"><img src="[^"]*" alt="([^"]*)"/),
    nhan: (eyebrow.split("·")[0] || "TIN HOẠT ĐỘNG").trim(),
  });
}
if (!bai.length) { console.log("Không có bài tin nào — bỏ qua."); process.exit(0); }
bai.sort((a, b) => (b.ngay || "").localeCompare(a.ngay || ""));

// --- mượn đầu trang và chân trang của bài mới nhất để giao diện khớp tuyệt đối ---
const goc = fs.readFileSync(path.join(THU_MUC, bai[0].file), "utf8");
const dauTrang = goc.slice(goc.indexOf('<header class="sitehead"'), goc.indexOf('<main id="main"'))
  // bộ chọn ngôn ngữ của bài trỏ về chính bài đó; ở trang mục lục phải trỏ về mục lục
  .replace(/href="\/tin-tuc\/[^"]+"/g, 'href="/tin-tuc/"');
// Bộ nền của chân trang (footer.css) được chèn ngay TRƯỚC thẻ footer, nên phải lấy từ đó —
// cắt đúng tại <footer> là chân trang mất kiểu.
const viTriFooter = (() => {
  const f = goc.indexOf('<footer id="footer"');
  const css = goc.lastIndexOf('<link rel="stylesheet" href="/assets/footer-', f);
  return css === -1 ? f : css;
})();
const chanTrang = goc.slice(viTriFooter);
// Giữ NGUYÊN phần <head> của bài — ở đó có bộ phông, site.css, footer.css, cờ đồng ý cookie và
// GTM, tất cả đều nằm SAU thẻ title. Cắt tại title là mất sạch, nên thay vì cắt thì gỡ đúng
// những thẻ riêng của một bài rồi chèn thẻ của trang mục lục vào chỗ đó.
let theDau = goc.slice(0, goc.indexOf("</head>"));
theDau = theDau
  .replace(/<title>[\s\S]*?<\/title>/g, "")
  .replace(/<meta\s+name="description"[^>]*>/g, "")
  .replace(/<link\s+rel="canonical"[^>]*>/g, "")
  .replace(/<meta\s+(?:property|name)="(?:og|twitter|article):[^"]*"[^>]*>/g, "")
  .replace(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/g, "")
  .replace(/<link\s+[^>]*rel="alternate"[^>]*>/g, "");

const ngayVN = (d) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("/") : d);

const theBai = bai.map((b) => `<a class="ni-card" href="/tin-tuc/${b.file}">
${b.anh ? `<div class="ni-anh"><img src="${esc(b.anh.replace(SITE, ""))}" alt="${esc(b.anhAlt)}" loading="lazy" width="1600" height="1004"></div>` : ""}
<div class="ni-noi"><span class="ni-nhan">${esc(b.nhan)} · ${esc(ngayVN(b.ngay))}</span><h2>${esc(b.tieuDe)}</h2><p>${esc(b.moTa)}</p><span class="ni-doc">Đọc tin <span aria-hidden="true">&rarr;</span></span></div>
</a>`).join("\n");

const schema = [
  { "@context": "https://schema.org", "@type": "CollectionPage", "@id": `${SITE}/tin-tuc/#trang`,
    name: "Tin IKIHEALING by HOPE CORP", url: `${SITE}/tin-tuc/`, inLanguage: "vi",
    isPartOf: { "@id": `${SITE}/#website` }, publisher: { "@id": `${SITE}/#organization` },
    mainEntity: { "@type": "ItemList", numberOfItems: bai.length,
      itemListElement: bai.map((b, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/tin-tuc/${b.file}`, name: b.tieuDe })) } },
  { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Trang chủ", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: "Tin tức", item: `${SITE}/tin-tuc/` }] },
];

const moTaTrang = "Tin hoạt động của IKIHEALING by HOPE CORP: chương trình, giải thưởng và các mốc của công ty.";
const html = `${theDau}<title>Tin IKIHEALING by HOPE CORP</title>
<meta name="description" content="${esc(moTaTrang)}">
<link rel="canonical" href="${SITE}/tin-tuc/">
<meta property="og:title" content="Tin IKIHEALING by HOPE CORP">
<meta property="og:description" content="${esc(moTaTrang)}">
<meta property="og:url" content="${SITE}/tin-tuc/">
<meta property="og:type" content="website">
${bai[0].anh ? `<meta property="og:image" content="${esc(bai[0].anh)}">` : ""}
${schema.map((s) => `<script type="application/ld+json">\n${JSON.stringify(s, null, 2)}\n</script>`).join("\n")}
<style>
.newsidx{background:#fff;color:var(--ink)}
.newsidx .wrap{max-width:980px}
.newsidx .ni-head{padding:64px 0 28px;border-bottom:1px solid var(--line)}
.newsidx .ni-head h1{font-size:44px;line-height:1.15;letter-spacing:-.5px;margin:0 0 14px;color:var(--plum)}
.newsidx .ni-head p{color:var(--muted);font-size:17px;max-width:62ch;margin:0}
.newsidx .ni-list{display:grid;gap:22px;padding:34px 0 72px}
.newsidx .ni-card{display:grid;grid-template-columns:300px 1fr;gap:22px;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#fff;text-decoration:none;color:inherit;transition:border-color .18s ease}
.newsidx .ni-card:hover{border-color:var(--plum)}
.newsidx .ni-anh{background:var(--line)}
.newsidx .ni-anh img{display:block;width:100%;height:100%;min-height:190px;object-fit:cover}
.newsidx .ni-noi{padding:22px 24px 22px 0;display:flex;flex-direction:column;gap:9px}
.newsidx .ni-nhan{color:var(--rose);font-size:13px;letter-spacing:.06em;text-transform:uppercase}
.newsidx .ni-noi h2{font-size:23px;line-height:1.3;margin:0;color:var(--plum)}
.newsidx .ni-noi p{margin:0;color:var(--muted);font-size:15px;line-height:1.65}
.newsidx .ni-doc{margin-top:auto;color:var(--plum);font-size:15px}
@media(max-width:760px){.newsidx .ni-card{grid-template-columns:1fr}.newsidx .ni-noi{padding:20px}.newsidx .ni-head h1{font-size:32px}.newsidx .ni-anh img{min-height:0;aspect-ratio:16/10}}
</style>
</head><body>
${dauTrang}<main id="main"><div class="newsidx"><div class="wrap">
<div class="ni-head"><h1>Tin IKIHEALING by HOPE CORP</h1><p>${esc(moTaTrang)}</p></div>
<div class="ni-list">
${theBai}
</div>
</div></div></main>
${chanTrang}`;

fs.writeFileSync(path.join(THU_MUC, "index.html"), html);

// Khai /tin-tuc/ vào sitemap. sitemap-trang-tinh.mjs chỉ quét trang .html ở thư mục gốc nên
// không thấy trang mục lục này; không khai thì trang vừa dựng vẫn khuất với máy tìm kiếm.
const duongSitemap = path.join(ROOT, "sitemap.xml");
if (fs.existsSync(duongSitemap)) {
  let xml = fs.readFileSync(duongSitemap, "utf8");
  const loc = `${SITE}/tin-tuc/`;
  const moi = `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${bai[0].ngay}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>\n`;
  const daCo = new RegExp(`<url>(?:(?!</url>)[\\s\\S])*?<loc>${loc}</loc>(?:(?!</url>)[\\s\\S])*?</url>\\s*`);
  xml = daCo.test(xml) ? xml.replace(daCo, moi.trimStart()) : xml.replace("</urlset>", moi + "</urlset>");
  fs.writeFileSync(duongSitemap, xml);
}
console.log(`Trang mục lục tin: ${bai.length} bài — tin-tuc/index.html, đã khai vào sitemap.`);
