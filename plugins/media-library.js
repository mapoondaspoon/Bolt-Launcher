/*
 * Bolt Media Library
 * Import local movie files and TV episodes, organize them, and play them in Bolt.
 * Copy this file into Bolt's plugins folder and press Reload on the Plugins tab.
 */
registerBoltPlugin({
  manifest: {
    id: 'bolt-media-library',
    name: 'Media Library',
    version: '1.0.0',
    description: 'Import and watch local movies and TV episodes in Bolt.'
  },
  activate(api) {
    let items = [];
    let currentPlayer = null;
    const storageKey = 'bolt-plugin:bolt-media-library';
    const loadData = () => { if (typeof api.getData === 'function') return api.getData(); try { return Promise.resolve(JSON.parse(localStorage.getItem(storageKey) || 'null')); } catch { return Promise.resolve(null); } };
    const saveData = data => typeof api.saveData === 'function' ? api.saveData(data) : (localStorage.setItem(storageKey, JSON.stringify(data)), Promise.resolve(true));
    const pickMedia = () => {
      if (typeof api.pickMedia === 'function') return api.pickMedia();
      return new Promise(resolve => {
        const input = document.createElement('input'); input.type = 'file'; input.multiple = true; input.accept = 'video/*,.mp4,.m4v,.webm,.mov,.mkv,.avi,.mpg,.mpeg,.wmv,.ogv,.ts';
        input.onchange = () => resolve([...input.files].map(file => {
          const path = window.bolt?.pathOf?.(file); if (!path) return null;
          const parts = path.replace(/\\/g,'/').split('/'); const drive = parts.shift();
          const url = 'file:///' + drive + '/' + parts.map(encodeURIComponent).join('/');
          return { path, url, name: file.name };
        }).filter(Boolean));
        input.click();
      });
    };
    let closeActivePlayer = () => {};
    api.addPanel({
      title: 'Movies & shows',
      render(container) {
        const style = document.createElement('style');
        style.textContent = `
          .bm-wrap{color:var(--text)}.bm-tools{display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
          .bm-tools select,.bm-tools input{padding:9px 11px;border-radius:9px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1);color:var(--text)}
          .bm-tools input{min-width:170px;flex:1}.bm-tools select option{background:var(--deep)}
          .bm-show-fields{display:flex;gap:9px;flex-wrap:wrap;margin:0 0 12px}.bm-show-fields[hidden]{display:none}
          .bm-show-fields input{padding:9px 11px;border-radius:9px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1);color:var(--text)}
          .bm-note{color:var(--mute);font-size:12px;margin:5px 0 14px}.bm-status{min-height:20px;color:var(--mute);font-size:12px;margin:5px 0 12px}
          .bm-filters{display:flex;gap:7px;margin:12px 0}.bm-filters button{padding:7px 11px;border-radius:99px;background:rgba(255,255,255,.06);color:var(--mute)}
          .bm-filters button.active{background:color-mix(in srgb,var(--violet) 42%,transparent);color:var(--text)}
          .bm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
          .bm-card{overflow:hidden;border-radius:12px;background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.08);transition:transform .2s,border-color .2s}
          .bm-card:hover{transform:translateY(-3px);border-color:var(--violet)}
          .bm-art{height:170px;display:grid;place-items:center;background:radial-gradient(circle at 35% 20%,color-mix(in srgb,var(--cyan) 45%,transparent),transparent 40%),linear-gradient(145deg,color-mix(in srgb,var(--violet) 60%,var(--deep)),var(--deep));font-size:36px;font-weight:800;color:rgba(255,255,255,.68)}
          .bm-info{padding:10px}.bm-title{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bm-sub{font-size:11px;color:var(--mute);margin:4px 0 9px;min-height:16px}
          .bm-actions{display:flex;gap:6px}.bm-actions button{padding:6px 9px;border-radius:8px;background:rgba(255,255,255,.08);color:var(--text)}.bm-actions button:hover{background:color-mix(in srgb,var(--violet) 48%,transparent)}.bm-actions .remove{color:#ff9aa8}
          .bm-empty{grid-column:1/-1;padding:25px;border:1px dashed rgba(255,255,255,.18);border-radius:12px;text-align:center;color:var(--mute)}
          .bm-player{position:fixed;inset:0;z-index:9999;background:rgba(4,5,12,.94);backdrop-filter:blur(16px);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:22px;color:white}
          .bm-player[hidden]{display:none}.bm-player-top{width:min(1100px,96vw);display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.bm-player-top strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bm-player-top button{padding:9px 13px;border-radius:9px;background:rgba(255,255,255,.12);color:#fff}
          .bm-player video{width:min(1100px,96vw);max-height:78vh;background:#000;border-radius:12px;box-shadow:0 24px 80px #000}.bm-error{color:#ffd1a8;margin-top:10px;text-align:center}
        `;
        const root = document.createElement('div'); root.className = 'bm-wrap';
        const tools = document.createElement('div'); tools.className = 'bm-tools';
        const type = document.createElement('select'); type.setAttribute('aria-label', 'Import as');
        type.innerHTML = '<option value="movie">Import as movie</option><option value="show">Import as show episode</option>';
        const series = document.createElement('input'); series.placeholder = 'Show title (optional; detected from S01E01 names)'; series.setAttribute('aria-label', 'Show title');
        const season = document.createElement('input'); season.type = 'number'; season.min = '1'; season.value = '1'; season.title = 'Season for files without S01E01 naming'; season.setAttribute('aria-label', 'Season number');
        const episode = document.createElement('input'); episode.type = 'number'; episode.min = '1'; episode.placeholder = 'Episode'; episode.title = 'Starting episode for files without S01E01 naming'; episode.setAttribute('aria-label', 'Episode number');
        const showFields = document.createElement('div'); showFields.className = 'bm-show-fields'; showFields.hidden = true; showFields.append(series, season, episode);
        type.onchange = () => { showFields.hidden = type.value !== 'show'; };
        const add = document.createElement('button'); add.className = 'pill'; add.textContent = '+ Import videos';
        const search = document.createElement('input'); search.placeholder = 'Search your media'; search.setAttribute('aria-label', 'Search movies and shows');
        const sort = document.createElement('select'); sort.setAttribute('aria-label', 'Sort media');
        sort.innerHTML = '<option value="title">Title A–Z</option><option value="recent">Recently watched</option><option value="added">Recently added</option>';
        tools.append(type, add, search, sort);
        const note = document.createElement('div'); note.className = 'bm-note'; note.textContent = 'Your video files stay where they are. Bolt remembers their locations and plays them locally.';
        const status = document.createElement('div'); status.className = 'bm-status';
        const filters = document.createElement('div'); filters.className = 'bm-filters';
        const grid = document.createElement('div'); grid.className = 'bm-grid';
        const player = document.createElement('div'); player.className = 'bm-player'; player.hidden = true;
        const playerTop = document.createElement('div'); playerTop.className = 'bm-player-top';
        const playerTitle = document.createElement('strong'); const close = document.createElement('button'); close.textContent = 'Close  ✕'; playerTop.append(playerTitle, close);
        const video = document.createElement('video'); video.controls = true; video.autoplay = true; video.playsInline = true;
        const playerError = document.createElement('div'); playerError.className = 'bm-error';
        player.append(playerTop, video, playerError);
        root.append(style, tools, showFields, note, status, filters, grid);
        container.append(root);
        document.body.append(player);

        let filter = 'all';
        add.disabled = true;
        const persist = () => saveData({ version: 1, items });
        const closePlayer = () => { video.pause(); video.removeAttribute('src'); video.load(); player.hidden = true; currentPlayer = null; };
        closeActivePlayer = closePlayer;
        close.onclick = closePlayer;
        player.addEventListener('pointerdown', e => { if (e.target === player) closePlayer(); });
        const openPlayer = item => {
          currentPlayer = item; playerTitle.textContent = item.type === 'show' ? `${item.series} · S${String(item.season).padStart(2,'0')}E${String(item.episode).padStart(2,'0')} · ${item.title}` : item.title;
          playerError.textContent = ''; video.src = item.url; player.hidden = false; video.play().catch(() => {});
          item.lastWatched = Date.now(); persist(); draw();
        };
        video.onerror = () => { playerError.textContent = 'Bolt could not play this file. Check that it still exists and try an MP4 encoded with H.264 video and AAC audio.'; };
        video.onended = () => { if (currentPlayer) { currentPlayer.lastWatched = Date.now(); persist(); draw(); } };
        const episodeInfo = name => {
          let m = name.match(/^(.*?)\s*[-_. ]*S(\d{1,2})\s*E(\d{1,2})(?:\s*[-_. ]*(.*))?$/i);
          if (m) return { series: m[1].replace(/[._]+/g,' ').trim(), season: +m[2], episode: +m[3], title: (m[4]||`Episode ${m[3]}`).replace(/[._]+/g,' ').trim() };
          m = name.match(/^(.*?)\s+(\d{1,2})x(\d{1,2})(?:\s*[-_. ]*(.*))?$/i);
          if (m) return { series: m[1].replace(/[._]+/g,' ').trim(), season: +m[2], episode: +m[3], title: (m[4]||`Episode ${m[3]}`).replace(/[._]+/g,' ').trim() };
          return null;
        };
        const pretty = name => name.replace(/\.[^.]+$/,'').replace(/[._]+/g,' ').replace(/\s+/g,' ').trim();
        const draw = () => {
          filters.textContent = '';
          const counts = { all: items.length, movie: items.filter(x=>x.type==='movie').length, show: items.filter(x=>x.type==='show').length };
          [['all','All'],['movie','Movies'],['show','Shows']].forEach(([key,label]) => { const b=document.createElement('button'); b.textContent=`${label}  ${counts[key]}`; b.className=filter===key?'active':''; b.onclick=()=>{filter=key;draw()}; filters.append(b); });
          const term=search.value.trim().toLowerCase(); let shown=items.filter(x=>(filter==='all'||x.type===filter)&&(!term||`${x.title} ${x.series||''}`.toLowerCase().includes(term)));
          shown.sort(sort.value==='recent'?(a,b)=>(b.lastWatched||0)-(a.lastWatched||0):sort.value==='added'?(a,b)=>b.added-a.added:(a,b)=>(a.type==='show'?(a.series+' '+a.season+' '+a.episode):a.title).localeCompare(b.type==='show'?(b.series+' '+b.season+' '+b.episode):b.title,undefined,{numeric:true,sensitivity:'base'}));
          grid.textContent=''; if(!shown.length){const empty=document.createElement('div');empty.className='bm-empty';empty.textContent=items.length?'Nothing matches this view.':'Import video files to start your movie and show library.';grid.append(empty);return}
          shown.forEach(item=>{const card=document.createElement('article');card.className='bm-card';const art=document.createElement('div');art.className='bm-art';art.textContent=item.type==='show'?'▶':'▸';const info=document.createElement('div');info.className='bm-info';const title=document.createElement('div');title.className='bm-title';title.title=item.title;title.textContent=item.title;const sub=document.createElement('div');sub.className='bm-sub';sub.textContent=item.type==='show'?`${item.series} · S${String(item.season).padStart(2,'0')}E${String(item.episode).padStart(2,'0')}`:item.lastWatched?'Watched '+new Date(item.lastWatched).toLocaleDateString():'Movie';const acts=document.createElement('div');acts.className='bm-actions';const watch=document.createElement('button');watch.textContent='▶ Watch';watch.onclick=()=>openPlayer(item);const remove=document.createElement('button');remove.className='remove';remove.textContent='Remove';remove.onclick=async()=>{items=items.filter(x=>x.id!==item.id);await persist();draw();status.textContent='Removed from Bolt. The video file was not deleted.'};acts.append(watch,remove);info.append(title,sub,acts);card.append(art,info);grid.append(card)});
        };
        search.oninput=draw; sort.onchange=draw;
        add.onclick=async()=>{
          try{
            const files=await pickMedia(); if(!files.length)return;
            const known=new Set(items.map(x=>x.path.toLowerCase())); let added=0,ep=Number(episode.value)||1;
            for(const file of files){if(known.has(file.path.toLowerCase()))continue;const base=pretty(file.name),parsed=episodeInfo(base),isShow=type.value==='show'||!!parsed;
              const item={id:`${Date.now().toString(36)}${Math.random().toString(36).slice(2,7)}`,path:file.path,url:file.url,added:Date.now(),lastWatched:0,type:isShow?'show':'movie'};
              if(isShow){item.series=(series.value.trim()||parsed?.series||base).trim();item.season=parsed?.season||Number(season.value)||1;item.episode=parsed?.episode||ep++;item.title=parsed?.title||`Episode ${item.episode}`;}else item.title=base;
              items.push(item);known.add(file.path.toLowerCase());added++;
            }
            await persist();draw();status.textContent=added?`Imported ${added} video${added===1?'':'s'}.`:'Those videos are already in Bolt.';
          }catch(error){status.textContent='Import failed: '+error.message}
        };
        loadData().then(saved=>{items=Array.isArray(saved?.items)?saved.items:[];add.disabled=false;if(typeof api.getData!=='function'||typeof api.pickMedia!=='function')status.textContent='Older Bolt build detected. Update the launcher from the latest project ZIP for reliable video playback and saved media.';draw()}).catch(error=>{add.disabled=false;status.textContent='Could not load media library: '+error.message});
        draw();
      }
    });
    return () => { closeActivePlayer(); document.querySelectorAll('.bm-player').forEach(node=>node.remove()); currentPlayer=null; };
  }
});
