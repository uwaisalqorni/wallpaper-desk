<script lang="ts">
  import type { Snippet } from "svelte";
  import { ChevronDown, ChevronUp, X } from "lucide-svelte";
  import logoRsi from "../assets/rsi/logo.png?inline";
  import type { ThemeDefinition } from "../lib/types";

  interface Props {
    id: string;
    title: string;
    x: number;
    y: number;
    collapsed?: boolean;
    zIndex?: number;
    widthClass?: string;
    theme: ThemeDefinition;
    onMove: (x: number, y: number) => void;
    onToggleCollapse: () => void;
    onHide: () => void;
    onFocus: () => void;
    children: Snippet;
    headerExtra?: Snippet;
    /** Lapor ukuran nyata untuk susunan otomatis (anti tumpuk). */
    onMeasure?: (w: number, h: number) => void;
    onDragChange?: (dragging: boolean) => void;
  }

  let {
    id,
    title,
    x,
    y,
    collapsed = false,
    zIndex = 20,
    widthClass = "w-76",
    theme,
    onMove,
    onToggleCollapse,
    onHide,
    onFocus,
    children,
    headerExtra,
    onMeasure,
    onDragChange,
  }: Props = $props();

  let boxW = $state(0);
  let boxH = $state(0);
  $effect(() => {
    if (boxW > 0 && boxH > 0) onMeasure?.(boxW, boxH);
  });

  let dragging = $state(false);
  let vw = $state(typeof window !== "undefined" ? window.innerWidth : 1920);
  let vh = $state(typeof window !== "undefined" ? window.innerHeight : 1080);
  // Tetap di dalam layar walau resolusi/monitor berubah
  const shownX = $derived(Math.max(8, Math.min(vw - 180, x)));
  const shownY = $derived(Math.max(8, Math.min(vh - 64, y)));
  let startPointer = { x: 0, y: 0 };
  let startPos = { x: 0, y: 0 };

  function handlePointerDown(e: PointerEvent) {
    if ((e.target as HTMLElement).closest("button, input, textarea, select")) return;
    onFocus();
    dragging = true;
    onDragChange?.(true);
    startPointer = { x: e.clientX, y: e.clientY };
    startPos = { x: shownX, y: shownY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent) {
    if (!dragging) return;
    const nx = Math.max(8, Math.min(window.innerWidth - 180, startPos.x + (e.clientX - startPointer.x)));
    const ny = Math.max(8, Math.min(window.innerHeight - 64, startPos.y + (e.clientY - startPointer.y)));
    onMove(nx, ny);
  }

  function handlePointerUp(e: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    onDragChange?.(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }
</script>

<svelte:window bind:innerWidth={vw} bind:innerHeight={vh} />

<section
  bind:clientWidth={boxW}
  bind:clientHeight={boxH}
  aria-label={title}
  data-widget-id={id}
  onpointerdown={() => onFocus()}
  class={`fixed rounded-2xl border backdrop-blur-md transition-shadow duration-200 ${widthClass}`}
  style={`left: ${shownX}px; top: ${shownY}px; z-index: ${zIndex}; background: ${theme.glassBg}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary}; box-shadow: ${
    dragging
      ? "0 20px 44px rgba(0,0,0,0.28)"
      : "0 10px 28px rgba(0,0,0,0.16)"
  }, inset 0 1px 0 rgba(255,255,255,${theme.isDark ? 0.12 : 0.7});`}
>
  <!-- Drag Header -->
  <div
    role="toolbar"
    tabindex="-1"
    onpointerdown={handlePointerDown}
    onpointermove={handlePointerMove}
    onpointerup={handlePointerUp}
    onpointercancel={handlePointerUp}
    ondblclick={(e) => {
      if (!(e.target as HTMLElement).closest("button, input, textarea, select")) onToggleCollapse();
    }}
    class="flex cursor-grab items-center justify-between gap-2 rounded-t-2xl px-3.5 py-2 active:cursor-grabbing"
    style={`border-bottom: ${collapsed ? "none" : `1px solid ${theme.widgetBorder}`};`}
  >
    <div class="flex items-center gap-1.5 min-w-0">
      <img src={logoRsi} alt="" class="h-4 w-4 shrink-0 object-contain" draggable="false" />
      <span class="truncate text-xs font-semibold tracking-wide uppercase opacity-80">
        {title}
      </span>
    </div>
    <div class="flex items-center gap-1">
      {#if headerExtra}
        {@render headerExtra()}
      {/if}
      <button
        type="button"
        onclick={onToggleCollapse}
        title={collapsed ? "Buka widget" : "Lipat widget"}
        class="rounded-lg p-1.5 opacity-65 transition hover:bg-black/10 hover:opacity-100"
      >
        {#if collapsed}
          <ChevronDown class="h-3.5 w-3.5" />
        {:else}
          <ChevronUp class="h-3.5 w-3.5" />
        {/if}
      </button>
      <button
        type="button"
        onclick={onHide}
        title="Sembunyikan widget"
        class="rounded-lg p-1.5 opacity-55 transition hover:bg-red-500/15 hover:text-red-500 hover:opacity-100"
      >
        <X class="h-3.5 w-3.5" />
      </button>
    </div>
  </div>

  {#if !collapsed}
    <div class="p-3.5">
      {@render children()}
    </div>
  {/if}
</section>
