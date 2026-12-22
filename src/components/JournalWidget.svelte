<script lang="ts">
  import { untrack } from "svelte";
  import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Flame, Timer } from "lucide-svelte";
  import { addDays, clock, dateKey, parseKey, shortDateLabel } from "../lib/clock.svelte";
  import type { DailyStats, JournalEntry, ThemeDefinition, TodoItem } from "../lib/types";

  interface Props {
    theme: ThemeDefinition;
    todos: TodoItem[];
    dailyStats: Record<string, DailyStats>;
    journalEntries: Record<string, JournalEntry>;
    dailyTarget?: number;
    onSaveJournal: (entry: JournalEntry) => void;
  }

  let { theme, todos, dailyStats, journalEntries, dailyTarget = 4, onSaveJournal }: Props = $props();

  const today = $derived(dateKey(clock.now));

  let selectedDate = $state(dateKey(new Date()));
  let followToday = true;
  let draftContent = $state("");
  let draftMood = $state<JournalEntry["mood"]>("focused");
  let saveState = $state<"idle" | "pending" | "saved">("idle");
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let savedTimer: ReturnType<typeof setTimeout> | null = null;

  // Ganti hari otomatis tepat tengah malam bila sedang melihat "hari ini"
  $effect(() => {
    const t = today;
    untrack(() => {
      if (followToday && selectedDate !== t) goTo(t);
    });
  });

  // Muat isi jurnal hanya saat tanggal berganti (bukan setiap kali tersimpan)
  $effect(() => {
    const d = selectedDate;
    untrack(() => {
      const existing = journalEntries[d];
      draftContent = existing?.content ?? "";
      draftMood = existing?.mood ?? "focused";
      saveState = "idle";
    });
  });

  function flush() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
      saveEntry();
    }
  }

  function goTo(d: string) {
    flush();
    if (d > today) d = today;
    selectedDate = d;
    followToday = d === today;
  }

  function saveEntry() {
    const existing = journalEntries[selectedDate];
    if (!existing && !draftContent.trim() && draftMood === "focused") return;
    if (existing && existing.content === draftContent && existing.mood === draftMood) {
      saveState = "saved";
      return;
    }
    onSaveJournal({
      date: selectedDate,
      mood: draftMood,
      content: draftContent,
      updated_at: new Date().toISOString(),
    });
    saveState = "saved";
    if (savedTimer) clearTimeout(savedTimer);
    savedTimer = setTimeout(() => (saveState = "idle"), 1800);
  }

  function scheduleSave() {
    saveState = "pending";
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      saveEntry();
    }, 800);
  }

  // ---- Progress hari ini ----
  const target = $derived(Math.max(1, dailyTarget));
  const doneToday = $derived(todos.filter((t) => t.completed && t.completed_date === today).length);
  // Tugas aktif yang relevan untuk hari ini: tanpa tenggat atau tenggatnya ≤ hari ini
  const openToday = $derived(
    todos.filter((t) => !t.completed && (!t.due_date || t.due_date <= today)).length,
  );
  const taskTotal = $derived(doneToday + openToday);
  const statToday = $derived(dailyStats[today] ?? { date: today, pomodoro_sessions: 0, focus_minutes_total: 0 });

  const overallProgress = $derived.by(() => {
    const focus = Math.min(1, statToday.pomodoro_sessions / target);
    if (taskTotal === 0) return Math.round(focus * 100);
    return Math.round(((doneToday / taskTotal) * 0.6 + focus * 0.4) * 100);
  });

  function hasActivity(d: string): boolean {
    if ((dailyStats[d]?.pomodoro_sessions ?? 0) > 0) return true;
    if (journalEntries[d]?.content?.trim()) return true;
    return todos.some((t) => t.completed && t.completed_date === d);
  }

  const streak = $derived.by(() => {
    let d = hasActivity(today) ? today : addDays(today, -1);
    let n = 0;
    while (hasActivity(d) && n < 366) {
      n++;
      d = addDays(d, -1);
    }
    return n;
  });

  // ---- Grafik 7 hari ----
  const week = $derived.by(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(today, -i);
      days.push({
        key: d,
        label: ["Mg", "Sn", "Sl", "Rb", "Km", "Jm", "Sb"][parseKey(d).getDay()],
        minutes: dailyStats[d]?.focus_minutes_total ?? 0,
        sessions: dailyStats[d]?.pomodoro_sessions ?? 0,
        tasks: todos.filter((t) => t.completed && t.completed_date === d).length,
        mood: journalEntries[d]?.mood,
        hasNote: Boolean(journalEntries[d]?.content?.trim()),
      });
    }
    return days;
  });
  const weekMax = $derived(Math.max(25, ...week.map((d) => d.minutes)));
  const weekMinutes = $derived(week.reduce((a, d) => a + d.minutes, 0));

  const moods: Array<{ id: JournalEntry["mood"]; emoji: string; label: string }> = [
    { id: "happy", emoji: "😊", label: "Senang" },
    { id: "focused", emoji: "🎯", label: "Fokus" },
    { id: "calm", emoji: "🌿", label: "Tenang" },
    { id: "grateful", emoji: "💛", label: "Bersyukur" },
    { id: "tired", emoji: "😴", label: "Lelah" },
  ];
  const moodEmoji = (m?: JournalEntry["mood"]) => moods.find((x) => x.id === m)?.emoji ?? "";

  const prompts = [
    "Apa satu hal yang kamu syukuri hari ini?",
    "Pencapaian kecil apa yang patut dirayakan?",
    "Apa yang ingin diperbaiki besok?",
    "Siapa yang membuat harimu lebih baik?",
    "Apa pelajaran terpenting hari ini?",
  ];
  const prompt = $derived(prompts[parseKey(selectedDate).getDate() % prompts.length]);

  const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}j ${m % 60}m` : `${m}m`);
</script>

<div class="flex flex-col gap-3">
  <!-- Progress hari ini -->
  <div class="rounded-xl border p-2.5" style={`border-color: ${theme.widgetBorder}; background: ${theme.accentSoft};`}>
    <div class="mb-1.5 flex items-center justify-between text-xs font-semibold">
      <span class="flex items-center gap-1.5">
        <Flame class="h-3.5 w-3.5" style={`color: ${theme.accent};`} />
        Progress Hari Ini
      </span>
      <span class="tabular-nums" style={`color: ${theme.accent};`}>{overallProgress}%</span>
    </div>
    <div class="h-2 w-full overflow-hidden rounded-full bg-black/15">
      <div
        class="h-full rounded-full transition-all duration-500"
        style={`width: ${overallProgress}%; background: ${theme.accent};`}
      ></div>
    </div>
    <div class="mt-2 grid grid-cols-3 gap-1 text-[10.5px]" style={`color: ${theme.textMuted};`}>
      <span class="flex items-center gap-1" title="Tugas selesai hari ini / tugas untuk hari ini">
        <CheckCircle2 class="h-3 w-3" />{doneToday}/{taskTotal} tugas
      </span>
      <span class="flex items-center justify-center gap-1" title="Sesi fokus / target harian">
        <Timer class="h-3 w-3" />{statToday.pomodoro_sessions}/{target} · {fmtMin(statToday.focus_minutes_total)}
      </span>
      <span class="text-right" title="Hari berturut-turut dengan aktivitas">🔥 {streak} hari</span>
    </div>
  </div>

  <!-- Grafik 7 hari -->
  <div>
    <div class="mb-1 flex items-center justify-between text-[10.5px]" style={`color: ${theme.textMuted};`}>
      <span>7 hari terakhir (menit fokus)</span>
      <span class="tabular-nums">{fmtMin(weekMinutes)}</span>
    </div>
    <div class="flex h-16 items-end gap-1.5">
      {#each week as d (d.key)}
        <button
          type="button"
          onclick={() => goTo(d.key)}
          title={`${shortDateLabel(d.key)}: ${d.minutes} menit fokus, ${d.sessions} sesi, ${d.tasks} tugas selesai${d.hasNote ? ", ada jurnal" : ""}`}
          class="group flex h-full flex-1 flex-col items-center justify-end gap-0.5"
        >
          <span class="text-[9px] leading-none">{moodEmoji(d.mood)}</span>
          <span
            class="w-full rounded-t-md transition-all duration-500 group-hover:opacity-80"
            style={`height: ${Math.max(3, (d.minutes / weekMax) * 34)}px; background: ${
              d.key === selectedDate ? theme.accent : d.minutes > 0 ? theme.accent + "88" : theme.widgetBorder
            };`}
          ></span>
          <span
            class="text-[9.5px] leading-none font-semibold"
            style={`color: ${d.key === today ? theme.accent : theme.textMuted};`}
          >
            {d.label}
          </span>
        </button>
      {/each}
    </div>
  </div>

  <!-- Jurnal -->
  <div class="flex flex-col gap-1.5 border-t pt-2.5" style={`border-color: ${theme.widgetBorder};`}>
    <div class="flex items-center justify-between gap-1">
      <span class="flex items-center gap-1 text-[11px] font-semibold opacity-85">
        <BookOpen class="h-3.5 w-3.5" style={`color: ${theme.accent};`} />
        Jurnal
      </span>
      <div class="flex items-center gap-0.5 text-[11px]">
        <button type="button" onclick={() => goTo(addDays(selectedDate, -1))} class="rounded p-0.5 hover:bg-black/10" title="Hari sebelumnya">
          <ChevronLeft class="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onclick={() => goTo(today)}
          class="min-w-[92px] rounded px-1 text-center font-medium capitalize hover:bg-black/10"
          title="Kembali ke hari ini"
        >
          {selectedDate === today ? "Hari ini" : shortDateLabel(selectedDate)}
        </button>
        <button
          type="button"
          onclick={() => goTo(addDays(selectedDate, 1))}
          disabled={selectedDate >= today}
          class="rounded p-0.5 hover:bg-black/10 disabled:opacity-30"
          title="Hari berikutnya"
        >
          <ChevronRight class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>

    <div class="flex items-center justify-between">
      <div class="flex items-center gap-0.5">
        {#each moods as m}
          <button
            type="button"
            title={m.label}
            onclick={() => {
              draftMood = m.id;
              saveEntry();
            }}
            class="rounded-lg px-1.5 py-0.5 text-sm transition hover:scale-110"
            style={draftMood === m.id
              ? `background: ${theme.accentSoft}; outline: 1.5px solid ${theme.accent};`
              : "opacity: 0.6;"}
          >
            {m.emoji}
          </button>
        {/each}
      </div>
      <span class="text-[10px]" style={`color: ${saveState === "saved" ? theme.accent : theme.textMuted};`}>
        {saveState === "pending" ? "Menyimpan…" : saveState === "saved" ? "Tersimpan ✓" : `${draftContent.length} karakter`}
      </span>
    </div>

    <textarea
      bind:value={draftContent}
      oninput={scheduleSave}
      onblur={flush}
      rows="3"
      maxlength="4000"
      placeholder={prompt}
      class="retro-scroll w-full resize-y rounded-xl border p-2.5 text-xs leading-relaxed outline-none transition focus:ring-2"
      style={`min-height: 64px; max-height: 220px; background: ${theme.isDark ? "rgba(0,0,0,0.28)" : "rgba(255,255,255,0.75)"}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary};`}
    ></textarea>
  </div>
</div>
