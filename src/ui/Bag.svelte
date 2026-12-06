<script lang="ts">
  import { app } from '../state.svelte';
  import { POCKETS, type BagItem } from '../lib/save';
  import { itemName } from '../lib/data';
  import Picker from './Picker.svelte';
  import { itemsOf } from './options';

  const save = $derived(app.save!);
  let index = $state(0);
  const pocket = $derived(POCKETS[index]);
  const items = $derived((app.rev, save.pocket(pocket)));
  const choices = $derived(itemsOf(save.pocketItems(pocket)));
  const counts = $derived((app.rev, POCKETS.map((p) => save.pocket(p).length)));

  const write = (next: BagItem[], done?: string) => app.run((s) => s.setPocket(pocket, next), done);
  const put = (i: number, change: Partial<BagItem>) => write(items.map((item, j) => (j === i ? { ...item, ...change } : item)));

  function add(id: number) {
    if (items.some((item) => item.id === id)) return app.say(`${itemName(id)} is already in this pocket.`, true);
    write([...items, { id, count: 1 }]);
  }

  function everything() {
    const missing = choices.filter((c) => !items.some((item) => item.id === c.value)).map((c) => ({ id: c.value, count: pocket.max }));
    const room = pocket.capacity - items.length;
    write([...items, ...missing.slice(0, room)], missing.length > room ? `Added ${room} items; the pocket holds ${pocket.capacity}.` : `Added ${missing.length} items.`);
  }
</script>

<div class="bag">
  <div class="dock pockets">
    <button class="arrow" onclick={() => (index = (index + POCKETS.length - 1) % POCKETS.length)} aria-label="Previous pocket">«</button>
    {#each POCKETS as p, i}
      <button class="pocket" class:on={i === index} onclick={() => (index = i)}>{p.name === 'Key' ? 'Key Items' : p.name} <span class="count">{counts[i]}</span></button>
    {/each}
    <button class="arrow" onclick={() => (index = (index + 1) % POCKETS.length)} aria-label="Next pocket">»</button>
  </div>
  <fieldset class="body" disabled={!!save.readOnly}>
    <div class="row">
      <span class="summary">{items.length} of {pocket.capacity} kinds{pocket.max > 1 ? `, up to ${pocket.max} each` : ''}.</span>
      <span class="spacer"></span>
      <button onclick={() => write([...items].sort((a, b) => itemName(a.id).localeCompare(itemName(b.id))))}>Sort by name</button>
      <button onclick={everything} disabled={items.length >= pocket.capacity}>Add every item</button>
      {#if pocket.max > 1}<button onclick={() => write(items.map((item) => ({ ...item, count: pocket.max })))}>All to {pocket.max}</button>{/if}
      <button class="danger" disabled={!items.length} onclick={() => confirm(`Empty the ${pocket.name} pocket?`) && write([])}>Empty</button>
    </div>
    <div class="list">
      {#each items as item, i (item.id)}
        <div class="item">
          <div class="name"><Picker options={choices} value={item.id} onpick={(id) => (items.some((x) => x.id === id) ? app.say(`${itemName(id)} is already in this pocket.`, true) : put(i, { id }))} /></div>
          {#if pocket.max > 1}
            <span class="times">×</span>
            <input type="number" min="1" max={pocket.max} value={item.count} aria-label="Count" onchange={(e) => put(i, { count: Math.min(Math.max(Math.round(Number(e.currentTarget.value)) || 1, 1), pocket.max) })} />
          {/if}
          <button class="remove" onclick={() => write(items.filter((_, j) => j !== i))} aria-label="Remove {itemName(item.id)}">Remove</button>
        </div>
      {/each}
      {#if items.length < pocket.capacity}
        <div class="item add">
          <div class="name"><Picker options={choices} value={0} placeholder="Add an item…" onpick={add} /></div>
        </div>
      {/if}
    </div>
  </fieldset>
</div>

<style>
  .bag { max-width: 1100px; border: 2px solid #101010; }
  .pockets { flex-wrap: wrap; justify-content: center; gap: 6px; border-top: none; border-bottom: 2px solid #3c3c3c; padding: 8px 10px; }
  .arrow { --cut: 0px; --fill: transparent; --edge: transparent; font-size: 24px; color: #c7c7c7; }
  .pocket { --fill: transparent; --edge: transparent; color: #9a9a9a; text-transform: uppercase; letter-spacing: 1px; }
  .pocket.on { --fill: transparent; --edge: transparent; color: #fbfbfb; }
  .pocket.on::before { content: none; }
  .pocket .count { color: #6d6d6d; }
  .pocket.on .count { color: var(--cyan); }
  .body {
    margin: 0; border: none; padding: 14px 16px 18px; display: flex; flex-direction: column; gap: 14px; min-width: 0;
    background: #2069d3 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16'%3E%3Crect width='16' height='16' fill='%232069d3'/%3E%3Cpath d='M7 3h2v2H7zM5 5h2v2H5zM9 5h2v2H9zM7 7h2v2H7z' fill='%23307de3'/%3E%3C/svg%3E");
    box-shadow: inset 0 6px 0 #00308a;
  }
  .summary { color: #fbfbfb; text-shadow: 1px 1px 0 #00308a; }
  .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(440px, 100%), 1fr)); gap: 6px 18px; }
  .item { position: relative; isolation: isolate; display: flex; align-items: center; gap: 6px; padding: 4px 16px 4px 14px; min-height: 38px; }
  .item:focus-within { z-index: 5; }
  .item::before, .item::after {
    content: ''; position: absolute; z-index: -1; clip-path: polygon(8px 0, calc(100% - 8px) 0, 100% 50%, calc(100% - 8px) 100%, 8px 100%, 0 50%);
  }
  .item::before { inset: 0; background: #b2b2b2; }
  .item::after { inset: 2px; background: #303030; }
  .item.add::after { background: #24508f; }
  .name { flex: 1; min-width: 0; }
  .item :global(.picker input) { background: transparent; border-color: transparent; color: #fbfbfb; text-shadow: 1px 1px 0 #6d6d6d; }
  .item :global(.picker input::placeholder) { color: #c7d3e3; }
  .item :global(.picker input:focus) { background: #fff; color: #383838; text-shadow: none; border-color: var(--blue); }
  .times { color: #fbfbfb; }
  .item input[type='number'] { width: 64px; text-align: right; }
  .remove { --cut: 0px; --fill: transparent; --edge: transparent; color: #ff8a7a; padding: 2px 6px; }
  .remove:hover:not(:disabled) { --edge: transparent; color: #ffb4aa; }
</style>
