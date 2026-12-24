<script lang="ts">
  import { Minus, Plus, SlidersHorizontal } from "lucide-svelte";
  import { clock } from "../lib/clock.svelte";
  import { FARDHU, prayerTimes, wibDateKey, type PrayerId } from "../lib/prayer";
  import { rsi, updateRsi } from "../lib/rsi/state.svelte";
  import type { ThemeDefinition } from "../lib/types";

  interface Props {
    theme: ThemeDefinition;
  }

  let { theme }: Props = $props();
  let editing = $state(false);

  const DAY = 86_400_000;
  const nowMs = $derived(clock.now.getTime());
  const today = $derived(wibDateKey(nowMs));
  const tomorrow = $derived(wibDateKey(nowMs + DAY));
  const adjust = $derived(rsi.settings.prayerAdjust);
  const times = $derived(prayerTimes(today, adjust));
  const fardhu = $derived(times.filter((t) => FARDHU.includes(t.id)));
  const next = $derived(
    fardhu.find((t) => t.at > nowMs) ?? prayerTimes(tomorrow, adjust).find((t) => t.id === "subuh")!,
  );
  // Sampai 10 menit setelah masuk waktu
  const justIn = $derived(fardhu.find((t) => nowMs >= t.at && nowMs - t.at < 10 * 60_000));
  const isFriday = $derived(new Date(`${today}T00:00:00Z`).getUTCDay() === 5);
  const name = (id: PrayerId, label: string) => (id === "dzuhur" && isFriday ? "Jumat" : label);

  const countdown = $derived.by(() => {
    const s = Math.max(0, Math.ceil((next.at - nowMs) / 1000));
    const p = (n: number) => String(n).padStart(2, "0");
    return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
  });

  function bump(id: PrayerId, d: number) {
    const v = Math.max(-15, Math.min(15, (adjust[id] ?? 0) + d));
    updateRsi({ prayerAdjust: { ...adjust, [id]: v } });
  }
</script>

<div class="flex flex-col gap-2.5 text-xs">
  <div class="flex items-center justify-between rounded-xl px-3 py-2" style={`background: ${theme.accentSoft};`}>
    <div>
      <div class="text-[11px]" style={`color: ${theme.textMuted};`}>
        {justIn ? "Telah masuk waktu" : "Menuju"}
      </div>
      <div class="text-base font-bold" style={`color: ${theme.accent};`}>
        {justIn ? name(justIn.id, justIn.label) : next.id === "dzuhur" ? name(next.id, next.label) : next.label}
      </div>
    </div>
    <div class="text-right">
      <div class="font-mono text-lg font-bold tabular-nums">{justIn ? justIn.text : countdown}</div>
      <div class="text-[11px]" style={`color: ${theme.textMuted};`}>
        {justIn ? "Mari salat berjamaah" : `pukul ${next.text} WIB`}
      </div>
    </div>
  </div>

  {#if editing}
    <div class="flex flex-col gap-1">
      {#each times as t (t.id)}
        <div class="flex items-center justify-between">
          <span>{t.label} <span class="tabular-nums opacity-70">{t.text}</span></span>
          <span class="flex items-center gap-1.5">
            <button type="button" class="rounded-md border p-0.5" style={`border-color: ${theme.widgetBorder};`} title={`${t.label} lebih awal 1 menit`} onclick={() => bump(t.id, -1)}>
              <Minus class="h-3 w-3" />
            </button>
            <span class="w-12 text-center tabular-nums">{(adjust[t.id] ?? 0) > 0 ? "+" : ""}{adjust[t.id] ?? 0} mnt</span>
            <button type="button" class="rounded-md border p-0.5" style={`border-color: ${theme.widgetBorder};`} title={`${t.label} lebih lambat 1 menit`} onclick={() => bump(t.id, 1)}>
              <Plus class="h-3 w-3" />
            </button>
          </span>
        </div>
      {/each}
    </div>
  {:else}
    <div class="grid grid-cols-5 gap-1 text-center">
      {#each fardhu as t (t.id)}
        {@const active = t.at === next.at}
        <div
          class="rounded-lg py-1.5"
          style={active ? `background: ${theme.accent}; color: ${theme.isDark ? "#06251a" : "#fff"};` : ""}
        >
          <div class="text-[10.5px]" class:opacity-70={!active}>{name(t.id, t.label)}</div>
          <div class="text-[13px] font-bold tabular-nums">{t.text}</div>
        </div>
      {/each}
    </div>
  {/if}

  <div class="flex items-center justify-between text-[11px]" style={`color: ${theme.textMuted};`}>
    <span class="tabular-nums">Imsak {times[0].text} · Terbit {times[2].text} · Kab. Malang</span>
    <button
      type="button"
      class="flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold"
      style={editing ? `background: ${theme.accentSoft}; color: ${theme.accent};` : ""}
      onclick={() => (editing = !editing)}
      title="Koreksi menit agar cocok dengan jadwal masjid setempat"
    >
      <SlidersHorizontal class="h-3 w-3" />
      {editing ? "Selesai" : "Koreksi"}
    </button>
  </div>
</div>
