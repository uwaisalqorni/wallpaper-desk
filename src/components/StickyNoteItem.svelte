<script lang="ts">
  import { Lock, Pin, Trash2 } from "lucide-svelte";
  import type { StickyNote } from "../lib/types";

  interface Props {
    note: StickyNote;
    palette: string[];
    zIndex: number;
    onUpdate: (next: StickyNote) => void;
    onDelete: (id: string) => void;
    onFocus: () => void;
  }

  let { note, palette, zIndex, onUpdate, onDelete, onFocus }: Props = $props();

  const MIN_W = 150;
  const MIN_H = 110;

  let vw = $state(typeof window !== "undefined" ? window.innerWidth : 1920);
  let vh = $state(typeof window !== "undefined" ? window.innerHeight : 1080);

  // Posisi/ukuran sementara selama drag/resize; disimpan sekali saat dilepas
  let live = $state<{ x: number; y: number; width: number; height: number } | null>(null);
  let mode: "drag" | "resize" | null = null;
  let startPointer = { x: 0, y: 0 };
  let startBox = { x: 0, y: 0, width: 0, height: 0 };

  let confirmDelete = $state(false);
  let confirmTimer: ReturnType<typeof setTimeout> | null = null;

  const box = $derived.by(() => {
    const b = live ?? note;
    const width = Math.min(Math.max(MIN_W, b.width), Math.max(MIN_W, vw - 16));
    const height = Math.min(Math.max(MIN_H, b.height), Math.max(MIN_H, vh - 16));
    return {
      width,
      height,
      x: Math.max(8, Math.min(vw - width - 8, b.x)),
      y: Math.max(8, Math.min(vh - height - 8, b.y)),
    };
  });

  function begin(e: PointerEvent, m: "drag" | "resize") {
    onFocus();
    mode = m;
    startPointer = { x: e.clientX, y: e.clientY };
    startBox = { ...box };
    live = { ...box };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  function handleDragDown(e: PointerEvent) {
    if ((e.target as HTMLElement).closest("button, textarea")) return;
    if (note.pinned) {
      onFocus();
      return;
    }
    begin(e, "drag");
  }

  function handleMove(e: PointerEvent) {
    if (!mode || !live) return;
    const dx = e.clientX - startPointer.x;
    const dy = e.clientY - startPointer.y;
    if (mode === "drag") {
      live = { ...live, x: startBox.x + dx, y: startBox.y + dy };
    } else {
      live = {
        ...live,
        width: Math.min(560, Math.max(MIN_W, startBox.width + dx)),
        height: Math.min(560, Math.max(MIN_H, startBox.height + dy)),
      };
    }
  }

  function handleUp(e: PointerEvent) {
    if (!mode) return;
    mode = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const b = box;
    live = null;
    if (b.x !== note.x || b.y !== note.y || b.width !== note.width || b.height !== note.height) {
      onUpdate({ ...note, x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) });
    }
  }

  function askDelete() {
    if (!note.text.trim() || confirmDelete) {
      onDelete(note.id);
      return;
    }
    confirmDelete = true;
    if (confirmTimer) clearTimeout(confirmTimer);
    confirmTimer = setTimeout(() => (confirmDelete = false), 2500);
  }

  const dragging = $derived(live !== null);
  const lines = $derived(note.text ? note.text.split("\n").length : 0);
  const words = $derived(note.text.trim() ? note.text.trim().split(/\s+/).length : 0);
</script>

<svelte:window bind:innerWidth={vw} bind:innerHeight={vh} />

<div
  role="region"
  aria-label="Sticky Note"
  onpointerdown={() => onFocus()}
  class="group fixed flex flex-col rounded-xl"
  style={`left: ${box.x}px; top: ${box.y}px; width: ${box.width}px; height: ${box.height}px; z-index: ${zIndex}; background: ${note.color}; color: #2b241d; transform: rotate(${
    dragging ? 0 : note.rotation
  }deg) scale(${dragging ? 1.03 : 1}); transition: transform 0.15s ease, box-shadow 0.15s ease; box-shadow: ${
    dragging ? "0 18px 34px rgba(0,0,0,0.28)" : "0 8px 20px rgba(0,0,0,0.16)"
  };`}
>
  <!-- Pita selotip saat di-pin -->
  {#if note.pinned}
    <span
      class="pointer-events-none absolute -top-2 left-1/2 h-4 w-14 -translate-x-1/2 rotate-[-3deg] rounded-sm"
      style="background: rgba(255,255,255,0.55); box-shadow: 0 1px 2px rgba(0,0,0,0.12);"
    ></span>
  {/if}

  <!-- Top drag strip + color dots -->
  <div
    role="toolbar"
    tabindex="-1"
    onpointerdown={handleDragDown}
    onpointermove={handleMove}
    onpointerup={handleUp}
    onpointercancel={handleUp}
    class={`flex items-center justify-between rounded-t-xl px-2.5 py-1.5 ${note.pinned ? "cursor-default" : "cursor-grab active:cursor-grabbing"}`}
    style="background: rgba(0,0,0,0.06);"
  >
    <div class="flex items-center gap-1">
      {#each palette as col}
        <button
          type="button"
          onclick={() => onUpdate({ ...note, color: col })}
          title="Ganti warna kertas"
          class="h-3 w-3 rounded-full border transition hover:scale-125"
          style={`background: ${col}; border-color: ${col === note.color ? "rgba(0,0,0,0.55)" : "rgba(0,0,0,0.2)"};`}
        ></button>
      {/each}
    </div>
    <div class="flex items-center gap-1">
      <button
        type="button"
        onclick={() => onUpdate({ ...note, pinned: !note.pinned })}
        title={note.pinned ? "Lepas pin (bisa digeser lagi)" : "Pin: kunci posisi"}
        class={`rounded p-0.5 transition ${note.pinned ? "text-red-600" : "opacity-45 hover:opacity-100"}`}
      >
        <Pin class="h-3 w-3" fill={note.pinned ? "currentColor" : "none"} />
      </button>
      <button
        type="button"
        onclick={askDelete}
        title={confirmDelete ? "Klik sekali lagi untuk menghapus" : "Hapus sticky note"}
        class={`flex items-center gap-0.5 rounded p-0.5 text-[10px] font-semibold transition ${
          confirmDelete ? "bg-red-600 px-1 text-white" : "opacity-45 hover:text-red-700 hover:opacity-100"
        }`}
      >
        <Trash2 class="h-3 w-3" />
        {#if confirmDelete}Hapus?{/if}
      </button>
    </div>
  </div>

  <textarea
    value={note.text}
    oninput={(e) => onUpdate({ ...note, text: (e.currentTarget as HTMLTextAreaElement).value })}
    placeholder="Tulis catatan tempel..."
    maxlength="5000"
    class="retro-scroll flex-1 resize-none bg-transparent p-2.5 text-xs font-medium leading-relaxed text-[#2b241d] outline-none placeholder:text-black/35"
  ></textarea>

  <div class="flex items-center justify-between px-2.5 pb-1 text-[9.5px] text-black/40">
    <span class="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
      {#if note.pinned}<Lock class="h-2.5 w-2.5" /> terkunci ·{/if}
      {words} kata · {lines} baris
    </span>
  </div>

  <!-- Pegangan ubah ukuran -->
  <div
    role="separator"
    aria-label="Ubah ukuran"
    title="Seret untuk mengubah ukuran"
    onpointerdown={(e) => begin(e, "resize")}
    onpointermove={handleMove}
    onpointerup={handleUp}
    onpointercancel={handleUp}
    class="absolute right-0 bottom-0 h-4 w-4 cursor-se-resize opacity-0 transition group-hover:opacity-100"
    style="background: linear-gradient(135deg, transparent 50%, rgba(0,0,0,0.22) 50%, rgba(0,0,0,0.22) 60%, transparent 60%, transparent 72%, rgba(0,0,0,0.22) 72%, rgba(0,0,0,0.22) 82%, transparent 82%); border-bottom-right-radius: 0.75rem;"
  ></div>
</div>
