(() => {
  if (document.getElementById('sylvie-player')) return;
  const player = document.createElement('aside');
  player.id = 'sylvie-player';
  player.setAttribute('aria-label','背景音乐');
  player.innerHTML = '<button class="play" aria-label="播放音乐">▶</button>' +
    '<button class="song" aria-expanded="false">音乐</button>' +
    '<button class="next" aria-label="下一首">▶▏</button>' +
    '<div class="controls" hidden><select aria-label="选择音乐"></select>' +
    '<audio controls preload="auto"></audio></div>';
  const style = document.createElement('style');
  style.textContent = [
    '#sylvie-player{position:fixed;z-index:88;left:14px;bottom:calc(14px + env(safe-area-inset-bottom));display:flex;align-items:center;background:var(--card-bg,#fff);color:var(--font-color,#264937);box-shadow:0 3px 18px #102b3a30;border-radius:24px;padding:3px;max-width:70vw}',
    '#sylvie-player button{color:inherit;background:transparent;cursor:pointer;padding:0 9px;height:36px;font-size:14px}',
    '#sylvie-player .song{max-width:145px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}',
    '#sylvie-player .play{background:#376758;border-radius:50%;color:white;width:36px;flex:none}',
    '#sylvie-player[hidden],#sylvie-player [hidden]{display:none!important}',
    '#sylvie-player .controls{position:absolute;bottom:52px;left:0;background:inherit;padding:12px;border-radius:16px;width:min(320px,90vw);box-shadow:0 4px 24px #102b3a30}',
    '#sylvie-player select,#sylvie-player audio{background:inherit;color:inherit;width:100%;display:block;margin:4px 0}'
  ].join('\n');
  document.head.append(style);
  document.body.append(player);
  const find = selector => player.querySelector(selector);
  const audio = find('audio'), toggle = find('.play'), song = find('.song'), select = find('select');
  const fallback = {src:'/music/quiet.wav', title:'晨光 · Sylvie'};
  const tracks = [];
  let pending = true, paused = false;
  try { paused = sessionStorage.getItem('sylvie-paused') === '1'; } catch {}
  function preference(value) {
    paused = value;
    try { sessionStorage.setItem('sylvie-paused', value ? '1' : '0'); } catch {}
  }
  function state(playing) {
    toggle.textContent = playing ? 'Ⅱ' : '▶';
    toggle.setAttribute('aria-label', playing ? '暂停音乐' : '播放音乐');
    song.textContent = pending && !paused ? '轻触播放音乐' : select.selectedOptions[0]?.textContent || '音乐';
  }
  async function play() {
    if (!audio.src) return;
    pending = false;
    try { await audio.play(); }
    catch (e) {
      if (e.name === 'AbortError') return;
      pending = e.name === 'NotAllowedError';
      state(false);
      if (!pending) song.textContent = '音乐加载失败';
    }
  }
  function choose(index, start) {
    select.selectedIndex = index;
    audio.src = tracks[index].src;
    pending = false;
    state(false);
    if (start) play();
  }
  function pause() {
    pending = false;
    preference(true);
    audio.pause();
    state(false);
  }
  function next() { if (tracks.length) choose((select.selectedIndex+1)%tracks.length,true); }
  toggle.onclick = () => audio.paused ? play() : pause();
  song.onclick = () => {
    const controls = find('.controls');
    controls.hidden = !controls.hidden;
    song.setAttribute('aria-expanded', String(!controls.hidden));
    if (pending && !paused) play();
  };
  select.onchange = () => choose(select.selectedIndex,true);
  find('.next').onclick = next;
  audio.volume = 0.38;
  audio.onplay = () => { preference(false); pending = false; state(true); };
  audio.onpause = () => {
    if (tracks.length && !audio.ended && audio.readyState > 0 && audio.paused) preference(true);
    state(!audio.paused);
  };
  audio.onended = next;
  document.addEventListener('play', e => {
    if (e.target !== audio && ['AUDIO','VIDEO'].includes(e.target.tagName)) pause();
  }, true);
  function firstInteraction(event) {
    if (pending && !paused && !player.contains(event.target) && !event.target.closest('audio,video')) play();
  }
  document.addEventListener('click', firstInteraction, true);
  document.addEventListener('keydown', firstInteraction, true);
  let loading = false, loaded = false;
  async function refreshMusic() {
    if (loading) return;
    loading = true;
    let updated = [];
    try {
      const response = await fetch('/music/playlist.json?v=' + Date.now(), {cache:'no-store'});
      if (!response.ok) throw new Error();
      updated = (await response.json()).filter(t => t.src === fallback.src || /^\/mobile-media\//.test(t.src));
    } catch {
      if (loaded) return;
      updated = [fallback];
    } finally { loading = false; }
    if (loaded && JSON.stringify(tracks) === JSON.stringify(updated)) return;
    loaded = true;
    const current = tracks[select.selectedIndex]?.src;
    tracks.splice(0, tracks.length, ...updated);
    select.options.length = 0;
    tracks.forEach(t => select.add(new Option(t.title, t.src)));
    select.hidden = find('.next').hidden = tracks.length < 2;
    player.hidden = tracks.length === 0;
    if (!tracks.length) {
      pending = false;
      audio.removeAttribute('src');
      audio.load();
      return;
    }
    audio.loop = tracks.length === 1;
    const index = tracks.findIndex(t => t.src === current);
    if (index < 0) choose(0, !paused);
    else {
      select.selectedIndex = index;
      state(!audio.paused);
    }
  }
  refreshMusic();
  document.addEventListener('sylvie:refresh-music', refreshMusic);
  document.addEventListener('pjax:complete', refreshMusic);
  document.addEventListener('DOMContentLoaded', () => {
    // Optional preview metadata differs in count between articles and archive pages.
    if (window.pjax?.options?.selectors) window.pjax.options.selectors = window.pjax.options.selectors.filter(
      selector => !selector.includes('og:image') && !selector.includes('og:description'));
  });

  function base64(bytes) { return btoa(String.fromCharCode(...new Uint8Array(bytes))); }
  async function letterForm() {
    const form = document.getElementById('letter-form');
    if (!form || form.dataset.ready) return;
    form.dataset.ready = '1';
    const text = form.querySelector('textarea'), send = form.querySelector('button');
    const status = form.querySelector('[role=status]');
    const count = form.querySelector('#letter-count');
    const update = () => { count.textContent = text.value.length + ' / 2000'; };
    text.oninput = update;
    form.onsubmit = e => e.preventDefault();
    let key, recipient;
    try {
      const response = await fetch('/letters/key.json', {cache:'no-store'});
      if (response.status === 404) { status.textContent = 'Sylvie 还没有开启收信。'; return; }
      const {publicKey} = await response.json();
      const raw = Uint8Array.from(atob(publicKey), c => c.charCodeAt(0));
      key = await crypto.subtle.importKey('spki',raw,{name:'RSA-OAEP',hash:'SHA-1'},false,['encrypt']);
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',raw));
      recipient = Array.from(hash,b => b.toString(16).padStart(2,'0')).join('');
      send.disabled = false;
      status.textContent = '';
    } catch { status.textContent = '暂时无法连接信箱，请稍后刷新。'; return; }
    let envelope, draft;
    form.onsubmit = async event => {
      event.preventDefault();
      if (send.disabled) return;
      if (!text.value.trim()) { text.focus(); status.textContent = '先写点内容吧。'; return; }
      send.disabled = text.readOnly = true;
      status.textContent = '正在加密并寄出…';
      try {
        if (text.value !== draft) {
          const secret = crypto.getRandomValues(new Uint8Array(32));
          const aes = await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt']);
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const content = await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,new TextEncoder().encode(text.value));
          const wrapped = await crypto.subtle.encrypt({name:'RSA-OAEP'},key,secret);
          envelope = {recipient, nonce:base64(iv), wrapped:base64(wrapped), content:base64(content)};
          draft = text.value;
        }
        const response = await fetch('https://sylvie-guestbook-waline.vercel.app/api/letters', {
          method:'POST', credentials:'omit', headers:{'Content-Type':'application/json'}, body:JSON.stringify(envelope)
        });
        if (response.status === 429) { status.textContent = '信箱有点忙，请稍后再试。'; return; }
        if (response.status !== 201) throw new Error();
        text.value = ''; draft = envelope = null; update();
        status.textContent = '已寄出，谢谢你写给我的信。';
      } catch { status.textContent = '暂时没有收到投递确认，请稍后重试。'; }
      finally { send.disabled = text.readOnly = false; }
    };
  }
  letterForm();
  document.addEventListener('pjax:complete',letterForm);
})();
