<script lang="ts">
  let { onclose }: { onclose: () => void } = $props();

  const CAUSES = [
    { place: '🇵🇸 Palestine / Gaza', links: [['ICRC: Gaza emergency', 'https://www.icrc.org/en/donate/israelgaza'], ['UNICEF: children in emergencies', 'https://help.unicef.org/donate-to-children']] },
    { place: '🇸🇩 Sudan', links: [['ICRC: Sudan crisis', 'https://www.icrc.org/en/donate/sudan-crisis'], ['UNICEF: Sudan emergency', 'https://www.unicef.org/appeals/sudan']] },
    { place: '🇨🇩 Democratic Republic of the Congo', links: [['ICRC: DR Congo', 'https://www.icrc.org/en/how-you-can-support-us'], ['UNICEF: DR Congo', 'https://www.unicef.org/drcongo/']] },
    { place: '🌍 Wherever help is most needed', links: [['Médecins Sans Frontières (MSF)', 'https://www.msf.org/donate'], ['International Committee of the Red Cross (ICRC)', 'https://www.icrc.org/en/donate']] },
  ];
</script>

<section class="support screen">
  <header class="titlebar"><span>Support</span><span class="spacer"></span><button onclick={onclose}>Close</button></header>
  <div class="body">
    <div class="message text">
      <p>Thank you for wanting to support this editor. There is no Ko-fi, and there never will be: it isn't my vision of open source.</p>
      <p>
        I learned to code because, long before I wrote a line of it, kernel developers, emulator developers, reverse engineers and maintainers gave their
        time and knowledge away, some of them more than 20 years ago. I used their work without ever being able to thank most of them, so I'd rather
        continue that chain than ask you for money.
      </p>
      <p>
        If this editor helped you and you were about to send me a few euros, give them to people living under oppression, war or famine instead: to any
        just cause you choose, or through one of these. I'll take it as a donation to me.
      </p>
    </div>
    <div class="causes">
      {#each CAUSES as cause}
        <div class="cause">
          <h3>{cause.place}</h3>
          {#each cause.links as [label, url]}<a href={url} target="_blank" rel="noreferrer">{label}</a>{/each}
        </div>
      {/each}
    </div>
    <p class="message">You don't owe me anything. This editor is my small part in the culture of sharing that taught me. Thank you for using it, talking about it and wanting to support it.</p>
  </div>
</section>

<style>
  .support { max-width: 880px; margin: 0 auto; }
  .body { padding: 16px 18px 20px; display: flex; flex-direction: column; gap: 16px; }
  .text { display: flex; flex-direction: column; gap: 10px; }
  .causes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr)); gap: 12px; }
  .cause { display: flex; flex-direction: column; gap: 6px; padding: 10px 14px 12px; background: #161c2c; border: 2px solid #3c4165; }
  .cause a { width: fit-content; }
</style>
