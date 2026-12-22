<script lang="ts" generics="T extends string">
  // Pengganti <select>: tombol-tombol pilihan langsung. Popup <select> native
  // sering tidak muncul/lambat di WebView wallpaper (Lively), tombol selalu instan.
  import type { ThemeDefinition } from "../lib/types";

  interface Props {
    theme: ThemeDefinition;
    options: Array<{ value: T; label: string; title?: string }>;
    value: T;
    onChange: (v: T) => void;
    full?: boolean;
  }

  let { theme, options, value, onChange, full = false }: Props = $props();
</script>

<div
  role="radiogroup"
  class={`inline-flex gap-0.5 rounded-lg p-0.5 ${full ? "w-full" : ""}`}
  style={`background: ${theme.isDark ? "rgba(0,0,0,0.3)" : "rgba(0,0,0,0.06)"};`}
>
  {#each options as opt (opt.value)}
    <button
      type="button"
      role="radio"
      aria-checked={opt.value === value}
      title={opt.title ?? opt.label}
      onclick={() => {
        if (opt.value !== value) onChange(opt.value);
      }}
      class={`rounded-md px-2 py-1 text-[11px] leading-none font-semibold whitespace-nowrap transition-colors ${full ? "flex-1" : ""}`}
      style={opt.value === value
        ? `background: ${theme.accent}; color: #fff;`
        : `color: ${theme.textPrimary}; opacity: 0.75;`}
    >
      {opt.label}
    </button>
  {/each}
</div>
