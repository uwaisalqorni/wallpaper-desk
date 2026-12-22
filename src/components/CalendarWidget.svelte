<script lang="ts">
  import {
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Clock,
    Cloud,
    MapPin,
    Pencil,
    Plus,
    RefreshCw,
    Trash2,
    Unlink,
    Upload,
  } from "lucide-svelte";
  import { untrack } from "svelte";
  import { addDays, clock, dateKey, parseKey } from "../lib/clock.svelte";
  import { toHijriJS } from "../lib/hijri";
  import { holidayOn, holidaysForYear } from "../lib/holidays";
  import { parseIcsEvents } from "../lib/ics";
  import type { CalendarEvent, ThemeDefinition } from "../lib/types";

  interface Props {
    theme: ThemeDefinition;
    events: CalendarEvent[];
    gcalConnected: boolean;
    gcalEmail: string | null;
    clientId: string;
    isTauri?: boolean;
    hijriOffset?: number;
    onAddEvent: (ev: CalendarEvent, pushToGoogle: boolean) => Promise<void>;
    onUpdateLocalEvent: (ev: CalendarEvent) => Promise<void>;
    onImportEvents: (events: CalendarEvent[]) => Promise<void>;
    onDeleteLocalEvent: (id: string) => void;
    onConnectGoogle: (clientId: string, clientSecret: string | null) => Promise<void>;
    onSyncGoogle: () => Promise<void>;
    onDisconnectGoogle: () => Promise<void>;
  }

  let {
    theme,
    events,
    gcalConnected,
    gcalEmail,
    clientId,
    isTauri = true,
    hijriOffset = 0,
    onAddEvent,
    onUpdateLocalEvent,
    onImportEvents,
    onDeleteLocalEvent,
    onConnectGoogle,
    onSyncGoogle,
    onDisconnectGoogle,
  }: Props = $props();

  const todayStr = $derived(dateKey(clock.now));

  const init = new Date();
  let viewYear = $state(init.getFullYear());
  let viewMonth = $state(init.getMonth()); // 0..11
  let selectedDate = $state(dateKey(init));

  // Form tambah/edit
  let showForm = $state(false);
  let editingId = $state<string | null>(null);
  let fTitle = $state("");
  let fAllDay = $state(false);
  let fStart = $state("09:00");
  let fEnd = $state("10:00");
  let fLocation = $state("");
  let pushGoogle = $state(false);

  let showGcalSetup = $state(false);
  let clientIdInput = $state("");
  let clientSecretInput = $state("");
  let busyMsg = $state<string | null>(null);
  let errMsg = $state<string | null>(null);

  $effect(() => {
    if (clientId && !clientIdInput) clientIdInput = clientId;
  });

  // Lewat tengah malam: bila sedang melihat "hari ini", ikut pindah ke hari baru
  let lastToday = dateKey(init);
  $effect(() => {
    const t = todayStr;
    untrack(() => {
      if (t !== lastToday && selectedDate === lastToday) goToday();
      lastToday = t;
    });
  });

  function shiftMonth(delta: number) {
    let m = viewMonth + delta;
    let y = viewYear;
    while (m < 0) {
      m += 12;
      y -= 1;
    }
    while (m > 11) {
      m -= 12;
      y += 1;
    }
    viewMonth = m;
    viewYear = y;
  }

  function goToday() {
    const t = parseKey(todayStr);
    viewYear = t.getFullYear();
    viewMonth = t.getMonth();
    selectedDate = todayStr;
  }

  function onWheel(e: WheelEvent) {
    if (Math.abs(e.deltaY) < 10) return;
    shiftMonth(e.deltaY > 0 ? 1 : -1);
  }

  const monthLabel = $derived(
    new Date(viewYear, viewMonth, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" }),
  );
  const isCurrentView = $derived(
    viewYear === parseKey(todayStr).getFullYear() && viewMonth === parseKey(todayStr).getMonth() && selectedDate === todayStr,
  );

  const holidays = $derived(holidaysForYear(viewYear, hijriOffset));

  const eventsByDate = $derived.by(() => {
    const m = new Map<string, number>();
    for (const e of events) m.set(e.date, (m.get(e.date) ?? 0) + 1);
    return m;
  });

  const calendarDays = $derived.by(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Senin pertama
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number; dateStr: string; inMonth: boolean; dow: number }> = [];
    const start = new Date(viewYear, viewMonth, 1 - startOffset);
    const total = Math.ceil((startOffset + daysInMonth) / 7) * 7;
    for (let i = 0; i < total; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      cells.push({ day: d.getDate(), dateStr: dateKey(d), inMonth: d.getMonth() === viewMonth, dow: d.getDay() });
    }
    return cells;
  });

  const sortByTime = (a: CalendarEvent, b: CalendarEvent) =>
    (a.start_time ?? "").localeCompare(b.start_time ?? "");

  const dayEvents = $derived(events.filter((e) => e.date === selectedDate).sort(sortByTime));

  const upcoming = $derived.by(() => {
    if (selectedDate !== todayStr) return [];
    const until = addDays(todayStr, 14);
    return events
      .filter((e) => e.date > todayStr && e.date <= until)
      .sort((a, b) => a.date.localeCompare(b.date) || sortByTime(a, b))
      .slice(0, 5);
  });

  const selectedHoliday = $derived(holidayOn(selectedDate, hijriOffset));
  const selectedLabel = $derived(
    parseKey(selectedDate).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" }),
  );
  const selectedHijri = $derived(toHijriJS(parseKey(selectedDate), hijriOffset).formatted);

  const nowHM = $derived(
    `${String(clock.now.getHours()).padStart(2, "0")}:${String(clock.now.getMinutes()).padStart(2, "0")}`,
  );

  function eventState(ev: CalendarEvent): "past" | "now" | "next" {
    if (ev.date < todayStr) return "past";
    if (ev.date > todayStr || !ev.start_time) return "next";
    const end = ev.end_time && ev.end_time > ev.start_time ? ev.end_time : ev.start_time;
    if (nowHM > end) return "past";
    if (nowHM >= ev.start_time) return "now";
    return "next";
  }

  function relDay(key: string): string {
    const diff = Math.round((parseKey(key).getTime() - parseKey(todayStr).getTime()) / 86400000);
    if (diff === 1) return "Besok";
    if (diff === 2) return "Lusa";
    return parseKey(key).toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short" });
  }

  function openNew() {
    editingId = null;
    fTitle = "";
    fLocation = "";
    fAllDay = false;
    const h = Math.min(22, clock.now.getHours() + 1);
    fStart = selectedDate === todayStr ? `${String(h).padStart(2, "0")}:00` : "09:00";
    fEnd = `${String(Math.min(23, Number(fStart.slice(0, 2)) + 1)).padStart(2, "0")}:00`;
    showForm = true;
    errMsg = null;
  }

  function openEdit(ev: CalendarEvent) {
    editingId = ev.id;
    fTitle = ev.title;
    fLocation = ev.location ?? "";
    fAllDay = !ev.start_time;
    fStart = ev.start_time ?? "09:00";
    fEnd = ev.end_time ?? fStart;
    showForm = true;
    errMsg = null;
  }

  async function submitEvent(e: SubmitEvent) {
    e.preventDefault();
    if (!fTitle.trim()) return;
    const start = fAllDay ? null : fStart || null;
    let end = fAllDay ? null : fEnd || null;
    if (start && end && end < start) end = start;
    errMsg = null;
    try {
      if (editingId) {
        const prev = events.find((x) => x.id === editingId);
        if (prev) {
          await onUpdateLocalEvent({
            ...prev,
            title: fTitle.trim(),
            start_time: start,
            end_time: end,
            location: fLocation.trim() || null,
          });
        }
      } else {
        const toGoogle = gcalConnected && pushGoogle;
        await onAddEvent(
          {
            id: `evt-${Date.now()}`,
            title: fTitle.trim(),
            date: selectedDate,
            start_time: start,
            end_time: end,
            source: toGoogle ? "google" : "local",
            location: fLocation.trim() || null,
            description: null,
          },
          toGoogle,
        );
      }
      showForm = false;
      editingId = null;
    } catch (err) {
      errMsg = String(err);
    }
  }

  async function handleConnect(e: SubmitEvent) {
    e.preventDefault();
    errMsg = null;
    busyMsg = "Menunggu otorisasi di browser...";
    try {
      await onConnectGoogle(clientIdInput, clientSecretInput || null);
      showGcalSetup = false;
      busyMsg = null;
    } catch (err) {
      busyMsg = null;
      errMsg = String(err);
    }
  }

  async function handleSync() {
    errMsg = null;
    busyMsg = "Sinkronisasi...";
    try {
      await onSyncGoogle();
    } catch (err) {
      errMsg = String(err);
    } finally {
      busyMsg = null;
    }
  }

  async function handleIcsUpload(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    errMsg = null;
    try {
      const content = await file.text();
      const parsed = parseIcsEvents(content);
      if (parsed.length === 0) {
        errMsg = "Tidak ada acara yang terbaca di file .ics tersebut.";
      } else {
        await onImportEvents(parsed);
        busyMsg = `${parsed.length} acara diimpor`;
        setTimeout(() => (busyMsg = null), 2200);
      }
    } catch (err) {
      errMsg = String(err);
    } finally {
      input.value = "";
    }
  }

  const fieldStyle = $derived(
    `background: ${theme.isDark ? "rgba(0,0,0,0.35)" : "#fff"}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary};`,
  );
</script>

<div class="flex flex-col gap-2.5">
  <!-- Month Navigation -->
  <div class="flex items-center justify-between gap-1">
    <button type="button" onclick={() => shiftMonth(-1)} class="rounded-lg p-1 transition hover:bg-black/10" title="Bulan sebelumnya">
      <ChevronLeft class="h-4 w-4" />
    </button>
    <span class="flex-1 text-center text-xs font-bold capitalize">{monthLabel}</span>
    {#if !isCurrentView}
      <button
        type="button"
        onclick={goToday}
        class="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
        style={`background: ${theme.accentSoft}; color: ${theme.accent};`}
      >
        Hari ini
      </button>
    {/if}
    <button type="button" onclick={() => shiftMonth(1)} class="rounded-lg p-1 transition hover:bg-black/10" title="Bulan berikutnya">
      <ChevronRight class="h-4 w-4" />
    </button>
  </div>

  <!-- Day Grid -->
  <div class="grid grid-cols-7 gap-0.5 text-center text-[10px]" onwheel={onWheel}>
    {#each ["Sn", "Sl", "Rb", "Km", "Jm", "Sb", "Mg"] as wd, i}
      <div class="pb-0.5 font-semibold" style={i === 6 ? "color:#ef4444; opacity:0.8;" : "opacity:0.55;"}>{wd}</div>
    {/each}
    {#each calendarDays as cell (cell.dateStr)}
      {@const isSelected = cell.dateStr === selectedDate}
      {@const isToday = cell.dateStr === todayStr}
      {@const hol = holidays.get(cell.dateStr)}
      {@const count = eventsByDate.get(cell.dateStr) ?? 0}
      {@const red = cell.dow === 0 || Boolean(hol)}
      <button
        type="button"
        onclick={() => {
          selectedDate = cell.dateStr;
          if (!cell.inMonth) shiftMonth(cell.day > 15 ? -1 : 1);
        }}
        title={hol ? `${hol.name}${hol.approx ? " (perkiraan)" : ""}` : undefined}
        class="relative flex h-7 flex-col items-center justify-center rounded-lg text-[11px] font-medium transition hover:bg-black/10"
        style={isSelected
          ? `background: ${theme.accent}; color: #fff; font-weight: 700;`
          : isToday
            ? `background: ${theme.accentSoft}; color: ${theme.accent}; font-weight: 800; box-shadow: inset 0 0 0 1.5px ${theme.accent};`
            : `${red ? "color:#ef4444;" : ""} ${cell.inMonth ? "" : "opacity:0.3;"}`}
      >
        <span>{cell.day}</span>
        {#if count > 0 || hol}
          <span class="absolute bottom-0.5 flex gap-0.5">
            {#if hol}
              <span class="h-1 w-1 rounded-full" style={`background: ${isSelected ? "#fff" : "#ef4444"};`}></span>
            {/if}
            {#each Array.from({ length: Math.min(3, count) }) as _}
              <span class="h-1 w-1 rounded-full" style={`background: ${isSelected ? "#fff" : theme.accent};`}></span>
            {/each}
          </span>
        {/if}
      </button>
    {/each}
  </div>

  <!-- Agenda Header + Actions -->
  <div class="flex items-start justify-between gap-2 border-t pt-2" style={`border-color: ${theme.widgetBorder};`}>
    <div class="min-w-0">
      <div class="flex items-center gap-1 text-[11px] font-semibold">
        <CalendarDays class="h-3.5 w-3.5 shrink-0" style={`color: ${theme.accent};`} />
        <span class="truncate capitalize">{selectedDate === todayStr ? "Hari ini · " : ""}{selectedLabel}</span>
      </div>
      <div class="pl-[18px] text-[10px]" style={`color: ${theme.textMuted};`}>{selectedHijri}</div>
    </div>
    <div class="flex shrink-0 items-center gap-1">
      <button
        type="button"
        onclick={() => (showForm && !editingId ? (showForm = false) : openNew())}
        class="flex items-center rounded-lg px-2 py-0.5 text-[11px] font-semibold text-white transition hover:opacity-90"
        style={`background: ${theme.accent};`}
      >
        <Plus class="h-3 w-3" /> Acara
      </button>
      {#if gcalConnected}
        <button
          type="button"
          onclick={handleSync}
          title="Sinkronkan Google Calendar"
          class="rounded-lg border p-1 transition hover:bg-black/10"
          style={`border-color: ${theme.widgetBorder};`}
        >
          <RefreshCw class={`h-3 w-3 ${busyMsg ? "animate-spin" : ""}`} />
        </button>
      {:else}
        <button
          type="button"
          onclick={() => (showGcalSetup = !showGcalSetup)}
          title={isTauri ? "Sambungkan Google Calendar" : "Impor kalender (.ics)"}
          class="flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[10px] font-medium transition hover:bg-black/10"
          style={`border-color: ${theme.widgetBorder};`}
        >
          {#if isTauri}
            <Cloud class="h-3 w-3" style={`color: ${theme.accent};`} /> Google
          {:else}
            <Upload class="h-3 w-3" style={`color: ${theme.accent};`} /> .ics
          {/if}
        </button>
      {/if}
    </div>
  </div>

  {#if selectedHoliday}
    <div class="rounded-lg px-2 py-1 text-[10.5px] font-semibold text-red-500" style="background: rgba(239,68,68,0.12);">
      🎌 {selectedHoliday.name}{selectedHoliday.approx ? " (perkiraan)" : ""}
    </div>
  {/if}

  {#if showForm}
    <form
      onsubmit={submitEvent}
      class="flex flex-col gap-1.5 rounded-xl border p-2"
      style={`border-color: ${theme.widgetBorder}; background: ${theme.accentSoft};`}
    >
      <input
        type="text"
        bind:value={fTitle}
        placeholder="Judul agenda..."
        maxlength="120"
        class="rounded-lg border px-2 py-1 text-xs outline-none"
        style={fieldStyle}
      />
      <div class="flex items-center gap-1.5 text-[11px]">
        <label class="flex items-center gap-1">
          <input type="checkbox" bind:checked={fAllDay} style={`accent-color: ${theme.accent};`} />
          Seharian
        </label>
        {#if !fAllDay}
          <input type="time" bind:value={fStart} class="ml-auto rounded-lg border px-1.5 py-0.5 text-[11px] outline-none" style={fieldStyle} />
          <span class="opacity-60">–</span>
          <input type="time" bind:value={fEnd} class="rounded-lg border px-1.5 py-0.5 text-[11px] outline-none" style={fieldStyle} />
        {/if}
      </div>
      <input
        type="text"
        bind:value={fLocation}
        placeholder="Lokasi (opsional)"
        maxlength="120"
        class="rounded-lg border px-2 py-1 text-[11px] outline-none"
        style={fieldStyle}
      />
      <div class="flex items-center justify-between gap-2">
        {#if gcalConnected && !editingId}
          <label class="flex items-center gap-1 text-[10px]">
            <input type="checkbox" bind:checked={pushGoogle} />
            Kirim ke Google
          </label>
        {:else}
          <span></span>
        {/if}
        <div class="flex gap-1">
          <button type="button" onclick={() => ((showForm = false), (editingId = null))} class="rounded-lg px-2 py-1 text-[11px] opacity-70 hover:opacity-100">
            Batal
          </button>
          <button type="submit" class="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white" style={`background: ${theme.accent};`}>
            {editingId ? "Perbarui" : "Simpan"}
          </button>
        </div>
      </div>
    </form>
  {/if}

  {#if showGcalSetup && !gcalConnected}
    <div
      class="flex flex-col gap-2 rounded-xl border p-2.5 text-[11px]"
      style={`border-color: ${theme.widgetBorder}; background: ${theme.isDark ? "rgba(0,0,0,0.35)" : "rgba(255,255,255,0.72)"};`}
    >
      {#if isTauri}
        <form onsubmit={handleConnect} class="flex flex-col gap-1.5">
          <div class="font-semibold">Sambungkan Google Calendar (OAuth PKCE)</div>
          <p class="text-[10px] opacity-75">
            Masukkan Client ID tipe <b>Desktop App</b> dari Google Cloud Console.
          </p>
          <input
            type="text"
            bind:value={clientIdInput}
            placeholder="xxxx.apps.googleusercontent.com"
            class="rounded-lg border px-2 py-1 text-[11px] outline-none"
            style={`border-color: ${theme.widgetBorder}; background: transparent; color: ${theme.textPrimary};`}
          />
          <input
            type="password"
            bind:value={clientSecretInput}
            placeholder="Client Secret (opsional)"
            class="rounded-lg border px-2 py-1 text-[11px] outline-none"
            style={`border-color: ${theme.widgetBorder}; background: transparent; color: ${theme.textPrimary};`}
          />
          <div class="flex justify-end gap-1.5">
            <button type="button" onclick={() => (showGcalSetup = false)} class="rounded-lg px-2 py-1 opacity-70 hover:opacity-100">
              Batal
            </button>
            <button type="submit" class="rounded-lg px-2.5 py-1 font-semibold text-white" style={`background: ${theme.accent};`}>
              Hubungkan
            </button>
          </div>
        </form>
      {:else}
        <div class="font-semibold">Impor Kalender (.ics / Google Calendar)</div>
        <p class="text-[10px] opacity-75">
          Ekspor kalender dari Google Calendar (Setelan → Impor &amp; ekspor) lalu pilih file <code>.ics</code> di sini.
        </p>
      {/if}

      <label
        class="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed py-1.5 text-[11px] font-medium transition hover:bg-black/10"
        style={`border-color: ${theme.accent}; color: ${theme.accent};`}
      >
        <Upload class="h-3.5 w-3.5" />
        Impor File .ics
        <input type="file" accept=".ics,text/calendar" onchange={handleIcsUpload} class="hidden" />
      </label>
    </div>
  {/if}

  {#if gcalConnected}
    <div class="flex items-center justify-between text-[10px] opacity-75">
      <span class="truncate">Google: {gcalEmail ?? "Terhubung"}</span>
      <button type="button" onclick={onDisconnectGoogle} class="flex items-center gap-0.5 text-red-400 hover:underline">
        <Unlink class="h-3 w-3" /> Putus
      </button>
    </div>
  {/if}

  {#if busyMsg}
    <div class="text-[11px] opacity-80">{busyMsg}</div>
  {/if}
  {#if errMsg}
    <div class="rounded-lg bg-red-500/15 px-2 py-1 text-[10px] text-red-400">{errMsg}</div>
  {/if}

  <!-- Events List -->
  <div class="retro-scroll flex max-h-40 flex-col gap-1.5 overflow-y-auto pr-0.5">
    {#if dayEvents.length === 0}
      <p class="py-1.5 text-center text-[11px]" style={`color: ${theme.textMuted};`}>Tidak ada agenda pada tanggal ini.</p>
    {:else}
      {#each dayEvents as ev (ev.id)}
        {@const st = eventState(ev)}
        <div
          class="group flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-xs transition"
          style={`border-color: ${st === "now" ? theme.accent : theme.widgetBorder}; border-left: 3px solid ${ev.source === "google" ? "#4285F4" : theme.accent}; background: ${
            theme.isDark ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.55)"
          }; ${st === "past" ? "opacity: 0.55;" : ""}`}
        >
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="truncate font-medium">{ev.title}</span>
              {#if st === "now"}
                <span class="shrink-0 rounded px-1 text-[9px] font-bold text-white" style={`background: ${theme.accent};`}>BERLANGSUNG</span>
              {/if}
            </div>
            <div class="flex items-center gap-2 text-[10px]" style={`color: ${theme.textMuted};`}>
              <span class="flex items-center gap-0.5">
                <Clock class="h-2.5 w-2.5" />
                {#if ev.start_time}
                  {ev.start_time}{ev.end_time && ev.end_time !== ev.start_time ? `–${ev.end_time}` : ""}
                {:else}
                  Seharian
                {/if}
              </span>
              {#if ev.location}
                <span class="flex min-w-0 items-center gap-0.5 truncate"><MapPin class="h-2.5 w-2.5 shrink-0" />{ev.location}</span>
              {/if}
              {#if ev.source === "google"}
                <span class="rounded px-1 text-[9px] font-semibold" style="background: rgba(66,133,244,0.15); color: #4285F4;">GCal</span>
              {/if}
            </div>
          </div>
          {#if ev.source === "local"}
            <div class="flex shrink-0 items-center gap-0.5 opacity-30 transition group-hover:opacity-90">
              <button type="button" onclick={() => openEdit(ev)} title="Edit" class="rounded p-1 hover:bg-black/10">
                <Pencil class="h-3 w-3" />
              </button>
              <button type="button" onclick={() => onDeleteLocalEvent(ev.id)} title="Hapus" class="rounded p-1 hover:text-red-500">
                <Trash2 class="h-3 w-3" />
              </button>
            </div>
          {/if}
        </div>
      {/each}
    {/if}

    {#if upcoming.length > 0}
      <div class="mt-1 text-[10px] font-semibold tracking-wide uppercase" style={`color: ${theme.textMuted};`}>Mendatang</div>
      {#each upcoming as ev (ev.id)}
        <button
          type="button"
          onclick={() => {
            selectedDate = ev.date;
            const d = parseKey(ev.date);
            viewYear = d.getFullYear();
            viewMonth = d.getMonth();
          }}
          class="flex items-center gap-2 rounded-lg px-2 py-1 text-left text-[11px] transition hover:bg-black/5"
        >
          <span class="w-16 shrink-0 text-[10px] font-semibold" style={`color: ${theme.accent};`}>{relDay(ev.date)}</span>
          <span class="min-w-0 flex-1 truncate">{ev.title}</span>
          <span class="shrink-0 text-[10px] tabular-nums" style={`color: ${theme.textMuted};`}>{ev.start_time ?? ""}</span>
        </button>
      {/each}
    {/if}
  </div>
</div>
