<script lang="ts">
  import { onMount } from "svelte";
  import type { ParticleKind } from "../lib/types";

  interface Props {
    kind: ParticleKind;
    color: string;
    paused: boolean;
  }

  let { kind, color, paused }: Props = $props();
  let canvasEl: HTMLCanvasElement | null = null;

  interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    alpha: number;
    rot: number;
    vRot: number;
    life: number;
    maxLife: number;
    hue?: string;
  }

  onMount(() => {
    const canvas = canvasEl;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", onResize);

    const particles: Particle[] = [];

    const spawnParticle = (initial = false): Particle => {
      const k = kind;
      if (k === "rain") {
        return {
          x: Math.random() * (width + 120),
          y: initial ? Math.random() * height : -20,
          vx: -1.8 - Math.random() * 1.2,
          vy: 9 + Math.random() * 5,
          size: 10 + Math.random() * 12,
          alpha: 0.25 + Math.random() * 0.45,
          rot: 0,
          vRot: 0,
          life: 0,
          maxLife: 999,
        };
      }
      if (k === "sakura") {
        return {
          x: Math.random() * width,
          y: initial ? Math.random() * height : -15,
          vx: -0.4 + Math.random() * 1.1,
          vy: 0.7 + Math.random() * 0.9,
          size: 5 + Math.random() * 5,
          alpha: 0.55 + Math.random() * 0.4,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.04,
          life: 0,
          maxLife: 999,
        };
      }
      if (k === "snow") {
        return {
          x: Math.random() * width,
          y: initial ? Math.random() * height : -10,
          vx: (Math.random() - 0.5) * 0.6,
          vy: 0.6 + Math.random() * 1.1,
          size: 2 + Math.random() * 3.5,
          alpha: 0.4 + Math.random() * 0.5,
          rot: 0,
          vRot: 0,
          life: 0,
          maxLife: 999,
        };
      }
      if (k === "fireworks") {
        const cx = width * (0.18 + Math.random() * 0.64);
        const cy = height * (0.14 + Math.random() * 0.32);
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.8 + Math.random() * 2.5;
        const palette = ["#FFD166", "#FF6B6B", "#72EFDD", "#F78FB3", "#FFF3B0"];
        return {
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2 + Math.random() * 2,
          alpha: 1,
          rot: 0,
          vRot: 0,
          life: Math.random() * 40,
          maxLife: 55 + Math.random() * 35,
          hue: palette[Math.floor(Math.random() * palette.length)],
        };
      }
      if (k === "lanterns" || k === "fireflies") {
        return {
          x: Math.random() * width,
          y: initial ? Math.random() * height * 0.8 : height * 0.78,
          vx: (Math.random() - 0.5) * 0.45,
          vy: k === "lanterns" ? -0.25 - Math.random() * 0.35 : (Math.random() - 0.5) * 0.35,
          size: k === "lanterns" ? 3 + Math.random() * 3.5 : 2 + Math.random() * 2.5,
          alpha: 0.35 + Math.random() * 0.55,
          rot: Math.random() * Math.PI * 2,
          vRot: 0.03,
          life: 0,
          maxLife: 999,
        };
      }
      if (k === "bubbles" || k === "notes" || k === "sparkles") {
        return {
          x: Math.random() * width,
          y: initial ? Math.random() * height : height + 15,
          vx: (Math.random() - 0.5) * 0.5,
          vy: -0.4 - Math.random() * 0.7,
          size: 3 + Math.random() * 4,
          alpha: 0.3 + Math.random() * 0.5,
          rot: Math.random() * Math.PI * 2,
          vRot: 0.02,
          life: 0,
          maxLife: 999,
        };
      }
      // dust
      return {
        x: Math.random() * width,
        y: Math.random() * height * 0.82,
        vx: (Math.random() - 0.5) * 0.25,
        vy: -0.1 - Math.random() * 0.2,
        size: 1.5 + Math.random() * 2.2,
        alpha: 0.25 + Math.random() * 0.45,
        rot: Math.random() * Math.PI * 2,
        vRot: 0.02,
        life: 0,
        maxLife: 999,
      };
    };

    const targetCount = () => {
      if (kind === "none") return 0;
      if (kind === "rain") return 85;
      if (kind === "fireworks") return 45;
      if (kind === "sakura" || kind === "snow") return 34;
      return 24;
    };

    let lastKind: ParticleKind = kind;
    const syncPool = () => {
      if (lastKind !== kind) {
        particles.length = 0;
        lastKind = kind;
      }
      const wanted = targetCount();
      while (particles.length < wanted) {
        particles.push(spawnParticle(true));
      }
      if (particles.length > wanted) {
        particles.length = wanted;
      }
    };

    let lastTime = 0;
    const tick = (time: number) => {
      rafId = requestAnimationFrame(tick);
      if (paused || kind === "none") {
        if (paused || kind === "none") {
          ctx.clearRect(0, 0, width, height);
        }
        return;
      }
      // Cap around ~45-60fps smoothly
      if (time - lastTime < 16) return;
      lastTime = time;

      syncPool();
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        p.life += 1;

        if (kind === "fireworks") {
          p.vy += 0.028;
          const fade = Math.max(0, 1 - p.life / p.maxLife);
          ctx.globalAlpha = fade;
          ctx.fillStyle = p.hue ?? color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          if (p.life >= p.maxLife) {
            particles[i] = spawnParticle(false);
          }
          continue;
        }

        if (kind === "rain") {
          ctx.strokeStyle = color;
          ctx.globalAlpha = p.alpha;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 1.4, p.y + p.size);
          ctx.stroke();
        } else if (kind === "sakura") {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.56, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (kind === "notes") {
          ctx.save();
          ctx.globalAlpha = p.alpha * (0.7 + 0.3 * Math.sin(p.rot));
          ctx.fillStyle = color;
          ctx.font = `${Math.round(p.size * 3)}px sans-serif`;
          ctx.fillText(i % 2 === 0 ? "♪" : "♫", p.x, p.y);
          ctx.restore();
        } else if (kind === "sparkles") {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = p.alpha * (0.5 + 0.5 * Math.sin(time * 0.004 + i));
          ctx.fillStyle = color;
          ctx.fillRect(-p.size / 2, -0.8, p.size, 1.6);
          ctx.fillRect(-0.8, -p.size / 2, 1.6, p.size);
          ctx.restore();
        } else {
          ctx.globalAlpha = p.alpha * (0.65 + 0.35 * Math.sin(time * 0.003 + i));
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }

        if (
          p.y > height + 30 ||
          p.y < -30 ||
          p.x < -40 ||
          p.x > width + 40
        ) {
          particles[i] = spawnParticle(false);
        }
      }
      ctx.globalAlpha = 1;
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
    };
  });
</script>

<canvas
  bind:this={canvasEl}
  class="pointer-events-none fixed inset-0 z-10 h-full w-full"
></canvas>
