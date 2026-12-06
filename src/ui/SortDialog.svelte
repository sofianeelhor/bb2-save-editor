<script lang="ts">
  import { app } from '../state.svelte';
  import type { Mon } from '../lib/mon';
  import { natDex, speciesName } from '../lib/data';
  import { levelOfMon } from '../lib/edit';
  import Dialog from './Dialog.svelte';

  let by = $state<'dex' | 'name' | 'level' | 'shiny'>('dex');
  const KEYS: Record<typeof by, (m: Mon) => (number | string)[]> = {
    dex: (m) => [m.isEgg ? 1 : 0, natDex(m.species), m.form],
    name: (m) => [m.isEgg ? 1 : 0, speciesName(m.species)],
    level: (m) => [m.isEgg ? 1 : 0, -levelOfMon(m), natDex(m.species)],
    shiny: (m) => [m.isShiny ? 0 : 1, m.isEgg ? 1 : 0, natDex(m.species)],
  };

  function sort() {
    let sorted = false;
    app.run((s) => (s.sortBoxes(KEYS[by]), (sorted = true)), 'Boxes sorted.');
    if (sorted) {
      app.selected = null;
      app.dialog = null;
    }
  }
</script>

<Dialog title="Sort the boxes">
  <label>
    <span>Order</span>
    <select bind:value={by}>
      <option value="dex">National Dex number</option>
      <option value="name">Name</option>
      <option value="level">Level, highest first</option>
      <option value="shiny">Shiny first</option>
    </select>
  </label>
  <p class="muted">Every Pokémon in the 40 boxes is packed from box 1, eggs last. The party, box names and wallpapers stay.</p>
  <div class="row"><span class="spacer"></span><button class="primary" onclick={sort}>Sort</button></div>
</Dialog>

<style>
  p { margin: 0; }
</style>
