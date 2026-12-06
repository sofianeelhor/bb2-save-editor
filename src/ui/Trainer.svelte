<script lang="ts">
  import { app } from '../state.svelte';
  import { BADGES, LANGUAGES } from '../lib/data';

  const save = $derived(app.save!);
  const info = $derived((app.rev, { name: save.trainerName, money: save.money, bp: save.bp, badges: save.badges, time: save.playTime }));
  const num = (e: Event) => Math.round(Number((e.currentTarget as HTMLInputElement).value) || 0);
  const setTime = (i: number, value: number) => app.run((s) => s.setTrainer({ playTime: info.time.map((t, j) => (j === i ? value : t)) as [number, number, number] }));
</script>

<div class="frame">
  <div class="card">
    <div class="title">« Trainer Card »</div>
    <fieldset disabled={!!save.readOnly}>
      <div class="rows">
        <label class="field"><span>Name</span><input value={info.name} maxlength="7" onchange={(e) => app.run((s) => s.setTrainer({ name: e.currentTarget.value }))} /></label>
        <label class="field"><span>Money</span><input type="number" min="0" max="9999999" value={info.money} onchange={(e) => app.run((s) => s.setTrainer({ money: num(e) }))} /></label>
        <label class="field"><span>Battle Points</span><input type="number" min="0" max="9999" value={info.bp} onchange={(e) => app.run((s) => s.setTrainer({ bp: num(e) }))} /></label>
        <div class="field">
          <span>Play time</span>
          <div class="row time">
            <input type="number" min="0" max="999" value={info.time[0]} aria-label="Hours" onchange={(e) => setTime(0, num(e))} />:
            <input type="number" min="0" max="59" value={info.time[1]} aria-label="Minutes" onchange={(e) => setTime(1, num(e))} />:
            <input type="number" min="0" max="59" value={info.time[2]} aria-label="Seconds" onchange={(e) => setTime(2, num(e))} />
          </div>
        </div>
        <div class="field fixed"><span>Trainer ID</span><span>{save.tid}</span></div>
        <div class="field fixed"><span>Secret ID</span><span>{save.sid}</span></div>
        <div class="field fixed"><span>Gender</span><span>{save.trainerGender ? 'Female' : 'Male'}</span></div>
        <div class="field fixed"><span>Language</span><span>{LANGUAGES.find(([id]) => id === save.language)?.[1] ?? save.language}</span></div>
      </div>
      <div class="badges">
        <span class="label">Badges</span>
        {#each BADGES as badge, i}
          <label class="check"><input type="checkbox" checked={!!((info.badges >> i) & 1)} onchange={() => app.run((s) => s.setTrainer({ badges: info.badges ^ (1 << i) }))} />{badge}</label>
        {/each}
        <button onclick={() => app.run((s) => s.setTrainer({ badges: 0xff }))}>All</button>
      </div>
    </fieldset>
  </div>
</div>

<style>
  .frame { max-width: 720px; padding: 8px; background: #303030; border: 2px solid #101010; border-radius: 14px; }
  .card { padding: 14px 18px 18px; background: #108279; border: 4px solid #41aaa2; border-radius: 10px; display: flex; flex-direction: column; gap: 14px; }
  .title {
    align-self: flex-start; padding: 2px 16px; background: #0b6a62; border-radius: 12px; font-size: 32px; line-height: 32px;
    color: #f3ebeb; text-shadow: 2px 2px 0 #0b4a45; text-transform: uppercase; letter-spacing: 2px;
  }
  fieldset { border: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 14px; }
  .rows { display: flex; flex-direction: column; gap: 4px; }
  .field {
    display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 12px; padding: 3px 10px 3px 8px; min-height: 34px;
    background: #18928a; border-left: 4px solid #fbdb71; text-transform: uppercase; text-shadow: 1px 1px 0 #0b5a52;
  }
  .field:nth-child(even) { background: #209a92; }
  .field.fixed { border-left-color: #0b6a62; }
  .field > span:first-child::before { content: none; }
  .field input { text-align: right; width: 150px; text-transform: none; }
  .time { gap: 4px; flex-wrap: nowrap; }
  .time input { width: 60px; }
  .badges { display: flex; align-items: center; gap: 8px 16px; flex-wrap: wrap; padding: 8px 10px; background: #0b6a62; border-radius: 6px; }
  .badges .label { text-transform: uppercase; width: 100%; }
  .badges button { --fill: #0b4a45; --edge: #8acbc3; }
  @media (max-width: 560px) {
    .title { font-size: 24px; }
    .time input { width: 46px; }
  }
</style>
