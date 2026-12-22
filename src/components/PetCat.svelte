<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { playCatMeow } from "../lib/audio";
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
        onMoveX(next);
        setTimeout(() => {
          if (moodState === "walking") moodState = "idle";
        }, 1600);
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

{#if cat.enabled}
  <div
    role="button"
    tabindex="0"
    aria-label={`Kucing peliharaan ${cat.name}`}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onkeydown={(e) => e.key === "Enter" && triggerPet()}
    class="group fixed z-30 flex -translate-x-1/2 -translate-y-full cursor-pointer flex-col items-center select-none transition-[left] duration-1000 ease-in-out"
    style={`left: ${cat.x_percent}%; top: ${theme.catZoneYPercent + 10}%;`}
  >
    <!-- Floating hearts -->
    {#each hearts as h (h)}
      <span class="animate-heart-rise pointer-events-none absolute -top-6 text-base">
        ❤️
      </span>
    {/each}

    <!-- Speech bubble -->
    {#if bubble}
      <div
        class="mb-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-md backdrop-blur-md"
        style={`background: ${theme.widgetBg}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary};`}
      >
        {bubble}
      </div>
    {/if}

    <!-- Animated SVG Cat -->
    <svg
      viewBox="0 0 120 105"
      class={`h-24 w-28 drop-shadow-md transition-transform duration-300 ${
        moodState === "happy" ? "-translate-y-1.5 scale-105" : ""
      }`}
      style={`transform: scaleX(${facingRight ? 1 : -1});`}
    >
      <!-- Soft shadow on desk -->
      <ellipse cx="58" cy="96" rx="34" ry="6" fill="rgba(0,0,0,0.22)" />

      <!-- Tail -->
      <path
        d="M84,78 Q108,65 102,42 Q99,32 92,37"
        fill="none"
        stroke={palette.body}
        stroke-width="10"
        stroke-linecap="round"
        class={paused || moodState === "sleeping" ? "" : "animate-tail-wag"}
      />

      {#if moodState === "sleeping"}
        <!-- Curled sleeping cat -->
        <g class="animate-cat-breathe">
          <ellipse cx="58" cy="76" rx="32" ry="19" fill={palette.body} />
          <ellipse cx="52" cy="80" rx="18" ry="10" fill={palette.belly} opacity="0.7" />
          <circle cx="38" cy="68" r="18" fill={palette.body} />
          <polygon points="24,57 26,41 37,52" fill={palette.body} />
          <polygon points="41,52 51,41 53,57" fill={palette.body} />
          <polygon points="26,54 27,45 34,52" fill={palette.ear} />
          <polygon points="43,52 49,45 51,54" fill={palette.ear} />
          <!-- Closed sleepy eyes -->
          <path d="M29,68 Q33,71 37,68" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round" />
          <path d="M41,68 Q45,71 49,68" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round" />
          <text x="58" y="45" fill={theme.accent} font-size="11" font-weight="bold">zZz</text>
        </g>
      {:else}
        <!-- Sitting/Walking Cat Body -->
        <g class={paused ? "" : "animate-cat-breathe"}>
          <!-- Torso -->
          <ellipse cx="60" cy="72" rx="25" ry="22" fill={palette.body} />
          <ellipse cx="56" cy="75" rx="14" ry="16" fill={palette.belly} />

          <!-- Calico patches / stripes -->
          {#if cat.fur_preset === "calico"}
            <circle cx="72" cy="68" r="9" fill="#E87D2E" />
            <circle cx="48" cy="80" r="7" fill="#2A2B36" />
          {:else if cat.fur_preset === "oren"}
            <path d="M68,62 Q78,66 72,74" fill="none" stroke={palette.stripe} stroke-width="3" stroke-linecap="round" />
            <path d="M66,73 Q77,77 70,84" fill="none" stroke={palette.stripe} stroke-width="3" stroke-linecap="round" />
          {/if}

          <!-- Front Paws -->
          <ellipse cx="47" cy="91" rx="7" ry="4.5" fill={palette.belly} />
          <ellipse cx="66" cy="91" rx="7" ry="4.5" fill={palette.belly} />

          <!-- Head -->
          <circle cx="52" cy="43" r="22" fill={palette.body} />
          {#if cat.fur_preset === "siamese"}
            <ellipse cx="52" cy="47" rx="13" ry="10" fill={palette.stripe} opacity="0.72" />
          {/if}

          <!-- Ears -->
          <polygon points="33,31 31,11 45,23" fill={palette.body} />
          <polygon points="59,23 73,11 71,31" fill={palette.body} />
          <polygon points="35,28 34,15 43,23" fill={palette.ear} />
          <polygon points="61,23 70,15 69,28" fill={palette.ear} />

          <!-- Eyes -->
          {#if blinking || moodState === "happy"}
            <path d="M40,42 Q44,38 48,42" fill="none" stroke="#1E293B" stroke-width="2.4" stroke-linecap="round" />
            <path d="M56,42 Q60,38 64,42" fill="none" stroke="#1E293B" stroke-width="2.4" stroke-linecap="round" />
          {:else}
            <circle cx="44" cy="42" r="3.4" fill="#1E293B" />
            <circle cx="60" cy="42" r="3.4" fill="#1E293B" />
            <circle cx="43" cy="40.8" r="1.2" fill="#FFFFFF" />
            <circle cx="59" cy="40.8" r="1.2" fill="#FFFFFF" />
          {/if}

          <!-- Nose & Mouth -->
          <polygon points="50,47 54,47 52,50" fill={palette.nose} />
          <path d="M48,51 Q52,54 52,50 Q52,54 56,51" fill="none" stroke="#334155" stroke-width="1.5" stroke-linecap="round" />

          <!-- Blush when happy -->
          {#if moodState === "happy"}
            <ellipse cx="38" cy="47" rx="3.5" ry="2" fill="#FB7185" opacity="0.55" />
            <ellipse cx="66" cy="47" rx="3.5" ry="2" fill="#FB7185" opacity="0.55" />
          {/if}
        </g>
      {/if}
    </svg>

    <!-- Cat Name Tag -->
    <div
      class="-mt-1 rounded-full border px-2 py-0.5 text-[10px] font-bold opacity-85 shadow-sm transition group-hover:opacity-100"
      style={`background: ${theme.widgetBg}; border-color: ${theme.widgetBorder}; color: ${theme.textPrimary};`}
    >
      🐾 {cat.name}
    </div>
  </div>
{/if}
