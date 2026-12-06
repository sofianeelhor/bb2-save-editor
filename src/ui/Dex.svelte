<script lang="ts">
  import { app } from '../state.svelte';
  import { BY_NATIONAL, natDex, speciesName } from '../lib/data';

  const save = $derived(app.save!);
  let query = $state('');
  let show = $state<'all' | 'seen' | 'caught' | 'missing'>('all');
  const rows = $derived((app.rev, BY_NATIONAL.map((id) => ({ id, seen: save.seen(id), caught: save.caught(id) }))));
  const counts = $derived({ seen: rows.filter((r) => r.seen).length, caught: rows.filter((r) => r.caught).length });
  const shown = $derived(
    rows.filter(
      (r) =>
        (show === 'all' || (show === 'seen' && r.seen) || (show === 'caught' && r.caught) || (show === 'missing' && !r.caught)) &&
        (!query || speciesName(r.id).toLowerCase().includes(query.toLowerCase()) || String(natDex(r.id)) === query.trim()),
    ),
  );
</script>

<div class="dex">
  <div class="dock head">
    <span>Seen <b>{counts.seen}</b></span>
    <span>Caught <b>{counts.caught}</b></span>
    <span class="muted">of {rows.length}</span>
    <span class="spacer"></span>
    <button disabled={!!save.readOnly} onclick={() => app.run((s) => s.fillDex(false), 'Every species marked as seen.')}>All seen</button>
    <button disabled={!!save.readOnly} onclick={() => app.run((s) => s.fillDex(true), 'Every species marked as caught.')}>All caught</button>
  </div>
  <div class="body">
    <div class="row filters">
      <input placeholder="Search by name or number" bind:value={query} />
      <select bind:value={show} aria-label="Show">
        <option value="all">All</option><option value="seen">Seen</option><option value="caught">Caught</option><option value="missing">Not caught</option>
      </select>
    </div>
    <fieldset disabled={!!save.readOnly}>
      <div class="list">
        {#each shown as r (r.id)}
          <div class="entry" class:unseen={!r.seen}>
            <span class="ball" class:caught={r.caught}></span>
            <span class="num">{String(natDex(r.id)).padStart(3, '0')}</span>
            <span class="name">{speciesName(r.id)}</span>
            <label class="check"><input type="checkbox" checked={r.seen} onchange={(e) => app.run((s) => s.setDex(r.id, e.currentTarget.checked, r.caught && e.currentTarget.checked))} />Seen</label>
            <label class="check"><input type="checkbox" checked={r.caught} onchange={(e) => app.run((s) => s.setDex(r.id, r.seen || e.currentTarget.checked, e.currentTarget.checked))} />Caught</label>
          </div>
        {/each}
      </div>
    </fieldset>
  </div>
</div>

<style>
  .dex { max-width: 1240px; border: 2px solid #101010; }
  .head { flex-wrap: wrap; border-top: none; border-bottom: 2px solid #f39228; gap: 8px 18px; padding: 8px 12px; }
  .head b { color: #f39228; }
  .body {
    padding: 14px 16px 18px; display: flex; flex-direction: column; gap: 12px;
    background: #821808 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16'%3E%3Crect width='16' height='16' fill='%23821808'/%3E%3Crect x='7' width='1' height='16' fill='%238e1c0a'/%3E%3Crect y='7' width='16' height='1' fill='%238e1c0a'/%3E%3Crect x='15' width='1' height='16' fill='%23ba2010'/%3E%3Crect y='15' width='16' height='1' fill='%23ba2010'/%3E%3C/svg%3E");
  }
  .filters input { width: min(260px, 100%); }
  fieldset { border: none; padding: 0; margin: 0; }
  .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(380px, 100%), 1fr)); gap: 4px 14px; }
  .entry {
    display: grid; grid-template-columns: 16px 36px 1fr auto auto; gap: 10px; align-items: center; padding: 4px 22px 4px 10px; min-height: 32px;
    background: #101010; border-bottom: 2px solid #414141; color: #dbdbdb; clip-path: polygon(0 0, 100% 0, calc(100% - 14px) 100%, 0 100%);
  }
  .entry.unseen { background: #59140c; border-bottom-color: #6d2014; }
  .entry.unseen .name, .entry.unseen .num { color: #a2504a; text-shadow: none; }
  .num { color: #bababa; }
  .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ball { width: 14px; height: 14px; border-radius: 50%; border: 2px solid #414141; }
  .ball.caught { border-color: #202020; background: #fbfbfb; box-shadow: inset 0 4px 0 #f33820, inset 0 6px 0 #202020; }
  @media (max-width: 560px) {
    .body { padding: 10px 8px 14px; }
    .entry { gap: 6px; padding: 4px 18px 4px 8px; }
    .entry .check { gap: 4px; }
  }
</style>
