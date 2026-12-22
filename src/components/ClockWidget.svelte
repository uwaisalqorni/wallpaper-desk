<script lang="ts">
  import { clock, dateKey, greeting } from "../lib/clock.svelte";
  import type { CalendarEvent, ClockVariant, HijriDate, ThemeDefinition } from "../lib/types";

  interface Props {
    theme: ThemeDefinition;
    clock24h: boolean;
    clockStyleOverride: "auto" | ClockVariant;
    hijri: HijriDate | null;
    events?: CalendarEvent[];
  }

  let { theme, clock24h, clockStyleOverride, hijri, events = [] }: Props = $props();
  const now = $derived(clock.now);

  const variant = $derived<ClockVariant>(
    clockStyleOverride === "auto" ? theme.clockVariant : clockStyleOverride,
  );

  const hours24 = $derived(now.getHours());
  const minutes = $derived(now.getMinutes());
  const seconds = $derived(now.getSeconds());

  const displayHour = $derived(
    clock24h
      ? String(hours24).padStart(2, "0")
      : String(hours24 % 12 || 12).padStart(2, "0"),
  );
  const displayMin = $derived(String(minutes).padStart(2, "0"));
  const displaySec = $derived(String(seconds).padStart(2, "0"));
  const ampm = $derived(hours24 >= 12 ? "PM" : "AM");

  const todayKey = $derived(dateKey(now));
  const dateText = $derived(
    new Date(`${todayKey}T00:00:00`).toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
  );

  // Nomor minggu ISO-8601
  const weekNo = $derived.by(() => {
    const d = new Date(`${todayKey}T00:00:00`);
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day + 3);
    const firstThu = new Date(d.getFullYear(), 0, 4);
    return 1 + Math.round(((d.getTime() - firstThu.getTime()) / 86400000 - 3 + ((firstThu.getDay() + 6) % 7)) / 7);
  });

  const hello = $derived(greeting(hours24));

  // Agenda berikutnya hari ini (yang belum lewat)
  const nextEvent = $derived.by(() => {
    const hm = `${String(hours24).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
    return events
      .filter((e) => e.date === todayKey && e.start_time && e.start_time >= hm)
      .sort((a, b) => (a.start_time ?? "").localeCompare(b.start_time ?? ""))[0];
  });

  const secDeg = $derived(seconds * 6);
  const minDeg = $derived(minutes * 6 + seconds * 0.1);
  const hourDeg = $derived((hours24 % 12) * 30 + minutes * 0.5);
</script>

<div class="flex flex-col items-center gap-2 text-center">
  {#if variant === "analog"}
    <div class="flex items-center gap-4">
      <svg viewBox="0 0 100 100" class="h-24 w-24 shrink-0 drop-shadow-sm">
        <circle
          cx="50"
          cy="50"
          r="45"
          fill={theme.accentSoft}
          stroke={theme.accent}
          stroke-width="3"
        />
        {#each [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330] as deg}
          <line
            x1="50"
            y1="10"
            x2="50"
            y2={deg % 90 === 0 ? "17" : "14"}
            stroke={theme.textPrimary}
            stroke-width={deg % 90 === 0 ? "2.4" : "1.3"}
            transform={`rotate(${deg} 50 50)`}
            opacity="0.7"
          />
        {/each}
        <line
          x1="50"
          y1="50"
          x2="50"
          y2="27"
          stroke={theme.textPrimary}
          stroke-width="3.5"
          stroke-linecap="round"
          transform={`rotate(${hourDeg} 50 50)`}
        />
        <line
          x1="50"
          y1="50"
          x2="50"
          y2="18"
          stroke={theme.textPrimary}
          stroke-width="2.4"
          stroke-linecap="round"
          transform={`rotate(${minDeg} 50 50)`}
        />
        <line
          x1="50"
          y1="56"
          x2="50"
          y2="15"
          stroke={theme.accent}
          stroke-width="1.5"
          stroke-linecap="round"
          transform={`rotate(${secDeg} 50 50)`}
        />
        <circle cx="50" cy="50" r="3.5" fill={theme.accent} />
      </svg>
      <div class="text-left">
        <div class="text-2xl font-bold tracking-tight tabular-nums">
          {displayHour}:{displayMin}
          {#if !clock24h}<span class="ml-1 text-xs font-semibold opacity-70">{ampm}</span>{/if}
        </div>
        <div class="text-xs font-medium capitalize" style={`color: ${theme.textMuted};`}>
          {dateText}
        </div>
        {#if hijri}
          <div
            class="mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium"
            style={`background: ${theme.accentSoft}; color: ${theme.accent};`}
          >
            {hijri.formatted}
          </div>
        {/if}
      </div>
    </div>
  {:else if variant === "flip"}
    <div class="flex items-center gap-2">
      <div
        class="relative flex h-16 w-16 items-center justify-center rounded-xl text-3xl font-extrabold tracking-tight tabular-nums shadow-inner"
        style={`background: ${theme.isDark ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.85)"}; border: 1px solid ${theme.widgetBorder};`}
      >
        {displayHour}
        <div class="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/15"></div>
      </div>
      <span class="text-2xl font-bold opacity-50">:</span>
      <div
        class="relative flex h-16 w-16 items-center justify-center rounded-xl text-3xl font-extrabold tracking-tight tabular-nums shadow-inner"
        style={`background: ${theme.isDark ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.85)"}; border: 1px solid ${theme.widgetBorder};`}
      >
        {displayMin}
        <div class="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/15"></div>
      </div>
      <div class="flex flex-col items-start pl-1">
        <span class="text-sm font-bold tabular-nums opacity-75">{displaySec}</span>
        {#if !clock24h}
          <span class="text-[11px] font-bold" style={`color: ${theme.accent};`}>{ampm}</span>
        {/if}
      </div>
    </div>
    <div class="text-xs font-medium capitalize" style={`color: ${theme.textMuted};`}>
      {dateText}
    </div>
    {#if hijri}
      <div
        class="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
        style={`background: ${theme.accentSoft}; color: ${theme.accent};`}
      >
        {hijri.formatted}
      </div>
    {/if}
  {:else}
    <!-- Digital style -->
    <div class="flex items-baseline gap-1.5">
      <span
        class="font-mono text-4xl font-extrabold tracking-wider tabular-nums"
        style={`color: ${theme.accent};`}
      >
        {displayHour}:{displayMin}
      </span>
      <span class="font-mono text-base font-semibold opacity-70 tabular-nums">:{displaySec}</span>
      {#if !clock24h}
        <span class="text-xs font-bold opacity-75">{ampm}</span>
      {/if}
    </div>
    <div class="text-xs font-medium capitalize" style={`color: ${theme.textMuted};`}>
      {dateText}
    </div>
    {#if hijri}
      <div
        class="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
        style={`background: ${theme.accentSoft}; color: ${theme.accent};`}
      >
        {hijri.formatted}
      </div>
    {/if}
  {/if}
  <div class="mt-0.5 flex w-full items-center justify-between gap-2 text-[10.5px]" style={`color: ${theme.textMuted};`}>
    <span class="truncate">{hello} 👋</span>
    <span class="shrink-0 tabular-nums">Minggu ke-{weekNo}</span>
  </div>
  {#if nextEvent}
    <div
      class="flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left text-[11px]"
      style={`background: ${theme.accentSoft};`}
      title={nextEvent.location ?? ""}
    >
      <span class="font-bold tabular-nums" style={`color: ${theme.accent};`}>{nextEvent.start_time}</span>
      <span class="truncate">{nextEvent.title}</span>
    </div>
  {/if}
</div>
