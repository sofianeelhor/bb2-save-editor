<script lang="ts">
  import { ICON_COLUMNS, iconCell } from '../lib/data';
  import type { Mon } from '../lib/mon';

  let { mon, live = false }: { mon: Mon; live?: boolean } = $props();
  const cell = $derived(mon.valid ? iconCell(mon.species, mon.form, mon.gender === 1, mon.isEgg) : -1);
</script>

{#if cell >= 0}
  <i class="icon" class:live style:--x={cell % ICON_COLUMNS} style:--y={Math.floor(cell / ICON_COLUMNS)}></i>
{/if}

<style>
  @property --frame { syntax: '<integer>'; inherits: false; initial-value: 0; }
  .icon {
    display: block;
    flex: none;
    --size: calc(32px * var(--scale, 2));
    width: var(--size);
    height: var(--size);
    background: url('../data/icons.png') no-repeat;
    background-size: calc(var(--size) * 32) auto;
    background-position: calc((var(--x) * 2 + var(--frame)) * var(--size) * -1) calc(var(--y) * var(--size) * -1);
    image-rendering: pixelated;
    pointer-events: none;
  }
  .live { animation: flap 0.4s steps(2) infinite; }
  @keyframes flap { to { --frame: 2; } }
  @media (prefers-reduced-motion: reduce) { .live { animation: none; } }
</style>
