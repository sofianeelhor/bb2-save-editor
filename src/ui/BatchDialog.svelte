<script lang="ts">
  import { app } from '../state.svelte';
  import type { Mon } from '../lib/mon';
  import { heal, setLevel, setPokerus, pokerusStatus } from '../lib/edit';
  import Dialog from './Dialog.svelte';

  const save = $derived(app.save!);
  let scope = $state<'party' | 'box' | 'boxes' | 'all'>('all');
  let shiny = $state<'keep' | 'on' | 'off'>('keep');
  let healAll = $state(false);
  let ivs = $state(false);
  let evs = $state(false);
  let friendship = $state(false);
  let cure = $state(false);
  let level = $state(0);

  const places = $derived(
    (app.rev, save.everyMon().map((e) => e.place).filter((p) => scope === 'all' || (scope === 'party' ? p.box === -1 : scope === 'box' ? p.box === app.box : p.box >= 0))),
  );
  const any = $derived(shiny !== 'keep' || healAll || ivs || evs || friendship || cure || level > 0);

  function change(m: Mon) {
    if (shiny !== 'keep' && m.isShiny !== (shiny === 'on')) m.setShiny(shiny === 'on');
    if (ivs) m.ivs = [31, 31, 31, 31, 31, 31];
    if (evs) m.evs = [0, 0, 0, 0, 0, 0];
    if (cure && pokerusStatus(m) === 'infected') setPokerus(m, 'cured');
    if (m.isEgg) return;
    if (level > 0) setLevel(m, level);
    if (friendship) m.friendship = 255;
    if (healAll) heal(m);
  }

  function apply() {
    const done = app.run((s) => s.updateMany(places, change), (n) => `${n} Pokémon changed.`);
    if (done !== undefined) app.dialog = null;
  }
</script>

<Dialog title="Edit many Pokémon">
  <label>
    <span>Which Pokémon</span>
    <select bind:value={scope}>
      <option value="all">Party and every box</option>
      <option value="party">Party</option>
      <option value="box">Box {app.box + 1}</option>
      <option value="boxes">Every box</option>
    </select>
  </label>
  <label>
    <span>Shiny</span>
    <select bind:value={shiny}><option value="keep">Keep as is</option><option value="on">Make shiny</option><option value="off">Make not shiny</option></select>
  </label>
  <div class="row">
    <label class="check"><input type="checkbox" bind:checked={healAll} />Heal HP, status and PP</label>
    <label class="check"><input type="checkbox" bind:checked={ivs} />All IVs 31</label>
    <label class="check"><input type="checkbox" bind:checked={evs} />Clear EVs</label>
    <label class="check"><input type="checkbox" bind:checked={friendship} />Friendship 255</label>
    <label class="check"><input type="checkbox" bind:checked={cure} />Cure Pokérus</label>
  </div>
  <label><span>Set level (0 keeps it)</span><input type="number" min="0" max="100" bind:value={level} /></label>
  <p class="muted">{places.length} Pokémon. Eggs keep their level, friendship and PP.</p>
  <div class="row"><span class="spacer"></span><button class="primary" disabled={!any || !places.length} onclick={apply}>Apply</button></div>
</Dialog>

<style>
  p { margin: 0; }
</style>
