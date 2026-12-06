<script lang="ts">
  import { app } from '../state.svelte';
  import { speciesName, NATURES } from '../lib/data';
  import { levelFor } from '../lib/edit';

  const save = $derived(app.save!);
  const slots = $derived((app.rev, [0, 1].map((i) => save.daycare(i))));
  const egg = $derived((app.rev, save.daycareEgg));

  function withdraw(i: number) {
    const place = app.run((s) => s.withdraw(i));
    if (!place) return;
    app.say(`Moved to box ${place.box + 1}, slot ${place.slot + 1}.`);
    app.box = place.box;
    app.selected = place;
    app.tab = 'boxes';
  }
</script>

<div class="daycare screen">
  <div class="body">
    {#each slots as left, i}
      {#if left}
        {@const m = left.mon}
        <div class="sheet">
          <span class="key">Slot {i + 1}</span>
          <div class="value"><span class:star={m.isShiny}>{m.isNicknamed ? `${m.nickname} (${speciesName(m.species)})` : speciesName(m.species)}{m.isShiny ? ' ★' : ''}</span></div>
          <span class="key">Level</span>
          <div class="value"><span>Lv. {levelFor(m.species, m.exp)} · {NATURES[m.nature]}</span></div>
          <span class="key">Gained</span>
          <div class="value"><span>{left.exp.toLocaleString('en')} EXP here</span></div>
          <span class="key"></span>
          <div class="value"><button disabled={!!save.readOnly} onclick={() => withdraw(i)}>Move to a box</button></div>
        </div>
      {:else}
        <p class="message">Slot {i + 1} is empty.</p>
      {/if}
    {/each}
    <p class="message">{egg ? 'The Day-Care Couple has an egg waiting.' : 'No egg is waiting.'}</p>
  </div>
</div>

<style>
  .daycare { max-width: 640px; }
  .body { padding: 14px 16px 18px; display: flex; flex-direction: column; gap: 14px; }
  .sheet { --labels: 110px; }
  .sheet > .key:empty::before { content: none; }
  .star { color: #e32020; text-shadow: none; }
</style>
