<script lang="ts">
  import { app } from '../state.svelte';
  import { livingDex, livingDexReplaces } from '../lib/create';
  import { BY_NATIONAL } from '../lib/data';
  import Dialog from './Dialog.svelte';

  const save = $derived(app.save!);
  let level = $state(100);
  let shiny = $state(false);
  const boxes = Math.ceil(BY_NATIONAL.length / 30);
  const replaced = $derived((app.rev, livingDexReplaces(save)));

  function fill() {
    const done = app.run((s) => livingDex(s, Math.min(Math.max(level, 1), 100), shiny), (r) => `${r.placed} Pokémon placed in boxes 1 to ${boxes}.`);
    if (done !== undefined) {
      app.box = 0;
      app.selected = null;
      app.dialog = null;
    }
  }
</script>

<Dialog title="Living dex">
  <p>One Pokémon of each of the {BY_NATIONAL.length} species, in National Dex order, in boxes 1 to {boxes}.</p>
  <div class="row">
    <label><span>Level</span><input type="number" min="1" max="100" bind:value={level} /></label>
    <label class="check"><input type="checkbox" bind:checked={shiny} />Shiny</label>
  </div>
  {#if replaced}<p class="error">The {replaced} Pokémon in those slots now are replaced.</p>{/if}
  <div class="row"><span class="spacer"></span><button class="primary" onclick={fill}>Fill the boxes</button></div>
</Dialog>

<style>
  p { margin: 0; }
</style>
