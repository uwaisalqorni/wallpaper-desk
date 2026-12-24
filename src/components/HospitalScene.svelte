<script lang="ts">
  import { onMount } from "svelte";
  import thumbUrl from "../assets/rsi/thumb.webp?inline";
  import type { RsiEngine } from "../lib/rsi/engine";
  import { refreshLiveWeather, rsi } from "../lib/rsi/state.svelte";

  interface Props {
    paused?: boolean;
  }

  let { paused = false }: Props = $props();
  let canvasEl = $state<HTMLCanvasElement | null>(null);
  let engine: RsiEngine | null = null;
  let failed = $state(false);
  let ready = $state(false);
  let fallbackUrl = $state(thumbUrl);
  let fallbackHour = $state(new Date().getHours());

  onMount(() => {
    let alive = true;
    // three.js + aset dimuat terpisah (lazy) agar widget tampil lebih dulu
    void import("../lib/rsi/engine")
      .then(async (mod) => {
        fallbackUrl = mod.PHOTO_URL;
        if (!canvasEl) throw new Error("Kanvas belum siap");
        const e = await mod.createRsiEngine(canvasEl);
        if (!alive) {
          e.dispose();
          return;
        }
        engine = e;
        e.setPaused(paused);
        ready = true;
      })
      .catch((err) => {
        console.error("[RSI] WebGL tidak tersedia, memakai foto statis:", err);
        failed = true;
        rsi.status.webgl = false;
      });
    void refreshLiveWeather();
    const weatherTimer = setInterval(() => void refreshLiveWeather(), 15 * 60 * 1000);
    const clockTimer = setInterval(() => (fallbackHour = new Date().getHours()), 60 * 1000);
    return () => {
      alive = false;
      clearInterval(weatherTimer);
      clearInterval(clockTimer);
      engine?.dispose();
      engine = null;
    };
  });

  $effect(() => {
    // Dibaca lebih dulu: saat engine masih kosong, `engine?.` melewatkan
    // argumennya sehingga perubahan `paused` tidak pernah terpantau.
    const p = paused;
    engine?.setPaused(p);
  });

  const fallbackFilter = $derived(
    fallbackHour >= 19 || fallbackHour < 5
      ? "brightness(0.38) saturate(0.75) hue-rotate(-12deg)"
      : fallbackHour >= 16
        ? "brightness(0.92) sepia(0.25) saturate(1.2)"
        : "none",
  );
</script>

<div class="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0b1020]">
  {#if !ready || failed}
    <img
      src={fallbackUrl}
      alt="RSI Gondanglegi"
      class="absolute inset-0 h-full w-full object-cover"
      style={`filter: ${failed ? fallbackFilter : "none"}; object-position: 50% 62%;`}
    />
  {/if}
  {#if !failed}
    <canvas
      bind:this={canvasEl}
      class="absolute inset-0 block h-full w-full transition-opacity duration-700"
      style={`opacity: ${ready ? 1 : 0};`}
    ></canvas>
  {/if}
</div>
