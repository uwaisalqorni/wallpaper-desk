<script lang="ts">
  import { Pause, Play, Plus, RotateCcw, Settings2, SkipForward, Volume2, VolumeX } from "lucide-svelte";
  import ChoiceChips from "./ChoiceChips.svelte";
  import { clock, dateKey } from "../lib/clock.svelte";
  import {
    addMinute,
    formatMs,
    PHASE_LABEL,
    pomo,
    resetPomodoro,
    skipPhase,
    switchPhase,
    togglePomodoro,
    type Phase,
  } from "../lib/pomodoro.svelte";
  import type { DailyStats, PomodoroSettings, ThemeDefinition } from "../lib/types";

  interface Props {
    theme: ThemeDefinition;
    settings: PomodoroSettings;
    dailyStats: Record<string, DailyStats>;
    onUpdateSettings: (next: PomodoroSettings) => void;
  }

  let { theme, settings, dailyStats, onUpdateSettings }: Props = $props();

  let showSettings = $state(false);

  const todayKey = $derived(dateKey(clock.now));
  const todayStat = $derived(dailyStats[todayKey]);
  const target = $derived(Math.max(1, settings.daily_target ?? 4));
  const sessionsToday = $derived(todayStat?.pomodoro_sessions ?? 0);
  const minutesToday = $derived(todayStat?.focus_minutes_total ?? 0);

  const progress = $derived(1 - pomo.remainingMs / Math.max(1, pomo.totalMs));
  const timeText = $derived(formatMs(pomo.remainingMs));
  const every = $derived(Math.max(2, settings.long_break_every ?? 4));
  const finishAt = $derived.by(() => {
    if (!pomo.running) return null;
    const end = new Date(clock.now.getTime() + pomo.remainingMs);
    return `${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`;
  });

  const circumference = 2 * Math.PI * 44;
  const phaseColor = $derived(
    pomo.phase === "focus" ? theme.accent : pomo.phase === "short" ? "#16a34a" : "#2563eb",
  );

  const fieldStyle = $derived(
    `background: ${theme.isDark ? "rgba(0,0,0,0.35)" : "rgba(255,255,255,0.8)"}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary};`,
  );

  function setNum(key: keyof PomodoroSettings, raw: string, min: number, max: number) {
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n)) return;
    onUpdateSettings({ ...settings, [key]: Math.min(max, Math.max(min, n)) });
  }

  const tabs: Array<{ id: Phase; label: string }> = [
    { id: "focus", label: "Fokus" },
    { id: "short", label: "Istirahat" },
    { id: "long", label: "Panjang" },
  ];
</script>

<div class="flex flex-col items-center gap-3">
  <!-- Mode tabs -->
  <div class="flex w-full gap-1 rounded-xl p-1" style={`background: ${theme.accentSoft};`}>
    {#each tabs as item}
      <button
        type="button"
        onclick={() => switchPhase(item.id)}
        class="flex-1 rounded-lg py-1 text-[11px] font-semibold transition"
        style={pomo.phase === item.id
          ? `background: ${phaseColor}; color: #fff;`
          : `color: ${theme.textPrimary}; opacity: 0.75;`}
      >
        {item.label}
      </button>
    {/each}
  </div>

  <!-- Ring -->
  <div class="relative flex h-32 w-32 items-center justify-center">
    <svg viewBox="0 0 100 100" class="h-full w-full -rotate-90">
      <circle cx="50" cy="50" r="44" fill="none" stroke={theme.widgetBorder} stroke-width="6" />
      <circle
        cx="50"
        cy="50"
        r="44"
        fill="none"
        stroke={phaseColor}
        stroke-width="6"
        stroke-linecap="round"
        stroke-dasharray={circumference}
        stroke-dashoffset={circumference * (1 - progress)}
        style="transition: stroke-dashoffset 0.3s linear;"
      />
    </svg>
    <div class="absolute flex flex-col items-center">
      <span class="text-[28px] leading-none font-extrabold tracking-tight tabular-nums">{timeText}</span>
      <span class="mt-1 text-[10px] font-semibold tracking-wider uppercase" style={`color: ${phaseColor};`}>
        {PHASE_LABEL[pomo.phase]}
      </span>
      <span class="text-[10px] tabular-nums" style={`color: ${theme.textMuted};`}>
        {#if finishAt}
          selesai {finishAt}
        {:else if !pomo.fresh}
          dijeda
        {:else}
          siap
        {/if}
      </span>
    </div>
  </div>

  <!-- Cycle dots: sesi menuju istirahat panjang -->
  <div class="flex items-center gap-1.5" title={`Istirahat panjang setiap ${every} sesi fokus`}>
    {#each Array.from({ length: every }) as _, i}
      <span
        class="h-2 w-2 rounded-full transition"
        style={i < pomo.cycle
          ? `background: ${theme.accent};`
          : i === pomo.cycle && pomo.phase === "focus"
            ? `background: transparent; box-shadow: inset 0 0 0 1.5px ${theme.accent};`
            : `background: ${theme.widgetBorder};`}
      ></span>
    {/each}
  </div>

  <!-- Controls -->
  <div class="flex items-center gap-1.5">
    <button
      type="button"
      onclick={togglePomodoro}
      class="flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-90 active:scale-95"
      style={`background: ${phaseColor};`}
    >
      {#if pomo.running}
        <Pause class="h-3.5 w-3.5" /> Jeda
      {:else if !pomo.fresh}
        <Play class="h-3.5 w-3.5" /> Lanjut
      {:else}
        <Play class="h-3.5 w-3.5" /> Mulai
      {/if}
    </button>
    <button
      type="button"
      onclick={resetPomodoro}
      title="Ulangi fase ini"
      class="rounded-xl border p-1.5 transition hover:bg-black/10"
      style={`border-color: ${theme.widgetBorder};`}
    >
      <RotateCcw class="h-3.5 w-3.5" />
    </button>
    <button
      type="button"
      onclick={skipPhase}
      title="Lewati ke fase berikutnya"
      class="rounded-xl border p-1.5 transition hover:bg-black/10"
      style={`border-color: ${theme.widgetBorder};`}
    >
      <SkipForward class="h-3.5 w-3.5" />
    </button>
    <button
      type="button"
      onclick={addMinute}
      title="Tambah 1 menit"
      class="flex items-center rounded-xl border px-1.5 py-1 text-[10px] font-bold transition hover:bg-black/10"
      style={`border-color: ${theme.widgetBorder};`}
    >
      <Plus class="h-3 w-3" />1m
    </button>
    <button
      type="button"
      onclick={() => onUpdateSettings({ ...settings, sound_enabled: !settings.sound_enabled })}
      title={settings.sound_enabled ? "Bunyi alarm aktif" : "Bunyi alarm mati"}
      class="rounded-xl border p-1.5 transition hover:bg-black/10"
      style={`border-color: ${theme.widgetBorder};`}
    >
      {#if settings.sound_enabled}
        <Volume2 class="h-3.5 w-3.5" />
      {:else}
        <VolumeX class="h-3.5 w-3.5 opacity-55" />
      {/if}
    </button>
    <button
      type="button"
      onclick={() => (showSettings = !showSettings)}
      title="Pengaturan timer"
      class="rounded-xl border p-1.5 transition hover:bg-black/10"
      style={showSettings
        ? `border-color: ${theme.accent}; background: ${theme.accentSoft}; color: ${theme.accent};`
        : `border-color: ${theme.widgetBorder};`}
    >
      <Settings2 class="h-3.5 w-3.5" />
    </button>
  </div>

  {#if showSettings}
    <div
      class="grid w-full grid-cols-2 gap-x-3 gap-y-1.5 rounded-xl border p-2.5 text-[11px]"
      style={`border-color: ${theme.widgetBorder}; background: ${theme.accentSoft};`}
    >
      {#each [
        { key: "focus_minutes", label: "Fokus", tip: "Durasi fokus (menit)", min: 1, max: 120 },
        { key: "short_break_minutes", label: "Istirahat", tip: "Istirahat pendek (menit)", min: 1, max: 60 },
        { key: "long_break_minutes", label: "Panjang", tip: "Istirahat panjang (menit)", min: 1, max: 90 },
        { key: "long_break_every", label: "Tiap sesi", tip: "Istirahat panjang setiap N sesi fokus", min: 2, max: 8 },
        { key: "daily_target", label: "Target", tip: "Target sesi fokus per hari", min: 1, max: 16 },
      ] as f}
        <label class="flex items-center justify-between gap-1 whitespace-nowrap" title={f.tip}>
          <span style={`color: ${theme.textMuted};`}>{f.label}</span>
          <input
            type="number"
            min={f.min}
            max={f.max}
            value={(settings[f.key as keyof PomodoroSettings] as number | undefined) ?? (f.key === "long_break_every" || f.key === "daily_target" ? 4 : 0)}
            onchange={(e) =>
              setNum(f.key as keyof PomodoroSettings, (e.currentTarget as HTMLInputElement).value, f.min, f.max)}
            class="w-12 rounded-md border px-1 py-0.5 text-right text-[11px] tabular-nums outline-none"
            style={fieldStyle}
          />
        </label>
      {/each}
      <label class="flex items-center justify-between gap-1">
        <span style={`color: ${theme.textMuted};`} title="Mulai fase berikutnya otomatis">Otomatis</span>
        <input
          type="checkbox"
          checked={Boolean(settings.auto_start)}
          onchange={(e) =>
            onUpdateSettings({ ...settings, auto_start: (e.currentTarget as HTMLInputElement).checked })}
          style={`accent-color: ${theme.accent};`}
        />
      </label>
      {#if !pomo.fresh}
        <p class="col-span-2 text-[10px]" style={`color: ${theme.textMuted};`}>
          Durasi baru berlaku setelah fase ini selesai atau di-reset.
        </p>
      {/if}
    </div>
  {/if}

  <!-- Suara latar -->
  <div class="flex w-full flex-col gap-1 text-[11px]">
    <span style={`color: ${theme.textMuted};`}>Suara latar saat fokus</span>
    <ChoiceChips
      {theme}
      full
      value={settings.ambient_sound}
      options={[
        { value: "none", label: "Senyap" },
        { value: "rain", label: "Hujan" },
        { value: "cafe", label: "Kafe" },
        { value: "brown", label: "Brown", title: "Brown noise" },
      ]}
      onChange={(v) => onUpdateSettings({ ...settings, ambient_sound: v })}
    />
  </div>

  <!-- Ringkasan hari ini -->
  <div class="w-full">
    <div class="mb-1 flex items-center justify-between text-[11px]">
      <span style={`color: ${theme.textMuted};`}>Hari ini</span>
      <span class="font-semibold tabular-nums">
        🍅 {sessionsToday}/{target} sesi · {minutesToday} mnt
      </span>
    </div>
    <div class="h-1.5 w-full overflow-hidden rounded-full bg-black/15">
      <div
        class="h-full rounded-full transition-all duration-500"
        style={`width: ${Math.min(100, (sessionsToday / target) * 100)}%; background: ${theme.accent};`}
      ></div>
    </div>
  </div>
</div>
