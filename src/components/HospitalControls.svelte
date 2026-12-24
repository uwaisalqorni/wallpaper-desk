<script lang="ts">
  import {
    Car,
    ChevronDown,
    Cloud,
    CloudFog,
    CloudLightning,
    CloudRain,
    Gauge,
    Lightbulb,
    LightbulbOff,
    MapPin,
    Moon,
    PartyPopper,
    RefreshCw,
    Sun,
    Sunrise,
    Sunset,
    Users,
  } from "lucide-svelte";
  import type { ThemeDefinition } from "../lib/types";
  import {
    previewFireworks,
    previewSeason,
    refreshLiveWeather,
    rsi,
    toggleLamps,
    updateRsi,
    type CrowdLevel,
    type LightsMode,
    type Quality,
    type TimeMode,
    type WeatherMode,
  } from "../lib/rsi/state.svelte";
  import { toHijriJS } from "../lib/hijri";
  import { SEASON_LABEL, type Season } from "../lib/rsi/season";
  import { clock as wallClock } from "../lib/clock.svelte";

  interface Props {
    theme: ThemeDefinition;
    hijriOffset: number;
    onHijriOffset: (days: number) => void;
  }

  let { theme, hijriOffset, onHijriOffset }: Props = $props();
  let open = $state(false);

  const timeOptions: Array<{ id: TimeMode; label: string }> = [
    { id: "auto", label: "Auto (jam asli)" },
    { id: "pagi", label: "Pagi" },
    { id: "siang", label: "Siang" },
    { id: "sore", label: "Sore" },
    { id: "senja", label: "Senja" },
    { id: "malam", label: "Malam" },
    { id: "demo", label: "Demo 24 jam" },
  ];
  const weatherOptions: Array<{ id: WeatherMode; label: string }> = [
    { id: "auto", label: "Auto (cuaca live)" },
    { id: "cerah", label: "Cerah" },
    { id: "berawan", label: "Berawan" },
    { id: "hujan", label: "Hujan" },
    { id: "badai", label: "Badai petir" },
    { id: "kabut", label: "Kabut" },
  ];
  const lightOptions: Array<{ id: LightsMode; label: string }> = [
    { id: "auto", label: "Auto" },
    { id: "on", label: "Nyala" },
    { id: "off", label: "Mati" },
  ];
  const crowdOptions: Array<{ id: CrowdLevel; label: string }> = [
    { id: "sepi", label: "Sepi" },
    { id: "normal", label: "Normal" },
    { id: "ramai", label: "Ramai" },
  ];

  const qualityOptions: Array<{ id: Quality; label: string; hint: string }> = [
    { id: "hemat", label: "Hemat", hint: "Paling ringan, untuk laptop atau komputer lama" },
    { id: "seimbang", label: "Seimbang", hint: "Cocok untuk kebanyakan komputer" },
    { id: "tinggi", label: "Tinggi", hint: "Gerakan paling halus, butuh kartu grafis kuat" },
  ];

  const seasons = Object.entries(SEASON_LABEL) as Array<[Season, string]>;
  const hijriToday = $derived(toHijriJS(wallClock.now, hijriOffset).formatted);

  const clock = $derived.by(() => {
    const h = rsi.status.hour;
    const hh = Math.floor(h) % 24;
    const mm = Math.floor((h - Math.floor(h)) * 60);
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  });

  const weatherLabel = $derived.by(() => {
    if (rsi.settings.weather === "auto" && rsi.live) {
      const t = rsi.live.tempC !== null ? ` ${Math.round(rsi.live.tempC)}°C` : "";
      return `${rsi.live.label}${t}`;
    }
    return weatherOptions.find((w) => w.id === rsi.status.weather)?.label ?? "Cerah";
  });

  const liveInfo = $derived.by(() => {
    if (rsi.settings.weather !== "auto") return null;
    if (rsi.liveError) return rsi.liveError;
    if (!rsi.live) return "Mengambil cuaca live Gondanglegi…";
    const at = new Date(rsi.live.fetchedAt);
    return `Open-Meteo · ${rsi.live.label}${rsi.live.tempC !== null ? `, ${rsi.live.tempC.toFixed(1)}°C` : ""} · diperbarui ${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
  });

  const segBtn = (active: boolean) =>
    active
      ? `background: ${theme.accent}; color: #fff; border-color: ${theme.accent};`
      : `background: transparent; color: ${theme.textPrimary}; border-color: ${theme.widgetBorder};`;
</script>

<div class="fixed right-3 bottom-3 z-40 flex flex-col items-end gap-2" style={`color: ${theme.textPrimary};`}>
  {#if open}
    <div
      class="max-h-[calc(100vh-76px)] w-[min(92vw,340px)] overflow-y-auto rounded-2xl border p-3.5 text-xs shadow-2xl backdrop-blur-xl"
      style={`background: ${theme.widgetBg}; border-color: ${theme.widgetBorder};`}
    >
      <div class="mb-2.5 flex items-center justify-between">
        <div>
          <div class="text-sm font-bold">Suasana RSI Gondanglegi</div>
          <div class="text-[10.5px]" style={`color: ${theme.textMuted};`}>
            Waktu, cuaca, lampu gedung & keramaian
          </div>
        </div>
        <button
          type="button"
          class="rounded-lg p-1 opacity-70 hover:opacity-100"
          onclick={() => (open = false)}
          title="Tutup"
        >
          <ChevronDown class="h-4 w-4" />
        </button>
      </div>

      <div class="mb-1 text-[11px] font-semibold opacity-75">Waktu</div>
      <div class="mb-3 flex flex-wrap gap-1">
        {#each timeOptions as o}
          <button
            type="button"
            class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition"
            style={segBtn(rsi.settings.time === o.id)}
            onclick={() => updateRsi({ time: o.id })}
          >
            {o.label}
          </button>
        {/each}
      </div>

      <div class="mb-1 flex items-center justify-between text-[11px] font-semibold opacity-75">
        <span>Cuaca</span>
        {#if rsi.settings.weather === "auto"}
          <button
            type="button"
            class="flex items-center gap-1 font-medium opacity-80 hover:opacity-100"
            onclick={() => void refreshLiveWeather(true)}
            title="Perbarui cuaca live"
          >
            <RefreshCw class="h-3 w-3" /> Perbarui
          </button>
        {/if}
      </div>
      <div class="mb-1.5 flex flex-wrap gap-1">
        {#each weatherOptions as o}
          <button
            type="button"
            class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition"
            style={segBtn(rsi.settings.weather === o.id)}
            onclick={() => updateRsi({ weather: o.id })}
          >
            {o.label}
          </button>
        {/each}
      </div>
      {#if liveInfo}
        <div class="mb-3 flex items-start gap-1 text-[10.5px] leading-snug" style={`color: ${theme.textMuted};`}>
          <MapPin class="mt-0.5 h-3 w-3 shrink-0" />
          <span>{liveInfo}</span>
        </div>
      {:else}
        <div class="mb-3"></div>
      {/if}

      <div class="mb-1 text-[11px] font-semibold opacity-75">Lampu Rumah Sakit</div>
      <div class="mb-3 flex gap-1">
        {#each lightOptions as o}
          <button
            type="button"
            class="flex flex-1 items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition"
            style={segBtn(rsi.settings.lights === o.id)}
            onclick={() => updateRsi({ lights: o.id })}
          >
            {#if o.id === "on"}<Lightbulb class="h-3.5 w-3.5" />{:else if o.id === "off"}<LightbulbOff class="h-3.5 w-3.5" />{/if}
            {o.label}
          </button>
        {/each}
      </div>

      <div class="mb-1 text-[11px] font-semibold opacity-75">Keramaian</div>
      <div class="mb-3 flex gap-1">
        {#each crowdOptions as o}
          <button
            type="button"
            class="flex-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition"
            style={segBtn(rsi.settings.crowd === o.id)}
            onclick={() => updateRsi({ crowd: o.id })}
          >
            {o.label}
          </button>
        {/each}
      </div>

      <div class="mb-1 flex items-center gap-1.5 text-[11px] font-semibold opacity-75">
        <Gauge class="h-3.5 w-3.5" /> Kualitas gambar
      </div>
      <div class="mb-1 flex gap-1">
        {#each qualityOptions as o}
          <button
            type="button"
            class="flex-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition"
            style={segBtn(rsi.settings.quality === o.id)}
            aria-pressed={rsi.settings.quality === o.id}
            onclick={() => updateRsi({ quality: o.id })}
            title={o.hint}
          >
            {o.label}
          </button>
        {/each}
      </div>
      <div class="mb-3 text-[10.5px] leading-snug" style={`color: ${theme.textMuted};`}>
        {qualityOptions.find((o) => o.id === rsi.settings.quality)?.hint}
      </div>

      <div class="flex flex-col gap-1.5">
        <label class="flex items-center justify-between">
          <span class="flex items-center gap-1.5"><Users class="h-3.5 w-3.5" /> Pejalan kaki</span>
          <input type="checkbox" checked={rsi.settings.people} onchange={(e) => updateRsi({ people: (e.currentTarget as HTMLInputElement).checked })} />
        </label>
        <label class="flex items-center justify-between">
          <span class="flex items-center gap-1.5"><Car class="h-3.5 w-3.5" /> Kendaraan</span>
          <input type="checkbox" checked={rsi.settings.vehicles} onchange={(e) => updateRsi({ vehicles: (e.currentTarget as HTMLInputElement).checked })} />
        </label>
        <label class="flex items-center justify-between">
          <span class="flex items-center gap-1.5"><PartyPopper class="h-3.5 w-3.5" /> Hiasan hari besar otomatis</span>
          <input type="checkbox" checked={rsi.settings.seasonal} onchange={(e) => updateRsi({ seasonal: (e.currentTarget as HTMLInputElement).checked })} />
        </label>
        <div class="mt-1.5 text-[11px] font-semibold opacity-75">Pratinjau hiasan</div>
        <div class="flex flex-wrap gap-1">
          {#each seasons as [id, label]}
            <button
              type="button"
              class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition"
              style={segBtn(rsi.seasonPreview === id)}
              aria-pressed={rsi.seasonPreview === id}
              onclick={() => previewSeason(rsi.seasonPreview === id ? null : id)}
            >
              {label}
            </button>
          {/each}
          <button
            type="button"
            class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition"
            style={segBtn(false)}
            onclick={previewFireworks}
            title="Tampil selama 45 detik"
          >
            Kembang api
          </button>
        </div>
        {#if rsi.seasonPreview}
          <div class="text-[10.5px] leading-snug" style={`color: ${theme.textMuted};`}>
            Klik lagi untuk menutup. Pilih waktu Malam untuk melihat lampunya.
          </div>
        {/if}
        <div class="mt-1 flex items-center justify-between">
          <span title="Samakan dengan ketetapan pemerintah bila berbeda sehari">Hijriah: {hijriToday}</span>
          <span class="flex items-center gap-1">
            <button
              type="button"
              class="h-6 w-6 rounded-full border font-bold disabled:opacity-40"
              style={segBtn(false)}
              disabled={hijriOffset <= -2}
              onclick={() => onHijriOffset(hijriOffset - 1)}
              aria-label="Mundurkan tanggal Hijriah sehari">−</button
            >
            <button
              type="button"
              class="h-6 w-6 rounded-full border font-bold disabled:opacity-40"
              style={segBtn(false)}
              disabled={hijriOffset >= 2}
              onclick={() => onHijriOffset(hijriOffset + 1)}
              aria-label="Majukan tanggal Hijriah sehari">+</button
            >
          </span>
        </div>
      </div>
      {#if !rsi.status.webgl}
        <div class="mt-2 rounded-lg px-2 py-1.5 text-[10.5px]" style={`background: ${theme.accentSoft};`}>
          WebGL tidak tersedia di perangkat ini — tampil sebagai foto statis.
        </div>
      {/if}
    </div>
  {/if}

  <div
    class="flex items-center gap-1 rounded-2xl border py-1 pr-1 pl-2.5 text-xs font-semibold shadow-xl backdrop-blur-xl"
    style={`background: ${theme.widgetBg}; border-color: ${theme.widgetBorder};`}
  >
    <button
      type="button"
      class="flex items-center gap-2 rounded-xl px-1 py-1"
      onclick={() => (open = !open)}
      title="Atur suasana: waktu, cuaca, lampu"
    >
      {#if rsi.status.phaseLabel === "Pagi" || rsi.status.phaseLabel === "Subuh"}
        <Sunrise class="h-4 w-4" style={`color: ${theme.accent};`} />
      {:else if rsi.status.phaseLabel === "Senja"}
        <Sunset class="h-4 w-4" style={`color: ${theme.accent};`} />
      {:else if rsi.status.isNight}
        <Moon class="h-4 w-4" style={`color: ${theme.accent};`} />
      {:else}
        <Sun class="h-4 w-4" style={`color: ${theme.accent};`} />
      {/if}
      <span>{rsi.status.phaseLabel} · {clock}</span>
      <span class="opacity-40">|</span>
      {#if rsi.status.weather === "hujan"}
        <CloudRain class="h-4 w-4" />
      {:else if rsi.status.weather === "badai"}
        <CloudLightning class="h-4 w-4" />
      {:else if rsi.status.weather === "kabut"}
        <CloudFog class="h-4 w-4" />
      {:else if rsi.status.weather === "berawan"}
        <Cloud class="h-4 w-4" />
      {:else}
        <Sun class="h-4 w-4 opacity-80" />
      {/if}
      <span class="hidden sm:inline">{weatherLabel}</span>
    </button>
    <button
      type="button"
      onclick={toggleLamps}
      class="ml-1 flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition"
      style={rsi.status.lampsOn
        ? `background: #f5b942; color: #2a1d05; box-shadow: 0 0 14px rgba(245,185,66,0.55);`
        : `background: ${theme.accentSoft}; color: ${theme.textPrimary};`}
      title={rsi.status.lampsOn ? "Matikan lampu RS" : "Nyalakan lampu RS"}
    >
      {#if rsi.status.lampsOn}
        <Lightbulb class="h-3.5 w-3.5" /> Lampu Nyala
      {:else}
        <LightbulbOff class="h-3.5 w-3.5" /> Lampu Mati
      {/if}
    </button>
  </div>
</div>
