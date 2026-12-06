<script lang="ts">
  import type { Snippet } from 'svelte';
  import { app } from '../state.svelte';

  let { title, children, wide = false }: { title: string; children: Snippet; wide?: boolean } = $props();
  let dialog: HTMLDialogElement;
  $effect(() => dialog.showModal());
</script>

<dialog bind:this={dialog} class="screen" class:wide onclose={() => (app.dialog = null)}>
  <header class="titlebar">
    <span>{title}</span>
    <span class="spacer"></span>
    <button onclick={() => dialog.close()}>Close</button>
  </header>
  <div class="body">{@render children()}</div>
</dialog>

<style>
  dialog { width: min(560px, 94vw); max-height: 88vh; padding: 0; color: var(--ink); overflow: hidden; box-shadow: 0 0 0 2px #9a9a9a; }
  dialog[open] { display: flex; flex-direction: column; }
  dialog.wide { width: min(800px, 94vw); }
  dialog::backdrop { background: rgb(8 12 20 / 0.7); }
  header { flex-wrap: nowrap; }
  .body { padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 14px; overflow-y: auto; }
</style>
