<script lang="ts">
  import { app } from '../state.svelte';
  import { STATS, formName, moveName, speciesName } from '../lib/data';
  import { evolve, planEvolution } from '../lib/evolution';
  import Dialog from './Dialog.svelte';

  const save = $derived(app.save!);
  const place = app.selected!;
  const mon = $derived((app.rev, save.readable(place.box, place.slot)));
  let hax = $state(false);
  let chosen = $state<number | null>(null);
  let meet = $state(true);
  let learn = $state<Record<number, number>>({});
  const plan = $derived((app.rev, planEvolution(save, place.box, place.slot, hax)));
  const option = $derived(plan.options.find((o) => o.id === chosen) ?? null);
  const ready = $derived(!!option && (option.available || (meet && !!option.meet)));

  function pick(id: number) {
    chosen = id;
    const offers = plan.options.find((o) => o.id === id)?.moves ?? [];
    const free = mon.moves.map((m, i) => (m === 0 ? i : -1)).filter((i) => i >= 0);
    learn = Object.fromEntries(offers.map((o, k) => [o.move, free[k] ?? -1]));
  }

  $effect(() => {
    if (chosen === null && plan.options.length === 1) pick(plan.options[0].id);
  });

  function go() {
    if (!option) return;
    const moves = Object.entries(learn).filter(([, slot]) => slot >= 0).map(([move, slot]) => ({ move: Number(move), slot }));
    const done = app.run((s) => evolve(s, place.box, place.slot, { id: option.id, hax, meet, moves }), (text) => text);
    if (done !== undefined) app.dialog = null;
  }
</script>

<Dialog title="Evolve {mon.isNicknamed ? mon.nickname : speciesName(mon.species)}" wide>
  {#if plan.reason}
    <p class="muted">{plan.reason}</p>
  {:else}
    <label class="check"><input type="checkbox" bind:checked={hax} />Allow any evolution, met or not</label>
    <div class="options">
      {#each plan.options as o (o.id)}
        <button class="option" class:on={chosen === o.id} onclick={() => pick(o.id)}>
          <strong>{o.name}{formName(o.species, o.form) ? ` (${formName(o.species, o.form)})` : ''}</strong>
          <span>{o.requirement}</span>
          {#if o.met}<span class="ok">Ready.</span>{:else if o.available}<span class="muted">Allowed without its condition.</span>{:else}<span class="error">{o.blocked}</span>{/if}
        </button>
      {/each}
    </div>
    {#if option}
      {#if !option.available && option.meet}
        <label class="check"><input type="checkbox" bind:checked={meet} />Meet the condition: {option.meet}</label>
      {/if}
      <table>
        <thead><tr><th></th>{#each STATS as s}<th>{s}</th>{/each}</tr></thead>
        <tbody>
          <tr><th>Now</th>{#each option.statsBefore as v}<td>{v}</td>{/each}</tr>
          <tr><th>After</th>{#each option.statsAfter as v, i}<td class:ok={v > option.statsBefore[i]}>{v}</td>{/each}</tr>
        </tbody>
      </table>
      {#if option.abilityAfter !== option.abilityBefore}<p>Ability: {option.abilityBefore} → {option.abilityAfter}</p>{/if}
      {#if option.usesItem}<p class="muted">Uses up {option.usesItem}.</p>{/if}
      {#each option.moves as offer}
        <div class="row">
          <span>{offer.name}{offer.onEvolution ? ' (on evolution)' : ''}</span>
          <select value={learn[offer.move] ?? -1} onchange={(e) => (learn = { ...learn, [offer.move]: Number(e.currentTarget.value) })}>
            <option value={-1}>Don't learn</option>
            {#each mon.moves as m, i}<option value={i}>{m ? `In place of ${moveName(m)}` : `In free slot ${i + 1}`}</option>{/each}
          </select>
        </div>
      {/each}
    {/if}
    <div class="row"><span class="spacer"></span><button class="primary" disabled={!ready} onclick={go}>Evolve</button></div>
  {/if}
</Dialog>

<style>
  .options { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 8px; }
  .option { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; text-align: left; white-space: normal; padding: 8px 14px; }
  .option .ok { color: #79eb92; }
  .option.on .ok { color: #0b5a2a; text-shadow: none; }
  .option.on .error { color: #a21818; text-shadow: none; }
  .option.on .muted { color: #2a5a60; text-shadow: none; }
  table { align-self: flex-start; }
  th { color: #a2aab6; text-align: right; }
  td { background: var(--sheet); color: var(--sheet-ink); text-shadow: 1px 1px 0 var(--sheet-shadow); border-bottom: 2px solid #eef3f7; text-align: right; min-width: 52px; }
  td.ok { color: #0b7a32; }
</style>
