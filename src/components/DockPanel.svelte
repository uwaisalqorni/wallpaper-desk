<script lang="ts">
  import ChoiceChips from "./ChoiceChips.svelte";
  import {
    Cat,
    Clock,
    LayoutGrid,
    Monitor,
    Palette,
    Sparkles,
    StickyNote as StickyIcon,
    Volume2,
  } from "lucide-svelte";
  import { THEMES } from "../lib/themes";
  import type {
    AppSettings,
    CatFurPreset,
    DesktopMode,
    SeasonalResolution,
    ThemeDefinition,
  } from "../lib/types";

  interface Props {
    theme: ThemeDefinition;
    settings: AppSettings;
    seasonInfo: SeasonalResolution | null;
    previewSeason: string | null;
    paused: boolean;
    isTauri?: boolean;
    onSelectTheme: (themeId: string) => void;
    onUpdateSettings: (next: AppSettings) => void;
    onToggleWidget: (widgetId: string) => void;
    onAddStickyNote: () => void;
    onChangeDesktopMode: (mode: DesktopMode) => void;
    onPreviewSeason: (season: string | null) => void;
  }

  let {
    theme,
    settings,
    seasonInfo,
    previewSeason,
    paused,
    isTauri = true,
    onSelectTheme,
    onUpdateSettings,
    onToggleWidget,
    onAddStickyNote,
    onChangeDesktopMode,
    onPreviewSeason,
  }: Props = $props();

  let openPanel = $state<"themes" | "cat" | "widgets" | "settings" | null>(null);
  let themeCategory = $state<string>("Semua");

  const categories = ["Semua", "Spesial", "Musiman", "Alam", "Meja Kerja", "Kamar & Gaya"];

  const filteredThemes = $derived(
    themeCategory === "Semua"
      ? THEMES
      : THEMES.filter((t) => t.category === themeCategory),
  );

  const furOptions: Array<{ id: CatFurPreset; label: string; dot: string }> = [
    { id: "oren", label: "Oren", dot: "#F49D4B" },
    { id: "tuxedo", label: "Tuxedo", dot: "#282A36" },
    { id: "putih", label: "Putih", dot: "#F8FAFC" },
    { id: "abu", label: "Abu-abu", dot: "#94A3B8" },
    { id: "calico", label: "Calico", dot: "#E87D2E" },
    { id: "hitam", label: "Hitam", dot: "#111827" },
    { id: "siamese", label: "Siamese", dot: "#D6C0A6" },
  ];

  const widgetNames: Array<{ id: string; label: string }> = [
    { id: "clock", label: "Jam & Tanggal" },
    { id: "todo", label: "To-Do List" },
    { id: "pomodoro", label: "Timer Pomodoro" },
    { id: "calendar", label: "Kalender + Agenda" },
    { id: "journal", label: "Progress & Jurnal" },
  ];

  function togglePanel(p: typeof openPanel) {
    openPanel = openPanel === p ? null : p;
  }
</script>

<!-- Popover Drawers above Dock -->
{#if openPanel === "themes"}
  <div
    class="fixed bottom-16 left-1/2 z-50 w-[min(92vw,760px)] -translate-x-1/2 rounded-2xl border p-4 shadow-2xl backdrop-blur-xl"
    style={`background: ${theme.widgetBg}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary};`}
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-bold">{THEMES.length} Tema RetroDesk Pack</h3>
        <p class="text-[11px]" style={`color: ${theme.textMuted};`}>
          {#if seasonInfo?.season_reason}
            ✨ {seasonInfo.season_reason}
          {:else}
            Ganti suasana meja kerjamu kapan saja
          {/if}
        </p>
      </div>

      <!-- Mode Ikut Musim Toggle -->
      <div class="flex items-center gap-2">
        <label class="flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-semibold" style={`border-color: ${theme.widgetBorder}; background: ${settings.follow_season ? theme.accentSoft : "transparent"};`}>
          <input
            type="checkbox"
            checked={settings.follow_season}
            onchange={(e) =>
              onUpdateSettings({
                ...settings,
                follow_season: (e.currentTarget as HTMLInputElement).checked,
              })}
          />
          <Sparkles class="h-3.5 w-3.5" style={`color: ${theme.accent};`} />
          Mode Ikut Musim
        </label>
        <ChoiceChips
          {theme}
          value={previewSeason ?? ""}
          options={[
            { value: "", label: "Asli", title: "Tanggal asli" },
            { value: "ramadhan", label: "Ramadhan", title: "Simulasi Ramadhan" },
            { value: "tahun_baru", label: "Tahun Baru", title: "Simulasi Tahun Baru" },
          ]}
          onChange={(v) => onPreviewSeason(v || null)}
        />
      </div>
    </div>

    <!-- Category Tabs -->
    <div class="mb-3 flex flex-wrap gap-1.5">
      {#each categories as cat}
        <button
          type="button"
          onclick={() => (themeCategory = cat)}
          class="rounded-full px-3 py-1 text-[11px] font-semibold transition"
          style={themeCategory === cat
            ? `background: ${theme.accent}; color: #fff;`
            : `background: ${theme.accentSoft}; color: ${theme.textPrimary};`}
        >
          {cat}
        </button>
      {/each}
    </div>

    <!-- 25 Theme Cards Grid -->
    <div class="retro-scroll grid max-h-64 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-5">
      {#each filteredThemes as t (t.id)}
        {@const active = t.id === theme.id}
        <button
          type="button"
          onclick={() => onSelectTheme(t.id)}
          class="group flex flex-col overflow-hidden rounded-xl border text-left transition hover:-translate-y-0.5"
          style={`border-color: ${active ? theme.accent : theme.widgetBorder}; box-shadow: ${
            active ? `0 0 0 2px ${theme.accent}` : "none"
          };`}
        >
          <div
            class="relative h-12 w-full"
            style={t.previewImage
              ? `background: url(${t.previewImage}) center 62% / cover no-repeat;`
              : `background: linear-gradient(135deg, ${t.bgGradient[0]}, ${t.bgGradient[1]}, ${t.bgGradient[2]});`}
          >
            {#if !t.previewImage}
              <div
                class="absolute inset-x-0 bottom-0 h-3"
                style={`background: ${t.deskColor};`}
              ></div>
            {/if}
            <span
              class="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full shadow"
              style={`background: ${t.accent};`}
            ></span>
          </div>
          <div class="px-2 py-1.5">
            <div class="truncate text-[11px] font-bold">{t.name}</div>
            <div class="truncate text-[9px]" style={`color: ${theme.textMuted};`}>
              {t.category}
            </div>
          </div>
        </button>
      {/each}
    </div>
  </div>
{:else if openPanel === "cat"}
  <div
    class="fixed bottom-16 left-1/2 z-50 w-80 -translate-x-1/2 rounded-2xl border p-4 shadow-2xl backdrop-blur-xl"
    style={`background: ${theme.widgetBg}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary};`}
  >
    <div class="mb-3 flex items-center justify-between">
      <h3 class="text-sm font-bold">Kucing Peliharaan</h3>
      <label class="flex items-center gap-1.5 text-xs font-medium">
        <input
          type="checkbox"
          checked={settings.cat.enabled}
          onchange={(e) =>
            onUpdateSettings({
              ...settings,
              cat: {
                ...settings.cat,
                enabled: (e.currentTarget as HTMLInputElement).checked,
              },
            })}
        />
        Aktif
      </label>
    </div>

    <div class="flex flex-col gap-3 text-xs">
      <div>
        <label for="cat-name-input" class="mb-1 block text-[11px] font-semibold opacity-75">
          Nama Kucing
        </label>
        <input
          id="cat-name-input"
          type="text"
          value={settings.cat.name}
          oninput={(e) =>
            onUpdateSettings({
              ...settings,
              cat: { ...settings.cat, name: (e.currentTarget as HTMLInputElement).value },
            })}
          class="w-full rounded-xl border px-3 py-1.5 text-xs outline-none"
          style={`border-color: ${theme.widgetBorder}; background: transparent; color: ${theme.textPrimary};`}
        />
      </div>

      <div>
        <div class="mb-1.5 text-[11px] font-semibold opacity-75">Warna Bulu</div>
        <div class="grid grid-cols-4 gap-1.5">
          {#each furOptions as f}
            <button
              type="button"
              onclick={() =>
                onUpdateSettings({
                  ...settings,
                  cat: { ...settings.cat, fur_preset: f.id },
                })}
              class="flex flex-col items-center gap-1 rounded-xl border p-1.5 text-[10px] font-medium transition"
              style={`border-color: ${
                settings.cat.fur_preset === f.id ? theme.accent : theme.widgetBorder
              }; background: ${
                settings.cat.fur_preset === f.id ? theme.accentSoft : "transparent"
              };`}
            >
              <span
                class="h-4 w-4 rounded-full border border-black/20"
                style={`background: ${f.dot};`}
              ></span>
              {f.label}
            </button>
          {/each}
        </div>
      </div>

      <label class="flex items-center justify-between">
        <span>Suara Meow saat dielus</span>
        <input
          type="checkbox"
          checked={settings.cat.sound_enabled}
          onchange={(e) =>
            onUpdateSettings({
              ...settings,
              cat: {
                ...settings.cat,
                sound_enabled: (e.currentTarget as HTMLInputElement).checked,
              },
            })}
        />
      </label>
    </div>
  </div>
{:else if openPanel === "widgets"}
  <div
    class="fixed bottom-16 left-1/2 z-50 w-72 -translate-x-1/2 rounded-2xl border p-4 shadow-2xl backdrop-blur-xl"
    style={`background: ${theme.widgetBg}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary};`}
  >
    <h3 class="mb-2.5 text-sm font-bold">Widget di Wallpaper</h3>
    <div class="flex flex-col gap-1.5">
      {#each widgetNames as w}
        {@const visible = settings.widget_positions[w.id]?.visible ?? true}
        <button
          type="button"
          onclick={() => onToggleWidget(w.id)}
          class="flex items-center justify-between rounded-xl border px-3 py-1.5 text-xs font-medium transition"
          style={`border-color: ${theme.widgetBorder}; background: ${
            visible ? theme.accentSoft : "transparent"
          };`}
        >
          <span>{w.label}</span>
          <span style={`color: ${theme.accent};`}>{visible ? "Tampil" : "Tersembunyi"}</span>
        </button>
      {/each}
    </div>
  </div>
{:else if openPanel === "settings"}
  <div
    class="fixed bottom-16 left-1/2 z-50 w-80 -translate-x-1/2 rounded-2xl border p-4 shadow-2xl backdrop-blur-xl"
    style={`background: ${theme.widgetBg}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary};`}
  >
    <h3 class="mb-3 text-sm font-bold">Pengaturan Desktop & Tampilan</h3>
    <div class="flex flex-col gap-3 text-xs">
      {#if isTauri}
        <div>
          <div class="mb-1 text-[11px] font-semibold opacity-75">Mode Wallpaper Windows</div>
          <div class="grid grid-cols-1 gap-1.5">
            {#each [
              { id: "interactive_desktop", label: "Desktop Interaktif (Belakang App, Bisa Klik)" },
              { id: "worker_w", label: "WorkerW Murni (Belakang Ikon Desktop)" },
              { id: "windowed", label: "Mode Jendela (Preview)" },
            ] as m}
              <button
                type="button"
                onclick={() => onChangeDesktopMode(m.id as DesktopMode)}
                class="rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-medium transition"
                style={`border-color: ${
                  settings.desktop_mode === m.id ? theme.accent : theme.widgetBorder
                }; background: ${
                  settings.desktop_mode === m.id ? theme.accentSoft : "transparent"
                };`}
              >
                {m.label}
              </button>
            {/each}
          </div>
        </div>
      {:else}
        <div
          class="rounded-xl border p-2.5 text-[11px] leading-relaxed"
          style={`border-color: ${theme.widgetBorder}; background: ${theme.accentSoft};`}
        >
          <div class="font-bold">Mode Lively Wallpaper / Web</div>
          <div class="opacity-80">
            Pastikan di Lively Wallpaper opsi <b>Wallpaper Input</b> diset ke <b>Mouse & Keyboard</b> agar sticky note & to-do bisa langsung diketik.
          </div>
        </div>
      {/if}

      <div class="flex items-center justify-between">
        <span class="flex items-center gap-1"><Clock class="h-3.5 w-3.5" /> Format Jam 24h</span>
        <input
          type="checkbox"
          checked={settings.clock_24h}
          onchange={(e) =>
            onUpdateSettings({
              ...settings,
              clock_24h: (e.currentTarget as HTMLInputElement).checked,
            })}
        />
      </div>

      <div class="flex items-center justify-between">
        <span>Gaya Jam</span>
        <ChoiceChips
          {theme}
          value={settings.clock_style}
          options={[
            { value: "auto", label: "Tema", title: "Ikut tema" },
            { value: "flip", label: "Flip" },
            { value: "analog", label: "Analog" },
            { value: "digital", label: "Digital" },
          ]}
          onChange={(v) => onUpdateSettings({ ...settings, clock_style: v })}
        />
      </div>

      <div class="flex items-center justify-between">
        <span class="flex items-center gap-1"><Volume2 class="h-3.5 w-3.5" /> Efek Partikel Cuaca</span>
        <input
          type="checkbox"
          checked={settings.show_particles}
          onchange={(e) =>
            onUpdateSettings({
              ...settings,
              show_particles: (e.currentTarget as HTMLInputElement).checked,
            })}
        />
      </div>

      <div class="flex items-center justify-between">
        <span>Auto-Pause saat Game/Fullscreen</span>
        <input
          type="checkbox"
          checked={settings.auto_pause_fullscreen}
          onchange={(e) =>
            onUpdateSettings({
              ...settings,
              auto_pause_fullscreen: (e.currentTarget as HTMLInputElement).checked,
            })}
        />
      </div>
    </div>
  </div>
{/if}

<!-- Floating Bottom Control Dock -->
<nav
  class="fixed bottom-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl border px-3 py-1.5 shadow-xl backdrop-blur-xl"
  style={`background: ${theme.widgetBg}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary};`}
>
  <button
    type="button"
    onclick={() => togglePanel("themes")}
    class="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition"
    style={openPanel === "themes" ? `background: ${theme.accent}; color: #fff;` : ""}
  >
    <Palette class="h-3.5 w-3.5" />
    <span class="hidden sm:inline">{theme.name}</span>
  </button>

  <button
    type="button"
    onclick={onAddStickyNote}
    class="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition hover:bg-black/10"
    title="Tambah Sticky Note Baru"
  >
    <StickyIcon class="h-3.5 w-3.5" style={`color: ${theme.accent};`} />
    <span class="hidden sm:inline">+ Sticky Note</span>
  </button>

  <button
    type="button"
    onclick={() => togglePanel("cat")}
    class="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition"
    style={openPanel === "cat" ? `background: ${theme.accent}; color: #fff;` : ""}
  >
    <Cat class="h-3.5 w-3.5" />
    <span class="hidden sm:inline">{settings.cat.name}</span>
  </button>

  <button
    type="button"
    onclick={() => togglePanel("widgets")}
    class="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition"
    style={openPanel === "widgets" ? `background: ${theme.accent}; color: #fff;` : ""}
  >
    <LayoutGrid class="h-3.5 w-3.5" />
    <span class="hidden md:inline">Widget</span>
  </button>

  <button
    type="button"
    onclick={() => togglePanel("settings")}
    class="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition"
    style={openPanel === "settings" ? `background: ${theme.accent}; color: #fff;` : ""}
  >
    <Monitor class="h-3.5 w-3.5" />
    <span class="hidden md:inline">Desktop</span>
  </button>

  {#if paused}
    <span class="rounded-lg bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
      Hemat Daya
    </span>
  {/if}
</nav>
