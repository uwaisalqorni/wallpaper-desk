<script lang="ts">
  import ChoiceChips from "./ChoiceChips.svelte";
  import {
    Cat,
    Clock,
    EyeOff,
    LayoutGrid,
    Monitor,
    PanelsLeftRight,
    StickyNote as StickyIcon,
  } from "lucide-svelte";
  import { getAutostart, setAutostart } from "../lib/ipc";
  import { RSI_THEME } from "../lib/themes";
  import type {
    AppSettings,
    CatFurPreset,
    DesktopMode,
    ThemeDefinition,
  } from "../lib/types";

  interface Props {
    theme: ThemeDefinition;
    settings: AppSettings;
    paused: boolean;
    isTauri?: boolean;
    onUpdateSettings: (next: AppSettings) => void;
    onToggleWidget: (widgetId: string) => void;
    onTidy: () => void;
    onQuiet: () => void;
    onAddStickyNote: () => void;
    onChangeDesktopMode: (mode: DesktopMode) => void;
  }

  let {
    theme,
    settings,
    paused,
    isTauri = true,
    onUpdateSettings,
    onToggleWidget,
    onTidy,
    onQuiet,
    onAddStickyNote,
    onChangeDesktopMode,
  }: Props = $props();

  let openPanel = $state<"cat" | "widgets" | "settings" | null>(null);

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
    { id: "prayer", label: "Jadwal Salat" },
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
{#if openPanel === "cat"}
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
      <button
        type="button"
        onclick={onTidy}
        class="mt-1 flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
        style={`background: ${RSI_THEME.accent};`}
        title="Kembalikan widget ke tepi kiri & kanan agar papan nama RS terlihat"
      >
        <PanelsLeftRight class="h-3.5 w-3.5" /> Rapikan posisi widget
      </button>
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
        <span>Jeda saat tertutup aplikasi layar penuh</span>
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

      {#if isTauri}
        <label class="flex items-center justify-between">
          <span>Nyala otomatis bersama Windows</span>
          {#await (settings.desktop_mode, getAutostart()) then on}
            <input
              type="checkbox"
              checked={on}
              onchange={async (e) => {
                const box = e.currentTarget as HTMLInputElement;
                // Tampilkan keadaan sebenarnya bila Windows menolak perubahan
                box.checked = await setAutostart(box.checked).catch(() => !box.checked);
              }}
            />
          {/await}
        </label>
      {/if}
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

  <button
    type="button"
    onclick={onQuiet}
    class="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition hover:bg-black/10"
    title="Sembunyikan semua widget"
  >
    <EyeOff class="h-3.5 w-3.5" />
    <span class="hidden md:inline">Tenang</span>
  </button>

  {#if paused}
    <span class="rounded-lg bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
      Hemat Daya
    </span>
  {/if}
</nav>
