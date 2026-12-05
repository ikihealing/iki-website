#!/usr/bin/env node
// Vá liên kết gãy sinh ra khi dịch bài: bản EN/JA giữ nguyên liên kết sang bài khác, nhưng bài
// đích chưa có bản dịch nên trỏ vào hư không. Để nguyên là 404 — mất người đọc và mất cả tín
// hiệu liên kết nội bộ mà Google dùng để hiểu site.
//
// Cách vá: trỏ sang bản tiếng Việt của chính bài đó, kèm hreflang="vi" để người đọc và máy đều
// biết liên kết dẫn sang ngôn ngữ khác. Không gỡ thẻ <a>: khi bản dịch xuất hiện, máy dịch ghi
// đè file và liên kết tự trở lại đúng ngôn ngữ.
// Thẻ hreflang trỏ bản dịch chưa tồn tại thì gỡ hẳn — Google gặp hreflang 404 có thể bỏ qua cả
// cụm đa ngữ của bài đó.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHI_XEM = !process.argv.includes("--ghi");
const coFile = (p) => fs.existsSync(p) || fs.existsSync(path.join(p, "index.html"));

let suaLink = 0, goHreflang = 0, soFile = 0;
for (const khu of ["en/blog", "ja/blog"]) {
  const thuMuc = path.join(ROOT, khu);
  if (!fs.existsSync(thuMuc)) continue;
  for (const ten of fs.readdirSync(thuMuc).filter((f) => f.endsWith(".html"))) {
    const duong = path.join(thuMuc, ten);
    const truoc = fs.readFileSync(duong, "utf8");
    let html = truoc;

    // 1) Gỡ thẻ hreflang trỏ trang không tồn tại.
    html = html.replace(/<link\b[^>]*>/g, (the) => {
      if (!/rel=["']alternate["']/.test(the) || !/hreflang=/.test(the)) return the;
      const href = the.match(/href="([^"]+)"/)?.[1];
      if (!href) return the;
      const duongDan = href.replace(/^https?:\/\/ikihealing\.com/, "");
      if (!duongDan.startsWith("/")) return the;
      if (coFile(path.join(ROOT, duongDan.replace(/^\//, "")))) return the;
      goHreflang++;
      return "";
    });

    // 2) Liên kết tương đối trỏ bài cùng thư mục chưa dịch -> bản tiếng Việt.
    html = html.replace(/href="([^"#?:/][^"#?:]*\.html)"/g, (tatCa, dich) => {
      if (coFile(path.join(thuMuc, dich))) return tatCa;
      if (!coFile(path.join(ROOT, "blog", dich))) return tatCa; // bản Việt cũng không có thì để yên
      suaLink++;
      return `href="/blog/${dich}" hreflang="vi"`;
    });

    // 3) ../tai-lieu/ từ en|ja/blog trỏ vào en|ja/tai-lieu (không có) — thư mục nằm ở gốc.
    if (html.includes('href="../tai-lieu/') && coFile(path.join(ROOT, "tai-lieu"))) {
      const dem = html.split('href="../tai-lieu/').length - 1;
      html = html.replaceAll('href="../tai-lieu/', 'href="/tai-lieu/');
      suaLink += dem;
    }

    // 4) Nút chọn ngôn ngữ trỏ bản dịch chưa có: bấm vào là 404. Gỡ đúng nút đó, giữ các nút khác.
    html = html.replace(/<a\b[^>]*href="(\/(?:en|ja)\/blog\/[^"]+)"[^>]*lang="(?:en|ja)"[^>]*>.*?<\/a>/g, (tatCa, dich) => {
      if (coFile(path.join(ROOT, dich.replace(/^\//, "")))) return tatCa;
      suaLink++;
      return "";
    });

    if (html !== truoc) { soFile++; if (!CHI_XEM) fs.writeFileSync(duong, html); }
  }
}
console.log(`${CHI_XEM ? "[CHỈ XEM] " : ""}Vá liên kết dịch: ${suaLink} liên kết, gỡ ${goHreflang} thẻ hreflang hỏng, trong ${soFile} file.`);
if (CHI_XEM) console.log("Chạy lại với --ghi để ghi vào file.");
