// Privacy dashboard module (roadmap2 stage I + file-budget split J4).
import { useState } from "react";
import { api } from "./api";
import { Btn, num, jalali } from "./ui";
import type { Ctx } from "./App";

export function PrivacyDashboard({ ctx }: { ctx: Ctx }) {
  const [purgeStep, setPurgeStep] = useState(0);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof api.purgePreview>> | null>(null);
  const simple = ctx.s.uiLevel === "simple";
  const lastSyncWrite = ctx.data.egressLogs.find((e) => e.kind === "sync-write");
  const archived = ctx.data.cards.filter((c) => c.archivedAt);
  const rows: { label: string; state: string }[] = [
    { label: simple ? "پست‌های Muse" : "Feed", state: ctx.s.syncPaused ? "متوقف (توقف کامل)" : ctx.s.syncConnections.feed ? "متصل" : "قطع‌شده" },
    { label: simple ? "هدف‌های Muse" : "هدف‌ها (Goals)", state: ctx.s.syncPaused ? "متوقف (توقف کامل)" : ctx.s.syncConnections.goals ? "متصل" : "قطع‌شده" },
    { label: simple ? "ایده‌های Muse" : "ایده‌ها (Ideas)", state: ctx.s.syncPaused ? "متوقف (توقف کامل)" : ctx.s.syncConnections.ideas ? "متصل" : "قطع‌شده" },
    { label: "بدون خروج داده", state: ctx.s.noEgress ? "روشن؛ تولید آنلاین کارت متوقف است" : "خاموش" },
    { label: "بررسی خودکار به‌روزرسانی", state: ctx.s.autoUpdateCheck ? "روشن" : "خاموش (دستی همچنان کار می‌کند)" },
    { label: "جست‌وجوی کارت روزانه", state: "فقط موضوع کلی، علاقه‌ها و موضوع منابع شخصی بیرون می‌رود؛ نام، هدف و یادداشت نه" },
  ];
  return (
    <details open={!simple} className="rounded-3xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
      <summary className="font-bold cursor-pointer py-1">چه چیزی از برنامه بیرون می‌رود</summary>
      <div className="mt-3 space-y-2">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-2 text-sm rounded-xl px-3 py-2" style={{ background: "var(--surface2)" }}>
            <span className="font-bold">{r.label}</span><span style={{ color: "var(--dim)" }}>{r.state}</span>
          </div>
        ))}
        <p className="text-sm" style={{ color: "var(--dim)" }}>
          آخرین خواندن/نوشتن همگام‌سازی: {ctx.data.sync.lastRunAt ? jalali(ctx.data.sync.lastRunAt) : "هنوز انجام نشده"}
          {lastSyncWrite ? ` · آخرین نوشتن ثبت‌شده: ${jalali(lastSyncWrite.at)}` : ""}
          {ctx.data.sync.lastError ? ` · خطای آخر: ${ctx.data.sync.lastError}` : ""}
        </p>
        <div className="flex gap-2 flex-wrap">
          <Btn danger={!ctx.s.syncPaused} primary={ctx.s.syncPaused}
            onClick={() => ctx.run(() => api.setPrivacySwitches({ syncPaused: !ctx.s.syncPaused }),
              ctx.s.syncPaused ? "همگام‌سازی دوباره فعال شد." : "همگام‌سازی کاملاً متوقف شد؛ هیچ بخشی خوانده یا نوشته نمی‌شود.")}>
            {ctx.s.syncPaused ? "از سرگیری همگام‌سازی" : "توقف کامل همگام‌سازی"}
          </Btn>
          <Btn danger={!ctx.s.noEgress} primary={ctx.s.noEgress}
            onClick={() => ctx.run(() => api.setPrivacySwitches({ noEgress: !ctx.s.noEgress }),
              ctx.s.noEgress ? "حالت بدون خروج داده خاموش شد؛ تولید آنلاین کارت دوباره ممکن است." : "حالت بدون خروج داده روشن شد؛ تولید آنلاین کارت متوقف است و چیزی برای جست‌وجو بیرون نمی‌رود.")}>
            {ctx.s.noEgress ? "خاموش‌کردن بدون خروج داده" : "بدون خروج داده"}
          </Btn>
          <Btn onClick={() => ctx.run(() => api.setPrivacySwitches({ autoUpdateCheck: !ctx.s.autoUpdateCheck }),
            ctx.s.autoUpdateCheck ? "بررسی خودکار به‌روزرسانی خاموش شد؛ بررسی دستی در بخش به‌روزرسانی کار می‌کند." : "بررسی خودکار به‌روزرسانی روشن شد.")}>
            {ctx.s.autoUpdateCheck ? "خاموش‌کردن بررسی خودکار به‌روزرسانی" : "روشن‌کردن بررسی خودکار به‌روزرسانی"}
          </Btn>
        </div>
        <details className="pt-2" style={{ borderTop: "1px solid var(--border)" }}>
          <summary className="font-bold cursor-pointer py-1 text-sm">دفتر ثبت خروج داده ({num(ctx.data.egressLogs.length)})</summary>
          {ctx.data.egressLogs.length === 0
            ? <p className="text-sm" style={{ color: "var(--dim)" }}>هنوز خروج ثبت‌شده‌ای نیست.</p>
            : (
              <ul className="space-y-1.5 mt-2">
                {ctx.data.egressLogs.slice(0, 20).map((e) => (
                  <li key={e.id} className="text-sm rounded-xl px-3 py-2" style={{ background: "var(--surface2)" }}>
                    <span className="font-bold">{e.dest}</span> · {jalali(e.at)}
                    <span className="block" style={{ color: "var(--dim)" }}>{e.summary}</span>
                  </li>
                ))}
              </ul>
            )}
        </details>
        <div className="pt-2" style={{ borderTop: "1px solid var(--border)" }}>
          <p className="text-sm leading-7" style={{ color: "var(--dim)" }}>
            پاک‌سازی ردّها: {num(ctx.s.deletedSyncKeys.length)} سنگ‌قبر حذف، سابقه‌ی همگام‌سازی و پشتیبان‌های خودکار قدیمی پاک می‌شوند.
            توجه: بدون سنگ‌قبر، مورد حذف‌شده ممکن است در همگام‌سازی بعدی برگردد.
          </p>
          {preview && (
            <p className="text-sm leading-7 rounded-xl px-3 py-2 mb-2" style={{ background: "var(--surface2)" }}>
              پیش‌نمایش پاک‌سازی: {num(preview.tombstones)} سنگ‌قبر (حدود {num(Math.round(preview.tombstoneBytes / 1024))} کیلوبایت)،
              {" "}{num(preview.syncLogs)} سابقه‌ی همگام‌سازی (حدود {num(Math.round(preview.syncLogBytes / 1024))} کیلوبایت)،
              {" "}{num(preview.egressLogs)} ثبت خروج داده (حدود {num(Math.round(preview.egressLogBytes / 1024))} کیلوبایت)،
              {" "}{num(preview.backups)} پشتیبان (حدود {num(Math.round(preview.backupBytes / 1024))} کیلوبایت).
            </p>
          )}
          {purgeStep === 0
            ? <Btn danger onClick={async () => { setPreview(await api.purgePreview({})); setPurgeStep(1); }}>پاک‌سازی ردّها</Btn>
            : (
              <span className="flex gap-2 flex-wrap">
                <Btn danger onClick={async () => {
                  const r = await api.purgeTraces({});
                  ctx.setNotice(`ردّها پاک شدند: ${num(r.tombstones)} سنگ‌قبر، ${num(r.syncLogs)} سابقه‌ی همگام‌سازی، ${num(r.egressLogs)} ثبت خروج، ${num(r.backups)} پشتیبان.`); setPreview(null);
                  setPurgeStep(0); ctx.run(async () => ({}));
                }}>بله، ردّها پاک شوند</Btn>
                <Btn onClick={() => setPurgeStep(0)}>لغو</Btn>
              </span>
            )}
        </div>
        {archived.length > 0 && (
          <div className="pt-2" style={{ borderTop: "1px solid var(--border)" }}>
            <p className="text-sm font-bold mb-1">کارت‌های بایگانی‌شده ({num(archived.length)})</p>
            {archived.slice(0, 5).map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 text-sm py-1">
                <span className="truncate">{c.title}</span>
                <Btn onClick={() => ctx.run(() => api.archiveCard({ id: c.id, archived: false }), "کارت به خوراک برگشت.")}>برگردان</Btn>
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

