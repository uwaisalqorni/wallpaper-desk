<script lang="ts">
  import { CalendarClock, Check, Flag, Plus, Trash2, Undo2 } from "lucide-svelte";
  import { addDays, clock, dateKey, parseKey } from "../lib/clock.svelte";
  import type { ThemeDefinition, TodoItem } from "../lib/types";

  interface Props {
    theme: ThemeDefinition;
    todos: TodoItem[];
    onChange: (todos: TodoItem[]) => void;
    onAllDone?: () => void;
  }

  let { theme, todos, onChange, onAllDone }: Props = $props();

  type Priority = TodoItem["priority"];
  const PRIO: Record<Priority, { label: string; color: string; rank: number }> = {
    high: { label: "Penting", color: "#ef4444", rank: 0 },
    normal: { label: "Normal", color: "#f59e0b", rank: 1 },
    low: { label: "Santai", color: "#94a3b8", rank: 2 },
  };
  const nextPrio = (p: Priority): Priority => (p === "high" ? "normal" : p === "normal" ? "low" : "high");

  let newText = $state("");
  let priority = $state<Priority>("normal");
  let newDue = $state("");
  let showDue = $state(false);
  let filter = $state<"active" | "today" | "done" | "all">("active");

  let editingId = $state<string | null>(null);
  let editText = $state("");

  let undo = $state<{ items: TodoItem[]; label: string } | null>(null);
  let undoTimer: ReturnType<typeof setTimeout> | null = null;

  const today = $derived(dateKey(clock.now));

  function addTodo(e: SubmitEvent) {
    e.preventDefault();
    const trimmed = newText.trim();
    if (!trimmed) return;
    const item: TodoItem = {
      id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: trimmed,
      completed: false,
      priority,
      created_at: today,
      completed_date: null,
      due_date: newDue || null,
    };
    onChange([item, ...todos]);
    newText = "";
    newDue = "";
    showDue = false;
  }

  function patch(id: string, p: Partial<TodoItem>) {
    onChange(todos.map((t) => (t.id === id ? { ...t, ...p } : t)));
  }

  function toggleTodo(id: string) {
    const t = todos.find((x) => x.id === id);
    if (!t) return;
    const next = todos.map((x) =>
      x.id === id ? { ...x, completed: !x.completed, completed_date: !x.completed ? today : null } : x,
    );
    onChange(next);
    if (!t.completed && next.length > 0 && next.every((x) => x.completed)) onAllDone?.();
  }

  function remember(items: TodoItem[], label: string) {
    undo = { items, label };
    if (undoTimer) clearTimeout(undoTimer);
    undoTimer = setTimeout(() => (undo = null), 5000);
  }

  function deleteTodo(id: string) {
    remember(todos, "Tugas dihapus");
    onChange(todos.filter((t) => t.id !== id));
  }

  function clearDone() {
    remember(todos, "Tugas selesai dibersihkan");
    onChange(todos.filter((t) => !t.completed));
  }

  function doUndo() {
    if (!undo) return;
    onChange(undo.items);
    undo = null;
  }

  function startEdit(t: TodoItem) {
    editingId = t.id;
    editText = t.text;
  }

  function commitEdit() {
    if (!editingId) return;
    const text = editText.trim();
    if (text) patch(editingId, { text });
    editingId = null;
  }

  function focusOnMount(node: HTMLInputElement) {
    node.focus();
    node.select();
  }

  function dueInfo(due: string | null | undefined, done: boolean) {
    if (!due) return null;
    const diff = Math.round((parseKey(due).getTime() - parseKey(today).getTime()) / 86400000);
    let label: string;
    if (diff === 0) label = "Hari ini";
    else if (diff === 1) label = "Besok";
    else if (diff === -1) label = "Kemarin";
    else if (diff < 0) label = `Telat ${-diff} hari`;
    else if (diff < 7) label = parseKey(due).toLocaleDateString("id-ID", { weekday: "long" });
    else label = parseKey(due).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
    const color = done ? theme.textMuted : diff < 0 ? "#ef4444" : diff === 0 ? "#f59e0b" : theme.textMuted;
    return { label, color, diff };
  }

  function sortKey(t: TodoItem): [number, number, number, string] {
    if (t.completed) return [1, 0, 0, t.completed_date ?? ""];
    const due = t.due_date ? Math.round((parseKey(t.due_date).getTime() - parseKey(today).getTime()) / 86400000) : 9999;
    return [0, Math.min(due, 9999), PRIO[t.priority]?.rank ?? 1, t.created_at];
  }

  const sorted = $derived(
    [...todos].sort((a, b) => {
      const ka = sortKey(a);
      const kb = sortKey(b);
      if (ka[0] !== kb[0]) return ka[0] - kb[0];
      if (ka[0] === 1) return kb[3].localeCompare(ka[3]); // selesai: terbaru dulu
      if (ka[1] !== kb[1]) return ka[1] - kb[1];
      if (ka[2] !== kb[2]) return ka[2] - kb[2];
      return kb[3].localeCompare(ka[3]);
    }),
  );

  const isToday = (t: TodoItem) =>
    t.completed
      ? t.completed_date === today
      : (t.due_date != null && t.due_date <= today) || t.priority === "high" || t.created_at === today;

  const filteredTodos = $derived(
    sorted.filter((t) =>
      filter === "all" ? true : filter === "active" ? !t.completed : filter === "done" ? t.completed : isToday(t),
    ),
  );

  const activeCount = $derived(todos.filter((t) => !t.completed).length);
  const doneCount = $derived(todos.length - activeCount);
  const overdueCount = $derived(todos.filter((t) => !t.completed && t.due_date && t.due_date < today).length);
  const pct = $derived(todos.length ? Math.round((doneCount / todos.length) * 100) : 0);

  const fieldBg = $derived(theme.isDark ? "rgba(0,0,0,0.3)" : "rgba(255,255,255,0.75)");
</script>

<div class="flex flex-col gap-2.5">
  <form onsubmit={addTodo} class="flex flex-col gap-1.5">
    <div class="flex gap-1.5">
      <button
        type="button"
        onclick={() => (priority = nextPrio(priority))}
        title={`Prioritas: ${PRIO[priority].label} (klik untuk ganti)`}
        class="flex shrink-0 items-center rounded-xl border px-2 transition hover:bg-black/5"
        style={`border-color: ${theme.widgetBorder}; background: ${fieldBg}; color: ${PRIO[priority].color};`}
      >
        <Flag class="h-3.5 w-3.5" fill={priority === "high" ? PRIO.high.color : "none"} />
      </button>
      <input
        type="text"
        bind:value={newText}
        placeholder="Tambah tugas baru..."
        maxlength="200"
        class="min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs outline-none transition focus:ring-2"
        style={`background: ${fieldBg}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary}; --tw-ring-color: ${theme.accentSoft};`}
      />
      <button
        type="button"
        onclick={() => (showDue = !showDue)}
        title="Atur tenggat"
        class="flex shrink-0 items-center rounded-xl border px-2 transition hover:bg-black/5"
        style={`border-color: ${showDue || newDue ? theme.accent : theme.widgetBorder}; background: ${fieldBg}; color: ${newDue ? theme.accent : theme.textMuted};`}
      >
        <CalendarClock class="h-3.5 w-3.5" />
      </button>
      <button
        type="submit"
        class="flex items-center justify-center rounded-xl px-2.5 py-1.5 text-white transition hover:opacity-90 active:scale-95"
        style={`background: ${theme.accent};`}
        title="Tambah (Enter)"
      >
        <Plus class="h-4 w-4" />
      </button>
    </div>
    {#if showDue}
      <div class="flex items-center gap-1 text-[10.5px]">
        <span style={`color: ${theme.textMuted};`}>Tenggat:</span>
        {#each [
          { label: "Hari ini", v: today },
          { label: "Besok", v: addDays(today, 1) },
          { label: "+1 mgg", v: addDays(today, 7) },
        ] as q}
          <button
            type="button"
            onclick={() => (newDue = newDue === q.v ? "" : q.v)}
            class="rounded-md px-1.5 py-0.5 font-medium transition"
            style={newDue === q.v
              ? `background: ${theme.accent}; color: #fff;`
              : `background: ${theme.accentSoft}; color: ${theme.textPrimary};`}
          >
            {q.label}
          </button>
        {/each}
        <input
          type="date"
          bind:value={newDue}
          class="ml-auto w-[104px] rounded-md border px-1 py-0.5 text-[10.5px] outline-none"
          style={`background: ${fieldBg}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary};`}
        />
      </div>
    {/if}
  </form>

  <!-- Progress -->
  <div>
    <div class="mb-1 flex items-center justify-between text-[10.5px]" style={`color: ${theme.textMuted};`}>
      <span>
        {doneCount}/{todos.length} selesai
        {#if overdueCount > 0}
          · <span class="font-semibold text-red-500">{overdueCount} telat</span>
        {/if}
      </span>
      <span class="font-semibold tabular-nums" style={`color: ${theme.accent};`}>{pct}%</span>
    </div>
    <div class="h-1.5 w-full overflow-hidden rounded-full bg-black/15">
      <div class="h-full rounded-full transition-all duration-500" style={`width: ${pct}%; background: ${theme.accent};`}></div>
    </div>
  </div>

  <!-- Filter -->
  <div class="flex gap-1 text-[11px]">
    {#each [
      { k: "active", label: `Aktif ${activeCount}` },
      { k: "today", label: "Hari ini" },
      { k: "done", label: "Selesai" },
      { k: "all", label: "Semua" },
    ] as tab}
      <button
        type="button"
        onclick={() => (filter = tab.k as typeof filter)}
        class="rounded-lg px-2 py-0.5 font-medium transition"
        style={filter === tab.k
          ? `background: ${theme.accentSoft}; color: ${theme.accent};`
          : `color: ${theme.textMuted};`}
      >
        {tab.label}
      </button>
    {/each}
  </div>

  <!-- Task list -->
  <div class="retro-scroll flex max-h-56 flex-col gap-1.5 overflow-y-auto pr-0.5">
    {#if filteredTodos.length === 0}
      <p class="py-4 text-center text-xs" style={`color: ${theme.textMuted};`}>
        {filter === "active" && todos.length > 0 ? "Semua tugas beres! 🎉" : "Belum ada tugas di daftar ini."}
      </p>
    {:else}
      {#each filteredTodos as todo (todo.id)}
        {@const due = dueInfo(todo.due_date, todo.completed)}
        <div
          class="group flex items-start gap-1.5 rounded-xl border px-2.5 py-2 transition"
          style={`border-color: ${theme.widgetBorder}; border-left: 3px solid ${todo.completed ? theme.widgetBorder : PRIO[todo.priority]?.color ?? theme.widgetBorder}; background: ${
            todo.completed ? "transparent" : theme.isDark ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.52)"
          };`}
        >
          <button
            type="button"
            onclick={() => toggleTodo(todo.id)}
            title={todo.completed ? "Tandai belum selesai" : "Tandai selesai"}
            class="mt-0 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition active:scale-90"
            style={todo.completed
              ? `background: ${theme.accent}; border-color: ${theme.accent}; color: #fff;`
              : `border-color: ${theme.accent};`}
          >
            {#if todo.completed}
              <Check class="animate-pop-check h-3 w-3 stroke-[3]" />
            {/if}
          </button>

          <div class="min-w-0 flex-1">
            {#if editingId === todo.id}
              <input
                type="text"
                bind:value={editText}
                use:focusOnMount
                onblur={commitEdit}
                onkeydown={(e) => {
                  if (e.key === "Enter") commitEdit();
                  if (e.key === "Escape") editingId = null;
                }}
                class="w-full rounded-md border px-1.5 py-0.5 text-xs outline-none"
                style={`background: ${fieldBg}; border-color: ${theme.accent}; color: ${theme.textPrimary};`}
              />
            {:else}
              <button
                type="button"
                ondblclick={() => startEdit(todo)}
                title="Klik dua kali untuk mengedit"
                class="block w-full cursor-text text-left text-xs leading-snug break-words transition"
                style={todo.completed ? "text-decoration: line-through; opacity: 0.52;" : ""}
              >
                {todo.text}
              </button>
            {/if}
            {#if due || (todo.priority === "high" && !todo.completed)}
              <div class="mt-0.5 flex items-center gap-1.5 text-[10px]">
                {#if todo.priority === "high" && !todo.completed}
                  <span class="rounded px-1 font-bold text-white" style="background:#ef4444;">Penting</span>
                {/if}
                {#if due}
                  <span class="flex items-center gap-0.5 font-medium" style={`color: ${due.color};`}>
                    <CalendarClock class="h-2.5 w-2.5" />{due.label}
                  </span>
                {/if}
              </div>
            {/if}
          </div>

          {#if !todo.completed}
            <button
              type="button"
              onclick={() => patch(todo.id, { priority: nextPrio(todo.priority) })}
              title={`Prioritas: ${PRIO[todo.priority]?.label} (klik untuk ganti)`}
              class="rounded p-1 opacity-25 transition group-hover:opacity-80 hover:!opacity-100"
              style={`color: ${PRIO[todo.priority]?.color};`}
            >
              <Flag class="h-3.5 w-3.5" />
            </button>
          {/if}
          <button
            type="button"
            onclick={() => deleteTodo(todo.id)}
            class="rounded p-1 opacity-25 transition group-hover:opacity-70 hover:!opacity-100 hover:text-red-500"
            title="Hapus"
          >
            <Trash2 class="h-3.5 w-3.5" />
          </button>
        </div>
      {/each}
    {/if}
  </div>

  <div class="flex items-center justify-between gap-2 text-[11px]">
    {#if undo}
      <button
        type="button"
        onclick={doUndo}
        class="flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold"
        style={`background: ${theme.accentSoft}; color: ${theme.accent};`}
      >
        <Undo2 class="h-3 w-3" /> {undo.label} · Batalkan
      </button>
    {:else}
      <span class="text-[10px]" style={`color: ${theme.textMuted};`}>Klik dua kali tugas untuk mengedit</span>
    {/if}
    {#if doneCount > 0}
      <button
        type="button"
        onclick={clearDone}
        class="shrink-0 font-medium opacity-70 transition hover:underline hover:opacity-100"
        style={`color: ${theme.accent};`}
      >
        Bersihkan selesai
      </button>
    {/if}
  </div>
</div>
