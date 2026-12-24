<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { listen } from "@tauri-apps/api/event";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { Eye, Minimize2, MonitorUp, X } from "lucide-svelte";

  import CalendarWidget from "./components/CalendarWidget.svelte";
  import ClockWidget from "./components/ClockWidget.svelte";
  import DockPanel from "./components/DockPanel.svelte";
  import HospitalControls from "./components/HospitalControls.svelte";
  import HospitalScene from "./components/HospitalScene.svelte";
  import JournalWidget from "./components/JournalWidget.svelte";
  import PetCat from "./components/PetCat.svelte";
  import PomodoroWidget from "./components/PomodoroWidget.svelte";
  import PrayerWidget from "./components/PrayerWidget.svelte";
  import StickyNoteItem from "./components/StickyNoteItem.svelte";
  import TodoWidget from "./components/TodoWidget.svelte";
  import WidgetFrame from "./components/WidgetFrame.svelte";

  import { playReminderChime, unlockAudio } from "./lib/audio";
  import { clock, dateKey } from "./lib/clock.svelte";
  import { toHijriJS } from "./lib/hijri";
  import { seasonGreeting } from "./lib/rsi/season";
  import logoRsi from "./assets/rsi/logo.png?inline";
  import * as ipc from "./lib/ipc";
  import { AUTO, migrateLayout, resolvePosition, tidyPositions, WIDGET_IDS } from "./lib/layout";
  import {
    configurePomodoro,
    formatMs,
    initPomodoro,
    PHASE_LABEL,
    pomo,
    togglePomodoro,
  } from "./lib/pomodoro.svelte";
  import {
    rsi,
    updateRsi,
    type CrowdLevel,
    type LightsMode,
    type Quality,
    type TimeMode,
    type WeatherMode,
  } from "./lib/rsi/state.svelte";
  import { RSI_THEME } from "./lib/themes";
  import type {
    AppSettings,
    CalendarEvent,
    CatFurPreset,
    DesktopMode,
    JournalEntry,
    RetroDeskSnapshot,
    SeasonalResolution,
    StickyNote,
    TodoItem,
  } from "./lib/types";

  let snapshot = $state<RetroDeskSnapshot | null>(null);
  let seasonInfo = $state<SeasonalResolution | null>(null);
  let systemPaused = $state(false);
  let statusToast = $state<string | null>(null);
  let celebrateSignal = $state(0);
  let zOrder = $state<Record<string, number>>({
    clock: 20,
    prayer: 25,
    todo: 21,
    pomodoro: 22,
    calendar: 23,
    journal: 24,
  });
  let topZ = 30;

  const isTauri =
    typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

  onMount(() => {
    void (async () => {
      const loaded = await ipc.getSnapshot();
      const migrated = migrateLayout(loaded, window.innerHeight);
      snapshot = loaded;
      if (migrated) {
        await ipc.saveSettings(loaded.settings);
        await ipc.saveStickyNotes(loaded.sticky_notes);
      }
      seasonInfo = await ipc.getSeasonalResolution(null);
      initPomodoro(snapshot.settings.pomodoro, {
        onFocusComplete: (minutes) => void handlePomodoroComplete(minutes),
        onPhaseEnd: (ended, next, auto) => {
          showToast(
            ended === "focus"
              ? `🍅 Sesi fokus selesai! Waktunya ${PHASE_LABEL[next].toLowerCase()}${auto ? " (otomatis dimulai)" : ""}.`
              : `⏰ ${PHASE_LABEL[ended]} selesai. Ayo fokus lagi!`,
          );
        },
      });
    })();

    // Izinkan audio (alarm, pengingat) setelah interaksi pertama
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });

    // Lively meneruskan klik ke wallpaper sebagai event sintetis yang kadang
    // tidak memindahkan fokus. Pastikan kolom teks yang diklik benar-benar fokus.
    const focusFix = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      const field = t?.closest?.(
        'input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea',
      ) as HTMLInputElement | HTMLTextAreaElement | null;
      if (!field || field.disabled) return;
      window.focus();
      requestAnimationFrame(() => {
        if (document.activeElement !== field) field.focus({ preventScroll: true });
      });
    };
    window.addEventListener("pointerdown", focusFix, true);
    // Simpan perubahan yang tertunda sebelum wallpaper ditutup/dimuat ulang
    const flushAll = () => {
      flushNotes();
      flushSettings();
    };
    window.addEventListener("pagehide", flushAll);

    // Register Lively Wallpaper property & playback hooks
    const furPresets: CatFurPreset[] = [
      "oren",
      "tuxedo",
      "putih",
      "abu",
      "calico",
      "hitam",
      "siamese",
    ];
    const w = window as unknown as {
      livelyPropertyListener?: (name: string, val: unknown) => void;
      livelyWallpaperPlaybackChanged?: (data: { IsPaused?: boolean }) => void;
    };

    const rsiTimes: TimeMode[] = ["auto", "pagi", "siang", "sore", "senja", "malam", "demo"];
    const rsiWeathers: WeatherMode[] = ["auto", "cerah", "berawan", "hujan", "badai", "kabut"];
    const rsiLights: LightsMode[] = ["auto", "on", "off"];
    const rsiCrowds: CrowdLevel[] = ["sepi", "normal", "ramai"];
    const rsiQualities: Quality[] = ["hemat", "seimbang", "tinggi"];

    w.livelyPropertyListener = (name: string, val: unknown) => {
      // Properti tema RSI Gondanglegi (tidak butuh snapshot)
      if (name === "rsiTime" && typeof val === "number" && rsiTimes[val]) {
        updateRsi({ time: rsiTimes[val] });
        return;
      }
      if (name === "rsiWeather" && typeof val === "number" && rsiWeathers[val]) {
        updateRsi({ weather: rsiWeathers[val] });
        return;
      }
      if (name === "rsiLights" && typeof val === "number" && rsiLights[val]) {
        updateRsi({ lights: rsiLights[val] });
        return;
      }
      if (name === "rsiCrowd" && typeof val === "number" && rsiCrowds[val]) {
        updateRsi({ crowd: rsiCrowds[val] });
        return;
      }
      if (name === "rsiQuality" && typeof val === "number" && rsiQualities[val]) {
        updateRsi({ quality: rsiQualities[val] });
        return;
      }
      if (name === "rsiPeople" && typeof val === "boolean") {
        updateRsi({ people: val });
        return;
      }
      if (name === "rsiVehicles" && typeof val === "boolean") {
        updateRsi({ vehicles: val });
        return;
      }
      if (name === "rsiSeasonal" && typeof val === "boolean") {
        updateRsi({ seasonal: val });
        return;
      }
      if (!snapshot) return;
      const cur = snapshot.settings;
      if (name === "catEnabled" && typeof val === "boolean") {
        void updateSettings({ ...cur, cat: { ...cur.cat, enabled: val } });
      } else if (name === "catName" && typeof val === "string" && val.trim()) {
        void updateSettings({ ...cur, cat: { ...cur.cat, name: val.trim() } });
      } else if (name === "catFur" && typeof val === "number") {
        const fur = furPresets[val];
        if (fur) {
          void updateSettings({ ...cur, cat: { ...cur.cat, fur_preset: fur } });
        }
      } else if (name === "clock24h" && typeof val === "boolean") {
        void updateSettings({ ...cur, clock_24h: val });
      }
    };

    w.livelyWallpaperPlaybackChanged = (data: { IsPaused?: boolean }) => {
      systemPaused = Boolean(data?.IsPaused);
    };

    let unlistenPower: (() => void) | undefined;
    let unlistenMode: (() => void) | undefined;

    if (isTauri) {
      void listen<{ paused: boolean; reason: string }>(
        "retrodesk://power-state",
        (ev) => {
          systemPaused = ev.payload.paused;
        },
      ).then(async (fn) => {
        unlistenPower = fn;
        // Dibuka saat aplikasi lain sudah menutupi layar: tidak ada kejadian baru
        systemPaused = await ipc.getPowerPaused();
      });

      void listen<DesktopMode>("retrodesk://desktop-mode-changed", (ev) => {
        if (snapshot) {
          snapshot.settings = { ...snapshot.settings, desktop_mode: ev.payload };
        }
      }).then((fn) => (unlistenMode = fn));
    }

    return () => {
      window.removeEventListener("pagehide", flushAll);
      window.removeEventListener("pointerdown", focusFix, true);
      flushAll();
      unlistenPower?.();
      unlistenMode?.();
      delete w.livelyPropertyListener;
      delete w.livelyWallpaperPlaybackChanged;
    };
  });

  function showToast(msg: string, ms = 3600) {
    statusToast = msg;
    setTimeout(() => {
      if (statusToast === msg) statusToast = null;
    }, ms);
  }

  // ---- Pomodoro mengikuti pengaturan ----
  $effect(() => {
    const p = snapshot?.settings.pomodoro;
    if (p) configurePomodoro(p);
  });

  // ---- Pergantian hari: perbarui tanggal Hijriah & tema musiman ----
  const todayKey = $derived(dateKey(clock.now));
  let lastDay = "";
  $effect(() => {
    const t = todayKey;
    if (lastDay && t !== lastDay && snapshot) {
      void ipc.getSeasonalResolution(null).then((r) => (seasonInfo = r));
    }
    lastDay = t;
  });

  // ---- Hari besar: samakan koreksi Hijriah, tampilkan ucapan sekali sehari ----
  const hijriOffset = $derived(snapshot?.settings.hijri_offset_days ?? 0);
  $effect(() => {
    rsi.hijriOffset = hijriOffset;
  });
  const GREETED_KEY = "retrodesk_rsi_greeted_v1";
  $effect(() => {
    const t = todayKey;
    if (!snapshot || !rsi.settings.seasonal) return;
    const now = new Date(`${t}T12:00:00`);
    const text = seasonGreeting(now, toHijriJS(now, hijriOffset));
    if (!text || localStorage.getItem(GREETED_KEY) === t) return;
    localStorage.setItem(GREETED_KEY, t);
    untrack(() => showToast(text, 20000));
  });

  // ---- Pengingat agenda: 10 menit sebelum & saat mulai ----
  const reminded = new Set<string>();
  const minuteKey = $derived(
    `${todayKey} ${String(clock.now.getHours()).padStart(2, "0")}:${String(clock.now.getMinutes()).padStart(2, "0")}`,
  );
  $effect(() => {
    const mk = minuteKey;
    const evs = snapshot?.calendar_events;
    if (!evs) return;
    const now = new Date(mk.replace(" ", "T") + ":00");
    for (const ev of evs) {
      if (ev.date !== todayKey || !ev.start_time) continue;
      const start = new Date(`${ev.date}T${ev.start_time}:00`);
      const mins = Math.round((start.getTime() - now.getTime()) / 60000);
      const tag = mins <= 0 ? "now" : "soon";
      const id = `${ev.id}@${ev.date}${ev.start_time}:${tag}`;
      if ((mins === 10 || mins === 0) && !reminded.has(id)) {
        reminded.add(id);
        if (mins === 10) showToast(`🔔 10 menit lagi: ${ev.title} (${ev.start_time})`, 8000);
        else showToast(`📅 Sekarang: ${ev.title}${ev.location ? ` · ${ev.location}` : ""}`, 10000);
        if (snapshot?.settings.pomodoro.sound_enabled !== false) playReminderChime();
      }
    }
  });

  // ---- Penyimpanan tertunda (hindari tulis disk di setiap gerakan mouse) ----
  let notesTimer: ReturnType<typeof setTimeout> | null = null;
  function scheduleNotesSave() {
    if (notesTimer) clearTimeout(notesTimer);
    notesTimer = setTimeout(flushNotes, 500);
  }
  function flushNotes() {
    if (!notesTimer) return;
    clearTimeout(notesTimer);
    notesTimer = null;
    if (snapshot) void ipc.saveStickyNotes($state.snapshot(snapshot.sticky_notes));
  }

  let settingsTimer: ReturnType<typeof setTimeout> | null = null;
  function scheduleSettingsSave() {
    if (settingsTimer) clearTimeout(settingsTimer);
    settingsTimer = setTimeout(flushSettings, 400);
  }
  function flushSettings() {
    if (!settingsTimer) return;
    clearTimeout(settingsTimer);
    settingsTimer = null;
    if (snapshot) {
      void ipc.saveSettings($state.snapshot(snapshot.settings)).then((r) => (seasonInfo = r));
    }
  }

  // ---- Susunan otomatis: widget yang tertimpa didorong ke bawah widget di atasnya ----
  let viewW = $state(window.innerWidth);
  const windowed = $derived(isTauri && snapshot?.settings.desktop_mode === "windowed");
  // Mode jendela punya bilah judul di atas
  const basePos = $derived(
    Object.fromEntries(
      WIDGET_IDS.map((id) => {
        const p = resolvePosition(id, snapshot?.settings.widget_positions[id], viewW, windowed ? 56 : 24);
        return [id, windowed ? { x: p.x, y: Math.max(54, p.y) } : p];
      }),
    ),
  );
  let widgetSizes = $state<Record<string, { w: number; h: number }>>({});
  let draggingWidget = $state<string | null>(null);

  function measureWidget(id: string, w: number, h: number) {
    const cur = widgetSizes[id];
    if (!cur || Math.abs(cur.w - w) > 1 || Math.abs(cur.h - h) > 1) {
      widgetSizes = { ...widgetSizes, [id]: { w, h } };
    }
  }

  const layoutY = $derived.by(() => {
    const out: Record<string, number> = {};
    const pos = snapshot?.settings.widget_positions;
    if (!pos) return out;
    const items = WIDGET_IDS.filter((id) => pos[id]?.visible ?? true)
      .map((id) => ({
        id,
        x: basePos[id].x,
        y: basePos[id].y,
        w: widgetSizes[id]?.w ?? 300,
        h: widgetSizes[id]?.h ?? 0,
      }))
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const placed: typeof items = [];
    const GAP = 12;
    for (const it of items) {
      let y = it.y;
      if (it.id !== draggingWidget) {
        for (let guard = 0, moved = true; moved && guard < 8; guard++) {
          moved = false;
          for (const p of placed) {
            const overlapX = it.x < p.x + p.w - 8 && p.x < it.x + it.w - 8;
            if (overlapX && p.y <= y && y < p.y + p.h + GAP) {
              y = p.y + p.h + GAP;
              moved = true;
            }
          }
        }
      }
      placed.push({ ...it, y });
      out[it.id] = y;
    }
    return out;
  });

  function bringToFront(key: string) {
    if (zOrder[key] === topZ) return;
    topZ += 1;
    zOrder = { ...zOrder, [key]: topZ };
  }

  // Tema dinamis: palet widget ikut gelap saat adegan RS sedang malam
  const activeTheme = $derived(
    rsi.status.isNight ? { ...RSI_THEME, ...RSI_THEME.nightVariant } : RSI_THEME,
  );

  const effectivePaused = $derived(
    Boolean(snapshot?.settings.auto_pause_fullscreen && systemPaused),
  );

  async function updateSettings(next: AppSettings) {
    if (!snapshot) return;
    if (settingsTimer) {
      clearTimeout(settingsTimer);
      settingsTimer = null;
    }
    snapshot.settings = next;
    seasonInfo = await ipc.saveSettings($state.snapshot(next));
  }

  function updateWidgetPos(
    widgetId: string,
    patch: Partial<{ x: number; y: number; visible: boolean; collapsed: boolean }>,
  ) {
    if (!snapshot) return;
    const prev = snapshot.settings.widget_positions[widgetId] ?? {
      x: AUTO,
      y: AUTO,
      visible: true,
      collapsed: false,
    };
    const nextPositions = {
      ...snapshot.settings.widget_positions,
      [widgetId]: { ...prev, ...patch },
    };
    snapshot.settings = { ...snapshot.settings, widget_positions: nextPositions };
    scheduleSettingsSave();
  }

  async function handleTodosChange(todos: TodoItem[]) {
    if (!snapshot) return;
    snapshot.todos = todos;
    await ipc.saveTodos(todos);
  }

  async function handlePomodoroComplete(minutes: number) {
    if (!snapshot) return;
    celebrateSignal += 1;
    snapshot.daily_stats = await ipc.recordPomodoro(minutes);
  }

  async function handleSaveJournal(entry: JournalEntry) {
    if (!snapshot) return;
    snapshot.journal_entries = await ipc.saveJournalEntry(entry);
  }

  async function handleAddStickyNote() {
    if (!snapshot) return;
    const palette = activeTheme.stickyPalette;
    const color = palette[snapshot.sticky_notes.length % palette.length];
    const note: StickyNote = {
      id: `note-${Date.now()}`,
      text: "",
      color,
      x: 352 + (snapshot.sticky_notes.length % 5) * 32,
      y: 36 + (snapshot.sticky_notes.length % 4) * 28,
      width: 200,
      height: 145,
      rotation: (Math.random() - 0.5) * 5,
      pinned: false,
    };
    snapshot.sticky_notes = [...snapshot.sticky_notes, note];
    bringToFront(note.id);
    flushNotes();
    await ipc.saveStickyNotes($state.snapshot(snapshot.sticky_notes));
  }

  async function handleUpdateStickyNote(next: StickyNote) {
    if (!snapshot) return;
    snapshot.sticky_notes = snapshot.sticky_notes.map((n) =>
      n.id === next.id ? next : n,
    );
    scheduleNotesSave();
  }

  async function handleDeleteStickyNote(id: string) {
    if (!snapshot) return;
    snapshot.sticky_notes = snapshot.sticky_notes.filter((n) => n.id !== id);
    if (notesTimer) clearTimeout(notesTimer);
    notesTimer = null;
    await ipc.saveStickyNotes($state.snapshot(snapshot.sticky_notes));
  }

  async function handleAddEvent(ev: CalendarEvent, pushToGoogle: boolean) {
    if (!snapshot) return;
    if (pushToGoogle) {
      snapshot.calendar_events = await ipc.createGoogleCalendarEvent(ev);
      showToast("Agenda ditambahkan & disinkronkan ke Google Calendar");
    } else {
      snapshot.calendar_events = [...snapshot.calendar_events, ev];
      await ipc.saveCalendarEvents(snapshot.calendar_events);
    }
  }

  async function handleImportEvents(imported: CalendarEvent[]) {
    if (!snapshot) return;
    const existingIds = new Set(snapshot.calendar_events.map((e) => e.id));
    const merged = [
      ...snapshot.calendar_events,
      ...imported.filter((e) => !existingIds.has(e.id)),
    ];
    snapshot.calendar_events = merged;
    await ipc.saveCalendarEvents(merged);
  }

  async function handleUpdateLocalEvent(ev: CalendarEvent) {
    if (!snapshot) return;
    snapshot.calendar_events = snapshot.calendar_events.map((e) => (e.id === ev.id ? ev : e));
    await ipc.saveCalendarEvents($state.snapshot(snapshot.calendar_events));
  }

  async function handleDeleteLocalEvent(id: string) {
    if (!snapshot) return;
    snapshot.calendar_events = snapshot.calendar_events.filter(
      (e) => e.id !== id,
    );
    await ipc.saveCalendarEvents(snapshot.calendar_events);
  }

  async function handleConnectGoogle(
    clientId: string,
    clientSecret: string | null,
  ) {
    if (!snapshot) return;
    const email = await ipc.connectGoogleCalendar(clientId, clientSecret);
    snapshot.settings = { ...snapshot.settings, gcal_client_id: clientId };
    snapshot.gcal_connected = true;
    snapshot.gcal_email = email;
    snapshot.calendar_events = await ipc.syncGoogleCalendar();
    showToast("Terhubung ke Google Calendar!");
  }

  async function handleSyncGoogle() {
    if (!snapshot) return;
    snapshot.calendar_events = await ipc.syncGoogleCalendar();
    showToast("Kalender diperbarui dari Google Calendar");
  }

  async function handleDisconnectGoogle() {
    if (!snapshot) return;
    snapshot.calendar_events = await ipc.disconnectGoogleCalendar();
    snapshot.gcal_connected = false;
    snapshot.gcal_email = null;
    showToast("Koneksi Google Calendar diputus");
  }

  async function handleChangeDesktopMode(mode: DesktopMode) {
    if (!snapshot) return;
    try {
      const msg = await ipc.setDesktopMode(mode);
      snapshot.settings = { ...snapshot.settings, desktop_mode: mode };
      showToast(msg);
    } catch (err) {
      showToast(String(err));
    }
  }

  async function minimizeWindow() {
    if (isTauri) await getCurrentWindow().minimize();
  }

  async function closeWindow() {
    if (isTauri) await getCurrentWindow().close();
  }
</script>

<svelte:window bind:innerWidth={viewW} />

{#if snapshot}
  <main class="lite-fx relative h-screen w-screen overflow-hidden">
    <!-- Adegan RSI Gondanglegi (three.js) -->
    <HospitalScene paused={effectivePaused} />
    <!-- Windowed Preview Top Bar (only in Tauri Windowed mode; hidden in Desktop/Lively mode) -->
    {#if isTauri && snapshot.settings.desktop_mode === "windowed"}
      <header
        data-tauri-drag-region
        class="fixed top-2 right-3 left-3 z-50 flex items-center justify-between rounded-xl border px-3 py-1.5 text-xs backdrop-blur-md"
        style={`background: ${activeTheme.widgetBg}; border-color: ${activeTheme.widgetBorder}; color: ${activeTheme.textPrimary};`}
      >
        <div data-tauri-drag-region class="flex items-center gap-2 font-bold">
          <img src={logoRsi} alt="" class="h-5 w-5 object-contain" draggable="false" />
          RetroDesk Pack
          {#if seasonInfo?.season_reason}
            <span
              class="rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={`background: ${activeTheme.accentSoft}; color: ${activeTheme.accent};`}
            >
              {seasonInfo.season_reason}
            </span>
          {/if}
        </div>
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            onclick={() => handleChangeDesktopMode("interactive_desktop")}
            class="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white transition hover:opacity-90"
            style={`background: ${activeTheme.accent};`}
            title="Sematkan ke Desktop Windows (di belakang semua jendela)"
          >
            <MonitorUp class="h-3.5 w-3.5" /> Jadikan Wallpaper
          </button>
          {#if isTauri}
            <button
              type="button"
              onclick={minimizeWindow}
              class="rounded-lg p-1 opacity-70 hover:bg-black/10 hover:opacity-100"
            >
              <Minimize2 class="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onclick={closeWindow}
              class="rounded-lg p-1 opacity-70 hover:bg-red-500/20 hover:text-red-500 hover:opacity-100"
            >
              <X class="h-3.5 w-3.5" />
            </button>
          {/if}
        </div>
      </header>
    {/if}

    <!-- Mode Tenang hanya menyembunyikan: ketikan yang belum tersimpan tidak hilang -->
    <div class={rsi.settings.quiet ? "hidden" : "contents"}>
    <HospitalControls
      theme={activeTheme}
      {hijriOffset}
      onHijriOffset={(hijri_offset_days) =>
        snapshot && void updateSettings({ ...snapshot.settings, hijri_offset_days })}
    />

    <!-- Interactive Widgets -->
    {#if snapshot.settings.widget_positions.clock?.visible ?? true}
      {@const pos = snapshot.settings.widget_positions.clock ?? { x: AUTO, y: AUTO, visible: true, collapsed: false }}
      <WidgetFrame
        id="clock"
        title="Jam & Tanggal"
        x={basePos.clock.x}
        y={layoutY.clock ?? basePos.clock.y}
        collapsed={pos.collapsed}
        zIndex={zOrder.clock ?? 20}
        widthClass="w-76"
        theme={activeTheme}
        onMove={(x, y) => updateWidgetPos("clock", { x, y })}
        onToggleCollapse={() => updateWidgetPos("clock", { collapsed: !pos.collapsed })}
        onHide={() => updateWidgetPos("clock", { visible: false })}
        onFocus={() => bringToFront("clock")}
        onMeasure={(w, h) => measureWidget("clock", w, h)}
        onDragChange={(d) => (draggingWidget = d ? "clock" : null)}
      >
        <ClockWidget
          theme={activeTheme}
          clock24h={snapshot.settings.clock_24h}
          clockStyleOverride={snapshot.settings.clock_style}
          hijri={seasonInfo?.hijri ?? null}
          events={snapshot.calendar_events}
        />
      </WidgetFrame>
    {/if}

    {#if snapshot.settings.widget_positions.prayer?.visible ?? true}
      {@const pos = snapshot.settings.widget_positions.prayer ?? { x: AUTO, y: AUTO, visible: true, collapsed: false }}
      <WidgetFrame
        id="prayer"
        title="Jadwal Salat"
        x={basePos.prayer.x}
        y={layoutY.prayer ?? basePos.prayer.y}
        collapsed={pos.collapsed}
        zIndex={zOrder.prayer ?? 25}
        widthClass="w-76"
        theme={activeTheme}
        onMove={(x, y) => updateWidgetPos("prayer", { x, y })}
        onToggleCollapse={() => updateWidgetPos("prayer", { collapsed: !pos.collapsed })}
        onHide={() => updateWidgetPos("prayer", { visible: false })}
        onFocus={() => bringToFront("prayer")}
        onMeasure={(w, h) => measureWidget("prayer", w, h)}
        onDragChange={(d) => (draggingWidget = d ? "prayer" : null)}
      >
        <PrayerWidget theme={activeTheme} />
      </WidgetFrame>
    {/if}

    {#if snapshot.settings.widget_positions.todo?.visible ?? true}
      {@const pos = snapshot.settings.widget_positions.todo ?? { x: AUTO, y: AUTO, visible: true, collapsed: false }}
      <WidgetFrame
        id="todo"
        title="To-Do List"
        x={basePos.todo.x}
        y={layoutY.todo ?? basePos.todo.y}
        collapsed={pos.collapsed}
        zIndex={zOrder.todo ?? 21}
        widthClass="w-76"
        theme={activeTheme}
        onMove={(x, y) => updateWidgetPos("todo", { x, y })}
        onToggleCollapse={() => updateWidgetPos("todo", { collapsed: !pos.collapsed })}
        onHide={() => updateWidgetPos("todo", { visible: false })}
        onFocus={() => bringToFront("todo")}
        onMeasure={(w, h) => measureWidget("todo", w, h)}
        onDragChange={(d) => (draggingWidget = d ? "todo" : null)}
      >
        <TodoWidget
          theme={activeTheme}
          todos={snapshot.todos}
          onChange={handleTodosChange}
          onAllDone={() => {
            celebrateSignal += 1;
            showToast("🎉 Semua tugas selesai. Hebat!");
          }}
        />
      </WidgetFrame>
    {/if}

    {#if snapshot.settings.widget_positions.pomodoro?.visible ?? true}
      {@const pos = snapshot.settings.widget_positions.pomodoro ?? { x: AUTO, y: AUTO, visible: true, collapsed: false }}
      <WidgetFrame
        id="pomodoro"
        title="Timer Pomodoro"
        x={basePos.pomodoro.x}
        y={layoutY.pomodoro ?? basePos.pomodoro.y}
        collapsed={pos.collapsed}
        zIndex={zOrder.pomodoro ?? 22}
        widthClass="w-80"
        theme={activeTheme}
        onMove={(x, y) => updateWidgetPos("pomodoro", { x, y })}
        onToggleCollapse={() => updateWidgetPos("pomodoro", { collapsed: !pos.collapsed })}
        onHide={() => updateWidgetPos("pomodoro", { visible: false })}
        onFocus={() => bringToFront("pomodoro")}
        onMeasure={(w, h) => measureWidget("pomodoro", w, h)}
        onDragChange={(d) => (draggingWidget = d ? "pomodoro" : null)}
      >
        {#snippet headerExtra()}
          {#if pomo.running || !pomo.fresh}
            <button
              type="button"
              onclick={togglePomodoro}
              title={pomo.running ? "Jeda" : "Lanjutkan"}
              class="rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums"
              style={`background: ${activeTheme.accentSoft}; color: ${activeTheme.accent};`}
            >
              {pomo.running ? "▶" : "❚❚"} {formatMs(pomo.remainingMs)}
            </button>
          {/if}
        {/snippet}
        <PomodoroWidget
          theme={activeTheme}
          settings={snapshot.settings.pomodoro}
          dailyStats={snapshot.daily_stats}
          onUpdateSettings={(pomodoro) =>
            snapshot && updateSettings({ ...snapshot.settings, pomodoro })}
        />
      </WidgetFrame>
    {/if}

    {#if snapshot.settings.widget_positions.journal?.visible ?? true}
      {@const pos = snapshot.settings.widget_positions.journal ?? { x: AUTO, y: AUTO, visible: true, collapsed: false }}
      <WidgetFrame
        id="journal"
        title="Progress & Jurnal"
        x={basePos.journal.x}
        y={layoutY.journal ?? basePos.journal.y}
        collapsed={pos.collapsed}
        zIndex={zOrder.journal ?? 23}
        widthClass="w-80"
        theme={activeTheme}
        onMove={(x, y) => updateWidgetPos("journal", { x, y })}
        onToggleCollapse={() => updateWidgetPos("journal", { collapsed: !pos.collapsed })}
        onHide={() => updateWidgetPos("journal", { visible: false })}
        onFocus={() => bringToFront("journal")}
        onMeasure={(w, h) => measureWidget("journal", w, h)}
        onDragChange={(d) => (draggingWidget = d ? "journal" : null)}
      >
        <JournalWidget
          theme={activeTheme}
          todos={snapshot.todos}
          dailyStats={snapshot.daily_stats}
          journalEntries={snapshot.journal_entries}
          dailyTarget={snapshot.settings.pomodoro.daily_target ?? 4}
          onSaveJournal={handleSaveJournal}
        />
      </WidgetFrame>
    {/if}

    {#if snapshot.settings.widget_positions.calendar?.visible ?? true}
      {@const pos = snapshot.settings.widget_positions.calendar ?? { x: AUTO, y: AUTO, visible: true, collapsed: false }}
      <WidgetFrame
        id="calendar"
        title="Kalender & Agenda"
        x={basePos.calendar.x}
        y={layoutY.calendar ?? basePos.calendar.y}
        collapsed={pos.collapsed}
        zIndex={zOrder.calendar ?? 24}
        widthClass="w-80"
        theme={activeTheme}
        onMove={(x, y) => updateWidgetPos("calendar", { x, y })}
        onToggleCollapse={() => updateWidgetPos("calendar", { collapsed: !pos.collapsed })}
        onHide={() => updateWidgetPos("calendar", { visible: false })}
        onFocus={() => bringToFront("calendar")}
        onMeasure={(w, h) => measureWidget("calendar", w, h)}
        onDragChange={(d) => (draggingWidget = d ? "calendar" : null)}
      >
        <CalendarWidget
          theme={activeTheme}
          events={snapshot.calendar_events}
          gcalConnected={snapshot.gcal_connected}
          gcalEmail={snapshot.gcal_email}
          clientId={snapshot.settings.gcal_client_id}
          {isTauri}
          hijriOffset={snapshot.settings.hijri_offset_days}
          onAddEvent={handleAddEvent}
          onUpdateLocalEvent={handleUpdateLocalEvent}
          onImportEvents={handleImportEvents}
          onDeleteLocalEvent={handleDeleteLocalEvent}
          onConnectGoogle={handleConnectGoogle}
          onSyncGoogle={handleSyncGoogle}
          onDisconnectGoogle={handleDisconnectGoogle}
        />
      </WidgetFrame>
    {/if}

    <!-- Free-roaming Sticky Notes -->
    {#each snapshot.sticky_notes as note (note.id)}
      <StickyNoteItem
        {note}
        palette={activeTheme.stickyPalette}
        zIndex={zOrder[note.id] ?? 26}
        onUpdate={handleUpdateStickyNote}
        onDelete={handleDeleteStickyNote}
        onFocus={() => bringToFront(note.id)}
      />
    {/each}

    <!-- Interactive Pet Cat on Desk -->
    <PetCat
      cat={snapshot.settings.cat}
      theme={activeTheme}
      paused={effectivePaused}
      {celebrateSignal}
      onMoveX={(x_percent) =>
        snapshot &&
        updateSettings({
          ...snapshot.settings,
          cat: { ...snapshot.settings.cat, x_percent },
        })}
    />

    <!-- Bottom Control Dock -->
    <DockPanel
      theme={activeTheme}
      settings={snapshot.settings}
      paused={effectivePaused}
      {isTauri}
      onUpdateSettings={updateSettings}
      onToggleWidget={(wid) => {
        const cur = snapshot?.settings.widget_positions[wid];
        updateWidgetPos(wid, { visible: !(cur?.visible ?? true) });
      }}
      onTidy={() =>
        snapshot &&
        updateSettings({
          ...snapshot.settings,
          widget_positions: tidyPositions(snapshot.settings.widget_positions, window.innerHeight),
        })}
      onQuiet={() => updateRsi({ quiet: true })}
      onAddStickyNote={handleAddStickyNote}
      onChangeDesktopMode={handleChangeDesktopMode}
    />

    </div>

    {#if rsi.settings.quiet}
      <button
        type="button"
        onclick={() => updateRsi({ quiet: false })}
        class="fixed bottom-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold opacity-50 transition hover:opacity-100"
        style={`background: ${activeTheme.widgetBg}; border-color: ${activeTheme.widgetBorder}; color: ${activeTheme.textPrimary};`}
      >
        <Eye class="h-3.5 w-3.5" /> Tampilkan widget
      </button>
    {/if}

    <!-- Status Toast -->
    {#if statusToast}
      <div
        class="fixed top-14 left-1/2 z-50 -translate-x-1/2 rounded-full border px-4 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-md"
        style={`background: ${activeTheme.widgetBg}; border-color: ${activeTheme.accent}; color: ${activeTheme.textPrimary};`}
      >
        {statusToast}
      </div>
    {/if}
  </main>
{/if}
