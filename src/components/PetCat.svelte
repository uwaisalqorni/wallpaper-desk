<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { playCatMeow } from "../lib/audio";
  import { rsi } from "../lib/rsi/state.svelte";
  import { CAT_Y, catCover, groundY, photoView } from "../lib/rsi/view";
  import type { CatConfig, CatFurPreset, ThemeDefinition } from "../lib/types";

  interface Props {
    cat: CatConfig;
    theme: ThemeDefinition;
    paused: boolean;
    celebrateSignal: number;
    onMoveX: (xPercent: number) => void;
  }

  let { cat, theme, paused, celebrateSignal, onMoveX }: Props = $props();

  type CatMoodState = "idle" | "walking" | "sleeping" | "happy";
  let moodState = $state<CatMoodState>("idle");
  let facingRight = $state(true);
  let blinking = $state(false);
  let bubble = $state<string | null>(null);
  let hearts = $state<number[]>([]);
  let dragging = $state(false);
  let dragStartX = 0;
  let dragStartPercent = 0;
  let movedDuringDrag = false;

  const FUR_COLORS: Record<
    CatFurPreset,
    { body: string; belly: string; ear: string; stripe: string; nose: string }
  > = {
    oren: {
      body: "#F49D4B",
      belly: "#FFE6C7",
      ear: "#F7A6B8",
      stripe: "#C96A1E",
      nose: "#EB7F8A",
    },
    tuxedo: {
      body: "#282A36",
      belly: "#F8FAFC",
      ear: "#F2A0B0",
      stripe: "#181920",
      nose: "#EB7F8A",
    },
    putih: {
      body: "#F9FAFB",
      belly: "#FFFFFF",
      ear: "#F7B5C4",
      stripe: "#E2E8F0",
      nose: "#F28B9A",
    },
    abu: {
      body: "#94A3B8",
      belly: "#E2E8F0",
      ear: "#E7A5B5",
      stripe: "#64748B",
      nose: "#E57A8D",
    },
    calico: {
      body: "#FFF7ED",
      belly: "#FFFFFF",
      ear: "#F7B2C2",
      stripe: "#E87D2E",
      nose: "#EA7E8C",
    },
    hitam: {
      body: "#1E1E26",
      belly: "#2B2B36",
      ear: "#9D7586",
      stripe: "#101016",
      nose: "#7C5E6B",
    },
    siamese: {
      body: "#F3E6D3",
      belly: "#FFF8EE",
      ear: "#5A4438",
      stripe: "#5A4438",
      nose: "#5A4438",
    },
  };

  const palette = $derived(FUR_COLORS[cat.fur_preset] ?? FUR_COLORS.oren);

  // Kucing berpijak di tepi trotoar pada foto, di ukuran layar berapa pun
  const CAT_HEIGHT = 32; // px foto; orang dewasa sekitar 72
  const WALK_SPEED = 42; // px layar per detik
  let winW = $state(window.innerWidth);
  let winH = $state(window.innerHeight);
  let glideMs = $state(0);
  const spot = $derived.by(() => {
    const view = photoView(winW, winH);
    const k = winW / view.w;
    const photoX = view.x + (cat.x_percent / 100) * view.w;
    return { top: (groundY(CAT_Y, photoX) - view.y) * k, size: Math.max(26, CAT_HEIGHT * k) };
  });
  const dim = $derived(rsi.status.isNight ? "brightness(0.8) saturate(0.85)" : "none");

  let coverEl = $state<HTMLCanvasElement | null>(null);
  $effect(() => {
    catCover.canvas = coverEl;
    return () => (catCover.canvas = null);
  });

  let aiInterval: ReturnType<typeof setInterval> | null = null;
  let blinkInterval: ReturnType<typeof setInterval> | null = null;

  onMount(() => {
    blinkInterval = setInterval(() => {
      if (paused || moodState === "sleeping") return;
      blinking = true;
      setTimeout(() => (blinking = false), 170);
    }, 3800);

    aiInterval = setInterval(() => {
      if (paused || dragging || !cat.enabled) return;
      const roll = Math.random();
      if (roll < 0.28) {
        moodState = "sleeping";
      } else if (roll < 0.62) {
        moodState = "idle";
      } else {
        moodState = "walking";
        const delta = (Math.random() - 0.5) * 14;
        const next = Math.max(8, Math.min(92, cat.x_percent + delta));
        facingRight = next >= cat.x_percent;
        glideMs = ((Math.abs(next - cat.x_percent) / 100) * winW * 1000) / WALK_SPEED;
        onMoveX(next);
        setTimeout(() => {
          if (moodState === "walking") moodState = "idle";
        }, glideMs);
      }
    }, 5500);
  });

  onDestroy(() => {
    if (aiInterval) clearInterval(aiInterval);
    if (blinkInterval) clearInterval(blinkInterval);
  });

  // Hanya bereaksi pada perubahan celebrateSignal. triggerPet membaca & menulis
  // state (hearts, bubble), jadi harus di-untrack agar tidak terjadi loop efek.
  $effect(() => {
    if (celebrateSignal > 0) {
      untrack(() => {
        if (cat.enabled) triggerPet(`${cat.name}: Kerja bagus! Hebat~ 🎉`);
      });
    }
  });

  function triggerPet(customMsg?: string) {
    moodState = "happy";
    if (cat.sound_enabled) {
      playCatMeow();
    }
    const hid = Date.now() + Math.random();
    hearts = [...hearts, hid];
    setTimeout(() => {
      hearts = hearts.filter((h) => h !== hid);
    }, 1250);

    const phrases = [
      "Meow~ ❤️",
      "*purr purr*",
      "Semangat kerjanya!",
      "Jangan lupa minum air~",
      "Elus lagi dong!",
    ];
    bubble = customMsg ?? phrases[Math.floor(Math.random() * phrases.length)];
    setTimeout(() => {
      bubble = null;
      if (moodState === "happy") moodState = "idle";
    }, 2400);
  }

  function onPointerDown(e: PointerEvent) {
    dragging = true;
    movedDuringDrag = false;
    glideMs = 0;
    dragStartX = e.clientX;
    dragStartPercent = cat.x_percent;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragging) return;
    const dx = e.clientX - dragStartX;
    if (Math.abs(dx) > 5) movedDuringDrag = true;
    const deltaPct = (dx / Math.max(400, window.innerWidth)) * 100;
    const next = Math.max(6, Math.min(94, dragStartPercent + deltaPct));
    facingRight = deltaPct >= 0;
    onMoveX(next);
  }

  function onPointerUp(e: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (!movedDuringDrag) {
      triggerPet();
    }
  }
</script>

<svelte:window bind:innerWidth={winW} bind:innerHeight={winH} />

{#snippet head(x: number, y: number, asleep: boolean)}
  <g transform={`translate(${x} ${y})`}>
    <path d="M-9 -4L-9.5 -16L-1.5 -9.5ZM9 -4L9.5 -16L1.5 -9.5Z" fill={palette.body} />
    <path d="M-7.6 -7L-8 -13L-3.4 -9.4ZM7.6 -7L8 -13L3.4 -9.4Z" fill={palette.ear} />
    <ellipse rx="11.5" ry="10" fill="url(#cat-fur)" />
    {#if cat.fur_preset === "siamese"}
      <ellipse cx="1.5" cy="2" rx="7" ry="6" fill={palette.stripe} opacity="0.75" />
    {:else}
      <ellipse cx="1.5" cy="4" rx="5.4" ry="4" fill={palette.belly} />
    {/if}
    {#if cat.fur_preset === "oren" || cat.fur_preset === "abu"}
      <path d="M-3 -9.4L-2.4 -5.4M0.4 -9.8L0.4 -5.6M3.8 -9.4L3.2 -5.4" stroke={palette.stripe} stroke-width="1.5" stroke-linecap="round" />
    {:else if cat.fur_preset === "calico"}
      <path d="M-11 -2C-11 -8 -6 -10 -1 -9.8C-1 -5 -5 -1 -11 -2Z" fill={palette.stripe} />
    {/if}
    {#if asleep || blinking || moodState === "happy"}
      <path d="M-5.6 -0.4Q-3.6 1.4 -1.8 -0.4M4 -0.4Q5.8 1.4 7.4 -0.4" fill="none" stroke="#1b1a1f" stroke-width="1.3" stroke-linecap="round" />
    {:else}
      <ellipse cx="-3.6" cy="-0.8" rx="1.8" ry="2.1" fill="#c9b23c" />
      <ellipse cx="5.6" cy="-0.8" rx="1.8" ry="2.1" fill="#c9b23c" />
      <ellipse cx="-3.3" cy="-0.8" rx="0.9" ry="1.9" fill="#121014" />
      <ellipse cx="5.9" cy="-0.8" rx="0.9" ry="1.9" fill="#121014" />
    {/if}
    <path d="M0.2 2.2L2.8 2.2L1.5 3.8Z" fill={palette.nose} />
  </g>
{/snippet}

{#if cat.enabled}
  <div
    role="button"
    tabindex="0"
    aria-label={`Kucing peliharaan ${cat.name}`}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onkeydown={(e) => e.key === "Enter" && triggerPet()}
    class="group fixed z-30 -translate-x-1/2 -translate-y-full cursor-pointer px-2 pt-2 outline-none select-none"
    style={`left: ${cat.x_percent}%; top: ${spot.top}px; transition: left ${glideMs}ms linear, top ${glideMs}ms linear;`}
  >
    {#each hearts as h (h)}
      <span class="animate-heart-rise pointer-events-none absolute -top-4 left-1/2 text-sm">❤️</span>
    {/each}

    <!-- Nama muncul saat disentuh kursor, agar trotoar tetap bersih -->
    <div
      class={`pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap shadow-md backdrop-blur-md transition-opacity duration-200 ${
        bubble ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
      }`}
      style={`background: ${theme.widgetBg}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary};`}
    >
      {bubble ?? `🐾 ${cat.name}`}
    </div>

    <svg
      viewBox="0 0 110 80"
      class={`block transition-transform duration-300 ${paused ? "cat-still" : ""}`}
      style={`height: ${spot.size}px; width: ${(spot.size * 110) / 80}px; filter: ${dim}; transform: scaleX(${facingRight ? 1 : -1}) translateY(${moodState === "happy" ? -3 : 0}px);`}
    >
      <defs>
        <linearGradient id="cat-fur" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color={`color-mix(in srgb, ${palette.body} 84%, white)`} />
          <stop offset="0.45" stop-color={palette.body} />
          <stop offset="1" stop-color={`color-mix(in srgb, ${palette.body} 68%, black)`} />
        </linearGradient>
        <radialGradient id="cat-shadow">
          <stop offset="0" stop-color="#000" stop-opacity="0.5" />
          <stop offset="1" stop-color="#000" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="52" cy="75" rx="42" ry="5" fill="url(#cat-shadow)" />

      {#if moodState === "sleeping"}
        <g class="animate-cat-breathe">
          <path d="M20 66C18 50 36 44 54 45C74 46 88 54 86 66C84 76 26 78 20 66Z" fill="url(#cat-fur)" />
          {#if cat.fur_preset === "calico"}<ellipse cx="42" cy="54" rx="11" ry="6" fill={palette.stripe} />{/if}
          {@render head(76, 62, true)}
          <path d="M22 68C34 77 54 77 68 73" fill="none" stroke={`color-mix(in srgb, ${palette.body} 82%, black)`} stroke-width="7" stroke-linecap="round" />
        </g>
      {:else if moodState === "walking" || dragging}
        {@const far = `color-mix(in srgb, ${palette.body} 62%, black)`}
        <g stroke-width="6.4" stroke-linecap="round" fill="none">
          <path class="cat-leg cat-leg-b" d="M34 52L33 73" stroke={far} />
          <path class="cat-leg cat-leg-a" d="M74 52L74 73" stroke={far} />
          <path d="M22 46C10 42 6 28 12 14" stroke={palette.body} stroke-width="5.6" class="animate-tail-wag" style="transform-origin: 100% 100%;" />
        </g>
        <path d="M19 47C19 35 34 33 50 35C62 36 72 32 80 36C87 42 83 56 72 58C58 61 38 61 27 58C21 56 19 52 19 47Z" fill="url(#cat-fur)" />
        {#if cat.fur_preset === "oren" || cat.fur_preset === "abu"}
          <path d="M36 35L37 46M45 35L46 47M54 36L54 47M63 35.6L62 45" stroke={palette.stripe} stroke-width="2.4" stroke-linecap="round" opacity="0.8" />
        {:else if cat.fur_preset === "calico"}
          <path d="M30 35C40 32 48 34 52 36C50 46 36 48 30 42Z" fill={palette.stripe} />
        {/if}
        <g stroke-width="6.8" stroke-linecap="round" fill="none">
          <path class="cat-leg cat-leg-a" d="M29 51L28 73" stroke={palette.body} />
          <path class="cat-leg cat-leg-b" d="M76 51L77 73" stroke={cat.fur_preset === "tuxedo" ? palette.belly : palette.body} />
        </g>
        {@render head(88, 30, false)}
      {:else}
        <path d="M36 70C22 76 14 68 20 58" fill="none" stroke={palette.body} stroke-width="6" stroke-linecap="round" class="animate-tail-wag" style="transform-origin: 100% 100%;" />
        <g class="animate-cat-breathe">
          <path d="M32 75C25 60 33 44 48 35C60 29 69 38 70 50L73 75Z" fill="url(#cat-fur)" />
          <path d="M60 40C68 42 70 54 69 64C64 62 58 52 60 40Z" fill={palette.belly} />
          {#if cat.fur_preset === "oren" || cat.fur_preset === "abu"}
            <path d="M39 45L46 50M35 53L43 57M33 61L41 64" stroke={palette.stripe} stroke-width="2.6" stroke-linecap="round" opacity="0.8" />
          {:else if cat.fur_preset === "calico"}
            <path d="M36 47C44 40 50 44 48 54C44 60 34 60 32 56Z" fill={palette.stripe} />
          {/if}
          <path d="M66 54L67 73M59 58L60 74" stroke={cat.fur_preset === "tuxedo" ? palette.belly : palette.body} stroke-width="6" stroke-linecap="round" />
          {@render head(64, 24, false)}
        </g>
      {/if}
    </svg>
    <!-- Bagian kendaraan & orang yang lewat di depan kucing (digambar engine) -->
    <canvas
      bind:this={coverEl}
      class="pointer-events-none absolute"
      style={`left: 4px; bottom: -4px; width: ${(spot.size * 110) / 80 + 8}px; height: ${spot.size + 8}px;`}
    ></canvas>
  </div>
{/if}

<style>
  .cat-leg {
    transform-box: fill-box;
    transform-origin: 50% 0;
    animation: cat-step 0.62s ease-in-out infinite alternate;
  }
  .cat-leg-a {
    --swing: 22deg;
  }
  .cat-leg-b {
    --swing: -22deg;
  }
  .cat-still :global(*) {
    animation-play-state: paused;
  }
  @keyframes cat-step {
    from {
      transform: rotate(var(--swing));
    }
    to {
      transform: rotate(calc(var(--swing) * -1));
    }
  }
</style>
