<script lang="ts">
  import type { ThemeDefinition } from "../lib/types";
  import HospitalScene from "./HospitalScene.svelte";

  interface Props {
    theme: ThemeDefinition;
    paused?: boolean;
  }

  let { theme, paused = false }: Props = $props();
</script>

{#if theme.motif === "hospital"}
  <HospitalScene {paused} />
{:else}
<div
  class="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-all duration-700"
  style={`background: linear-gradient(155deg, ${theme.bgGradient[0]} 0%, ${theme.bgGradient[1]} 55%, ${theme.bgGradient[2]} 100%);`}
>
  <svg
    viewBox="0 0 1600 900"
    preserveAspectRatio="xMidYMid slice"
    class="h-full w-full"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <linearGradient id="deskTopGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color={theme.deskColor} />
        <stop offset="100%" stop-color={theme.deskEdge} />
      </linearGradient>
      <radialGradient id="ambientGlow" cx="50%" cy="28%" r="55%">
        <stop offset="0%" stop-color={theme.accent} stop-opacity="0.22" />
        <stop offset="100%" stop-color={theme.accent} stop-opacity="0" />
      </radialGradient>
      <pattern id="pegDots" width="36" height="36" patternUnits="userSpaceOnUse">
        <circle cx="18" cy="18" r="3.4" fill="rgba(120, 82, 18, 0.28)" />
      </pattern>
      <pattern id="greenhouseGrid" width="120" height="140" patternUnits="userSpaceOnUse">
        <path d="M 120 0 L 0 0 0 140" fill="none" stroke="rgba(40, 115, 85, 0.2)" stroke-width="4" />
      </pattern>
    </defs>

    <!-- Soft ambient wash -->
    <rect width="1600" height="900" fill="url(#ambientGlow)" />

    <!-- THEME-SPECIFIC BACKGROUND & DECOR -->
    {#if theme.motif === "pegboard"}
      <rect x="70" y="55" width="1460" height="585" rx="22" fill="#F6D55C" stroke="#D9A82C" stroke-width="5" />
      <rect x="90" y="75" width="1420" height="545" rx="14" fill="url(#pegDots)" />
      <!-- Hanging shelf & memo cards -->
      <rect x="650" y="120" width="230" height="18" rx="6" fill="#D59A5A" />
      <rect x="678" y="84" width="36" height="36" rx="6" fill="#E86F52" />
      <circle cx="755" cy="96" r="18" fill="#52B788" />
      <rect x="795" y="72" width="44" height="48" rx="4" fill="#FFFDF7" />
    {:else if theme.motif === "ramadhan"}
      <!-- Crescent moon & Islamic arch window -->
      <path d="M560,695 L560,250 Q800,70 1040,250 L1040,695 Z" fill="rgba(10,16,34,0.55)" stroke="#F4C452" stroke-opacity="0.35" stroke-width="4" />
      <circle cx="885" cy="215" r="46" fill="#FCE08B" />
      <circle cx="904" cy="202" r="40" fill="#182442" />
      <!-- Hanging brass lanterns -->
      {#each [260, 420, 1180, 1340] as lx, idx}
        <line x1={lx} y1="0" x2={lx} y2={135 + (idx % 2) * 45} stroke="#F4C452" stroke-width="2" opacity="0.7" />
        <g transform={`translate(${lx}, ${135 + (idx % 2) * 45})`} class="animate-float-slow">
          <polygon points="0,-16 14,0 10,28 -10,28 -14,0" fill="#F4C452" opacity="0.9" />
          <polygon points="0,-10 8,0 6,22 -6,22 -8,0" fill="#FFF4C2" />
          <circle cx="0" cy="12" r="28" fill="#F4C452" opacity="0.16" />
        </g>
      {/each}
    {:else if theme.motif === "newyear"}
      <!-- City skyline silhouettes & festive garland -->
      <g fill="#120E28" opacity="0.88">
        <rect x="80" y="390" width="110" height="310" />
        <rect x="210" y="320" width="95" height="380" />
        <rect x="330" y="420" width="130" height="280" />
        <rect x="640" y="340" width="120" height="360" />
        <rect x="780" y="280" width="105" height="420" />
        <rect x="1150" y="360" width="135" height="340" />
        <rect x="1310" y="310" width="140" height="390" />
      </g>
      <path d="M0,70 Q400,150 800,65 Q1200,145 1600,60" fill="none" stroke="#FFD166" stroke-width="3" opacity="0.65" />
    {:else if theme.motif === "rainy_window"}
      <!-- Large cozy rainy window -->
      <rect x="370" y="65" width="860" height="585" rx="14" fill="#162330" stroke="#4D6175" stroke-width="14" />
      <line x1="800" y1="65" x2="800" y2="650" stroke="#4D6175" stroke-width="10" />
      <line x1="370" y1="355" x2="1230" y2="355" stroke="#4D6175" stroke-width="10" />
      <circle cx="980" cy="175" r="34" fill="#B5D3E7" opacity="0.22" />
      <!-- Steaming mug on desk -->
      <rect x="1080" y="625" width="66" height="54" rx="10" fill="#E6EEF2" />
      <path d="M1146,638 Q1168,638 1168,655 Q1168,670 1146,670" fill="none" stroke="#E6EEF2" stroke-width="7" />
    {:else if theme.motif === "sakura"}
      <!-- Shoji window & cherry blossom branch -->
      <rect x="420" y="55" width="760" height="590" rx="10" fill="rgba(255,255,255,0.48)" stroke="#C69C82" stroke-width="12" />
      <line x1="800" y1="55" x2="800" y2="645" stroke="#C69C82" stroke-width="6" />
      <line x1="420" y1="250" x2="1180" y2="250" stroke="#C69C82" stroke-width="5" />
      <line x1="420" y1="450" x2="1180" y2="450" stroke="#C69C82" stroke-width="5" />
      <path d="M0,120 Q280,175 560,115 Q720,85 880,150" fill="none" stroke="#6F4E42" stroke-width="14" stroke-linecap="round" />
      {#each [[210,128],[350,152],[490,118],[640,104],[790,132],[910,155]] as [bx, by]}
        <circle cx={bx} cy={by} r="26" fill="#F8A5C2" opacity="0.88" />
        <circle cx={bx+18} cy={by-14} r="18" fill="#FFC4D9" opacity="0.9" />
      {/each}
    {:else if theme.motif === "beach"}
      <!-- Sun, ocean horizon & palm leaves -->
      <circle cx="1150" cy="180" r="64" fill="#FFF3B0" opacity="0.92" />
      <rect x="0" y="455" width="1600" height="235" fill="#2AA8C9" opacity="0.72" />
      <path d="M0,475 Q400,455 800,475 T1600,475" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="0.55" />
      <path d="M1320,700 Q1380,420 1480,180" fill="none" stroke="#7A5230" stroke-width="22" stroke-linecap="round" />
      <path d="M1480,180 Q1320,120 1240,195" fill="none" stroke="#3E8E5A" stroke-width="18" stroke-linecap="round" />
      <path d="M1480,180 Q1400,60 1310,95" fill="none" stroke="#4CA66B" stroke-width="16" stroke-linecap="round" />
      <path d="M1480,180 Q1580,110 1620,175" fill="none" stroke="#3E8E5A" stroke-width="18" stroke-linecap="round" />
    {:else if theme.motif === "night_lamp"}
      <!-- Warm desk lamp cone -->
      <polygon points="1220,255 960,695 1480,695" fill="rgba(255, 198, 120, 0.14)" />
      <path d="M1260,680 L1260,360 L1215,255" fill="none" stroke="#6E655F" stroke-width="12" stroke-linecap="round" />
      <polygon points="1175,260 1260,260 1240,210 1195,210" fill="#F5A65B" />
      <circle cx="520" cy="180" r="42" fill="#FFF4D2" opacity="0.16" />
    {:else if theme.motif === "gallery"}
      <!-- Curated art frames on wall -->
      <rect x="520" y="95" width="175" height="225" rx="4" fill="#FAF6EE" stroke="#8C6D4F" stroke-width="10" />
      <circle cx="607" cy="205" r="45" fill="#D97A54" opacity="0.82" />
      <rect x="745" y="135" width="210" height="165" rx="4" fill="#FAF6EE" stroke="#5E4D3B" stroke-width="10" />
      <path d="M770,275 L830,195 L895,255 L935,215 L935,275 Z" fill="#4E7A66" opacity="0.85" />
      <rect x="1005" y="85" width="150" height="205" rx="4" fill="#FAF6EE" stroke="#8C6D4F" stroke-width="10" />
      <rect x="1038" y="125" width="84" height="125" fill="#E3B25B" opacity="0.8" />
    {:else if theme.motif === "plants" || theme.motif === "greenhouse"}
      {#if theme.motif === "greenhouse"}
        <rect width="1600" height="690" fill="url(#greenhouseGrid)" />
      {/if}
      <!-- Floating wooden shelf & potted plants -->
      <rect x="440" y="210" width="720" height="20" rx="6" fill="#A67B5B" />
      <rect x="500" y="138" width="58" height="72" rx="8" fill="#C96A4B" />
      <ellipse cx="529" cy="112" rx="34" ry="26" fill="#3D8B58" />
      <ellipse cx="505" cy="122" rx="22" ry="16" fill="#4CA368" />
      <rect x="775" y="148" width="52" height="62" rx="8" fill="#E6CCB2" />
      <path d="M801,148 Q770,95 790,78 Q812,102 801,148" fill="#2F7D4C" />
      <path d="M801,148 Q835,98 815,80 Q795,105 801,148" fill="#3E995F" />
      <rect x="1025" y="130" width="64" height="80" rx="10" fill="#B5654A" />
      <circle cx="1057" cy="108" r="36" fill="#2F7D4C" />
    {:else if theme.motif === "pink_room"}
      <!-- Fluffy cloud neon & arch shelf -->
      <path d="M620,690 L620,260 Q800,115 980,260 L980,690 Z" fill="rgba(255,255,255,0.34)" />
      <g fill="#FFFFFF" opacity="0.85">
        <circle cx="745" cy="215" r="36" />
        <circle cx="795" cy="200" r="46" />
        <circle cx="848" cy="218" r="34" />
        <rect x="740" y="215" width="112" height="36" rx="18" />
      </g>
    {:else if theme.motif === "lotus"}
      <!-- Lotus pond backdrop -->
      <ellipse cx="800" cy="495" rx="520" ry="120" fill="#6BB8A8" opacity="0.48" />
      <ellipse cx="640" cy="505" rx="75" ry="24" fill="#3E8E75" />
      <ellipse cx="940" cy="485" rx="85" ry="26" fill="#3E8E75" />
      <path d="M640,498 Q620,450 640,432 Q660,450 640,498" fill="#F29CB8" />
      <path d="M640,498 Q605,465 612,445 Q635,465 640,498" fill="#F7BBD0" />
      <path d="M640,498 Q675,465 668,445 Q645,465 640,498" fill="#F7BBD0" />
    {:else if theme.motif === "gamer"}
      <!-- RGB wall panels & dual glow -->
      <polygon points="560,180 630,140 700,180 700,260 630,300 560,260" fill="none" stroke="#00E5FF" stroke-width="5" opacity="0.65" />
      <polygon points="710,210 780,170 850,210 850,290 780,330 710,290" fill="none" stroke="#A855F7" stroke-width="5" opacity="0.65" />
      <polygon points="860,165 930,125 1000,165 1000,245 930,285 860,245" fill="none" stroke="#EC4899" stroke-width="5" opacity="0.65" />
      <rect x="440" y="684" width="720" height="6" rx="3" fill="#00E5FF" opacity="0.7" />
    {:else if theme.motif === "cabin"}
      <!-- Pine mountains through cabin window -->
      <rect x="450" y="75" width="700" height="515" rx="8" fill="#1E3040" stroke="#5A3921" stroke-width="20" />
      <polygon points="460,580 650,290 830,580" fill="#2A4459" />
      <polygon points="720,580 940,250 1140,580" fill="#21384B" />
      <polygon points="650,290 612,348 688,348" fill="#EAF4FC" />
      <polygon points="940,250 895,318 985,318" fill="#EAF4FC" />
    {:else if theme.motif === "cafe"}
      <!-- Warm cafe menu board & pendant lights -->
      <rect x="570" y="125" width="460" height="290" rx="10" fill="#231915" stroke="#8C5E3C" stroke-width="10" />
      <text x="800" y="210" text-anchor="middle" fill="#F3D6B6" font-size="34" font-family="Georgia, serif">CAFE MENU</text>
      <line x1="650" y1="235" x2="950" y2="235" stroke="#E3A667" stroke-width="2" opacity="0.6" />
      <text x="800" y="285" text-anchor="middle" fill="#D5B9A0" font-size="22" font-family="monospace">Espresso • Matcha • Croissant</text>
      {#each [420, 1180] as px}
        <line x1={px} y1="0" x2={px} y2="145" stroke="#1A120E" stroke-width="4" />
        <path d={`M${px-36},175 Q${px},125 ${px+36},175 Z`} fill="#D48C46" />
        <circle cx={px} cy="190" r="55" fill="#F8C87A" opacity="0.14" />
      {/each}
    {:else if theme.motif === "music"}
      <!-- Studio acoustic foam & vinyl records -->
      {#each [500, 740, 980] as vx, i}
        <circle cx={vx} cy="215" r="78" fill="#121018" stroke="#3F3454" stroke-width="4" />
        <circle cx={vx} cy="215" r="24" fill={i === 1 ? "#FF6B6B" : "#F4C452"} />
        <circle cx={vx} cy="215" r="6" fill="#121018" />
      {/each}
    {:else if theme.motif === "vanity"}
      <!-- Hollywood mirror arch & glowing bulbs -->
      <path d="M590,690 L590,260 Q800,110 1010,260 L1010,690 Z" fill="rgba(255,255,255,0.62)" stroke="#E3B7A8" stroke-width="12" />
      {#each [605, 650, 715, 800, 885, 950, 995] as bx, i}
        <circle cx={bx} cy={285 - Math.sin((i / 6) * Math.PI) * 115} r="12" fill="#FFF7D6" stroke="#E8C28B" stroke-width="2" />
      {/each}
    {:else if theme.motif === "boho"}
      <!-- Boho terracotta sun & macrame -->
      <circle cx="800" cy="360" r="175" fill="#D47451" opacity="0.28" />
      <path d="M675,140 L925,140" stroke="#8E6242" stroke-width="8" stroke-linecap="round" />
      <polygon points="700,145 900,145 800,315" fill="none" stroke="#F6EFE6" stroke-width="5" />
    {:else if theme.motif === "retro70"}
      <!-- 70s groovy rainbow curves -->
      <path d="M120,690 A680,680 0 0,1 1480,690" fill="none" stroke="#E06A3B" stroke-width="46" opacity="0.52" />
      <path d="M210,690 A590,590 0 0,1 1390,690" fill="none" stroke="#E89E3C" stroke-width="46" opacity="0.55" />
      <path d="M300,690 A500,500 0 0,1 1300,690" fill="none" stroke="#7A9A5B" stroke-width="46" opacity="0.52" />
    {:else if theme.motif === "study"}
      <!-- Study bookshelf & mini globe -->
      <rect x="460" y="185" width="680" height="18" rx="5" fill="#9E764C" />
      <rect x="500" y="102" width="26" height="83" rx="3" fill="#3B6CB7" />
      <rect x="530" y="114" width="24" height="71" rx="3" fill="#D96B43" />
      <rect x="558" y="96" width="28" height="89" rx="3" fill="#49986B" />
      <circle cx="1055" cy="135" r="36" fill="#5D9CEC" stroke="#8C6239" stroke-width="5" />
    {:else}
      <!-- Minimal / Essentials / Wood / Kos / Vintage clean architectural backdrop -->
      <rect x="430" y="85" width="740" height="460" rx="16" fill="rgba(255,255,255,0.16)" stroke={theme.widgetBorder} stroke-width="2" />
      <circle cx="800" cy="270" r="140" fill={theme.accent} opacity="0.08" />
    {/if}

    <!-- DESK SURFACE (Foreground Bottom) -->
    <rect x="0" y="688" width="1600" height="22" fill={theme.deskEdge} opacity="0.85" />
    <rect x="0" y="704" width="1600" height="196" fill="url(#deskTopGrad)" />
    <line x1="0" y1="688" x2="1600" y2="688" stroke="rgba(255,255,255,0.22)" stroke-width="2" />
  </svg>
</div>
{/if}
