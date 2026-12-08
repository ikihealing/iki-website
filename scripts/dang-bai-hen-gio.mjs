#!/usr/bin/env node
/**
 * dang-bai-hen-gio.mjs — mở bài blog theo ngày, đi cùng video YouTube hẹn giờ (chuỗi "Bản thảo trong căn bếp", 08/12/2026).
 *
 * Bài chờ nằm ở blog-hen-gio/<slug>.md (cùng định dạng blog-drafts). Khi tới ngày `date` (giờ VN) VÀ video của tập đó
 * đã công khai (thấy trong RSS công khai của danh sách phát, tìm theo "| Tập N:"), máy:
 *   1. thêm video vào video-index.json (khối video + schema do build-article cắm),
 *   2. chuyển bài sang blog-drafts/,
 *   3. in danh sách file để workflow dựng đúng những bài đó.
 * Video chưa công khai thì để bài nằm chờ, lượt sau thử lại: không bao giờ mở bài mà video còn khoá.
 *
 * Chạy: node scripts/dang-bai-hen-gio.mjs [--xem]   (in ra đường dẫn blog-drafts/*.md đã chuyển, mỗi dòng một file)
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHO = path.join(ROOT, "blog-hen-gio");
const XEM = process.argv.includes("--xem");
const homNay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

const docFm = (t) => JSON.parse(t.match(/^---json\n([\s\S]*?)\n---\n/)[1]);
const rss = {};
async function videoCua(ds, tap) {
  if (!rss[ds]) {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${ds}`);
    rss[ds] = r.ok ? await r.text() : "";
  }
  for (const e of rss[ds].split("<entry>").slice(1)) {
    const id = (e.match(/<yt:videoId>([^<]+)/) || [])[1];
    const ten = (e.match(/<title>([^<]+)/) || [])[1] || "";
    if (id && new RegExp(`\\| Tập ${tap}:`).test(ten)) return { id, ten: ten.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'") };
  }
  return null;
}

const chiMucP = path.join(ROOT, "video-index.json");
const chiMuc = fs.existsSync(chiMucP) ? JSON.parse(fs.readFileSync(chiMucP, "utf8")) : [];
const ra = [];
const files = fs.existsSync(CHO) ? fs.readdirSync(CHO).filter((f) => f.endsWith(".md")).sort() : [];
for (const f of files) {
  const t = fs.readFileSync(path.join(CHO, f), "utf8");
  const fm = docFm(t);
  if (!fm.date || fm.date > homNay) continue;
  const v = fm.video_ds && fm.tap ? await videoCua(fm.video_ds, fm.tap) : null;
  if (fm.video_ds && !v) { console.error(`chờ: ${f} (video tập ${fm.tap} chưa công khai)`); continue; }
  console.error(`mở: ${f}${v ? " + video " + v.id : ""}`);
  if (XEM) continue;
  if (v && !chiMuc.some((x) => x.slug === fm.slug)) {
    chiMuc.push({ slug: fm.slug, videoId: v.id, ten: v.ten, moTa: fm.description, anh: `https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg`, ngay: fm.date, giay: fm.video_giay || 0 });
  }
  fs.renameSync(path.join(CHO, f), path.join(ROOT, "blog-drafts", f));
  ra.push(`blog-drafts/${f}`);
}
if (!XEM && ra.length) fs.writeFileSync(chiMucP, JSON.stringify(chiMuc, null, 2) + "\n");
process.stdout.write(ra.join("\n") + (ra.length ? "\n" : ""));
