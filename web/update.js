/* Il gioco si aggiorna da solo, anche dall'icona sulla Home.
   iOS congela le web app per giorni senza ricaricarle. Il server scrive la versione nella pagina e la
   ripete a chi la chiede: se sono diverse, la pagina è vecchia e si ricarica al primo momento buono.
   La partita è salvata (sul server o sul telefono), quindi non si perde niente.
   NIENTE SERVICE WORKER, di proposito: terrebbe in vita la versione vecchia. */
const Update = {
  mine: document.documentElement.dataset.version, timer: 0,
  async check() {
    if (document.hidden) return;
    try {
      const { version } = await (await fetch('/api/version', { cache: 'no-store' })).json();
      if (version && version !== this.mine) this.go(version);
    } catch {}
  },
  go(v) {
    clearTimeout(this.timer);
    let done = null; try { done = sessionStorage.getItem('flagmate.updated'); } catch { return; }
    if (done === v) return; // una volta sola per versione, mai in ciclo
    if (Main.busy()) { this.timer = setTimeout(() => this.go(v), 3000); return; }
    sessionStorage.setItem('flagmate.updated', v);
    if (Main.mode === 'local' && !Main.view) sessionStorage.setItem('flagmate.back', '1'); // si rientra dritti in partita
    location.reload();
  }
};
document.addEventListener('visibilitychange', () => Update.check());
addEventListener('pageshow', () => Update.check());
setInterval(() => Update.check(), 5 * 60 * 1000);
