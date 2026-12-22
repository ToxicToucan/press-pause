// Draws the theme mockups. Needs playwright and the four @fontsource packages: ibm-plex-mono, jetbrains-mono, departure-mono, ibm-plex-sans.
const fs=require('fs');const {chromium}=require('playwright');
const face=(fam,pkg,w)=>{const f=`node_modules/@fontsource/${pkg}/files/${pkg}-latin-${w}-normal.woff2`;return `@font-face{font-family:"${fam}";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(f).toString('base64')})}`};
const fonts=[['Plex','ibm-plex-mono',400],['Plex','ibm-plex-mono',600],['JB','jetbrains-mono',400],['JB','jetbrains-mono',700],['Dep','departure-mono',400],['PlexS','ibm-plex-sans',400],['PlexS','ibm-plex-sans',600]].map(a=>face(...a)).join('');
const cv=(s,cls='')=>`<canvas class="cv ${cls}" data-s="${s}"></canvas>`;
const mark=`<svg class="mark" viewBox="0 0 14 16" shape-rendering="crispEdges"><path d="M0 0h6v16h-1v-1h-1v-1h-2v1h-1v1h-1zM8 0h6v16h-1v-1h-1v-1h-2v1h-1v1h-1z"/></svg>`;
const bar=`<div class="sb"><span>9:41</span><span class="bat"><i></i></span></div>`;
const G=[['door','Lantern Hollow','Yesterday'],['light','Tidewatch','3 weeks ago'],['peaks','霧の灯台 – Émile’s Quest','47 days ago'],['trees','The Ninth Orchard','Not started']];
const phone=(d,h)=>`<div class="ph ${d}">${bar}${h}</div>`;
const obj=[[1,'Oil the lift chain'],[0,'Find who rings the bell at night'],[0,'Bring three moth wings to Odd Hat']];

// 1 Warm terminal
const T={nav:a=>`<nav>${['Home','Library','More'].map((x,i)=>`<b class="${i==a?'on':''}">${x}</b>`).join('')}</nav>`,
box:(l,r,h,c='')=>`<section class="${c}"><h3>${l}</h3>${r?`<em>${r}</em>`:''}${h}</section>`};
const tHome=phone('t',`<main><header>${mark}<h1>Press Pause</h1></header>
${T.box('Where was I?','Yesterday',`<div class="hero">${cv('door')}<div><h2>Lantern Hollow</h2><p>Stopped at the flooded lift, just past the chapel.</p></div></div><p class="next"><u>Next</u>Go back up and find who rings the bell at night.</p><button>Keep going</button>`,'main')}
${T.box('Also paused','2',G.slice(1,3).map((g,i)=>`<div class="row"><span>${g[1]}</span><i>${g[2]}</i></div>`).join(''))}
<div class="act"><button class="q">+ Quick note</button><button class="q">+ Game</button></div></main>${T.nav(0)}`);
const tGame=phone('t',`<main><div class="back">&lt; Library</div><h1 class="big">Lantern Hollow</h1><p class="mut">Session 12. Paused yesterday, 11:40 PM.</p>
${T.box('Where was I?','',`<p>Flooded lift, just past the chapel. The water drops when the bell rings.</p>`,'main')}
${T.box('To do','1 of 3',obj.map(o=>`<div class="ob ${o[0]?'dn':''}"><span>[${o[0]?'x':' '}]</span><span>${o[1]}</span></div>`).join(''))}
${T.box('Moth wings','17 of ?',`<div class="cnt"><button>-</button><div class="seg">${Array.from({length:20},(_,i)=>`<i class="${i<17?'f':''}"></i>`).join('')}</div><button>+</button></div><p class="mut sm">Reminder at 20</p>`)}
${T.box('Unsolved','2',`<div class="ob un"><span>?</span><span>Weird door behind the waterfall</span></div><div class="ob un"><span>?</span><span>Why do the statues face away?</span></div>`)}
</main>${T.nav(1)}`);
const tLib=phone('t',`<main><header class="sp"><h1 class="big">Library</h1><button class="q s">+ Game</button></header><div class="filt"><b class="on">All 4</b><b>Playing 3</b><b>Backlog 1</b></div>
<div class="grid">${G.map(g=>`<div>${cv(g[0])}<h4>${g[1]}</h4><i>${g[2]}</i></div>`).join('')}</div></main>${T.nav(1)}`);

// 2 One Dark Pro
const ln=(a)=>`<div class="ed">${a.map((x,i)=>`<div class="l ${x[1]||''}"><s>${i+1}</s><p>${x[0]}</p></div>`).join('')}</div>`;
const oNav=a=>`<nav>${['Home','Library','More'].map((x,i)=>`<b class="${i==a?'on':''}">${x}</b>`).join('')}</nav>`;
const oHome=phone('o',`<main><header>${mark}<h1>Press Pause</h1></header>
<div class="card">${cv('door','wide')}<div class="in"><h2>Lantern Hollow</h2><p class="c">Paused yesterday, 11:40 PM</p><p>Stopped at the <span class="y">flooded lift</span>, just past the <span class="y">chapel</span>.</p><p><span class="p">next</span> Find who rings the bell at night</p><button>Keep going</button></div></div>
<h3>Also paused</h3>${G.slice(1,3).map(g=>`<div class="row">${cv(g[0],'th')}<div><b>${g[1]}</b><i>${g[2]}</i></div></div>`).join('')}
</main><div class="fab">+ Quick note</div>${oNav(0)}`);
const oGame=phone('o',`<div class="tabs"><b class="on">Journal</b><b>People</b><b>Places</b><b>Items</b></div><main class="np"><h1 class="big">Lantern Hollow</h1>
${ln([['<span class="c">Session 12, yesterday 11:40 PM</span>'],['<span class="r"># Where was I?</span>'],['Flooded lift, just past the <span class="y">chapel</span>. The water drops when the bell rings.'],['&nbsp;'],['<span class="r"># To do</span>'],['<span class="g">[x]</span> <span class="c">Oil the lift chain</span>'],['<span class="p">[ ]</span> Find who rings the bell at night','cur'],['<span class="p">[ ]</span> Bring three moth wings to <span class="bl">Odd Hat</span>'],['&nbsp;'],['<span class="r"># Moth wings</span>'],['<span class="or">17</span> of <span class="or">?</span> <span class="c">remind me at 20</span>'],['&nbsp;'],['<span class="r"># Unsolved</span>'],['<span class="y">?</span> Weird door behind the waterfall'],['<span class="y">?</span> Why do the statues face away?']])}
</main><div class="stat"><span>12 sessions</span><span>1 of 3 done</span><span>2 unsolved</span></div>${oNav(1)}`);
const oLib=phone('o',`<main><header class="sp"><h1 class="big">Library</h1><button class="s">+ Game</button></header><div class="tabs in2"><b class="on">All 4</b><b>Playing 3</b><b>Backlog 1</b></div>
<div class="grid">${G.map(g=>`<div>${cv(g[0])}<h4>${g[1]}</h4><i>${g[2]}</i></div>`).join('')}</div></main>${oNav(1)}`);

// 3 Beige desktop
const W=(t,h,c='')=>`<section class="${c}"><h3><span>${t}</span></h3><div class="wb">${h}</div></section>`;
const bNav=a=>`<nav>${['Home','Library','More'].map((x,i)=>`<b class="${i==a?'on':''}">${x}</b>`).join('')}</nav>`;
const bHome=phone('b',`<main><header>${mark}<h1>Press Pause</h1></header>
${W('Lantern Hollow',`${cv('door','wide')}<p>Stopped at the flooded lift, just past the chapel.</p><p><strong>Next:</strong> find who rings the bell at night.</p><button>Keep going</button>`,'act')}
${W('Also paused',G.slice(1,3).map(g=>`<div class="row"><span>${g[1]}</span><i>${g[2]}</i></div>`).join(''))}
<button class="w">Quick note</button></main>${bNav(0)}`);
const bGame=phone('b',`<main><h1 class="big">Lantern Hollow</h1><p class="mut">Session 12. Paused yesterday, 11:40 PM.</p>
${W('Where was I?',`<p>Flooded lift, just past the chapel. The water drops when the bell rings.</p>`,'act')}
${W('To do',obj.map(o=>`<div class="ob ${o[0]?'dn':''}"><span class="ck">${o[0]?'<svg viewBox="0 0 9 9" shape-rendering="crispEdges"><path d="M0 4h1v1h1v1h1v1h1v-1h1v-1h1v-1h1v-1h1v-1h1v2h-1v1h-1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1z"/></svg>':''}</span><span>${o[1]}</span></div>`).join(''))}
${W('Moth wings',`<div class="cnt"><button class="w">-</button><strong>17 of ?</strong><button class="w">+</button><span class="mut">Reminder at 20</span></div>`)}
${W('Unsolved',`<div class="ob un"><span>?</span><span>Weird door behind the waterfall</span></div><div class="ob un"><span>?</span><span>Why do the statues face away?</span></div>`)}
</main>${bNav(1)}`);
const bLib=phone('b',`<main><header class="sp"><h1 class="big">Library</h1><button class="w s">Add game</button></header><div class="filt"><b class="on">All 4</b><b>Playing 3</b><b>Backlog 1</b></div>
<div class="grid">${G.map(g=>`<div>${cv(g[0])}<h4>${g[1]}</h4><i>${g[2]}</i></div>`).join('')}</div></main>${bNav(1)}`);

const dk=h=>h.replace('class="ph b"','class="ph b k"');
const br=h=>h.replace('class="ph b"','class="ph b k n"');
const px=(r)=>{const w=r[0].length;return `<svg viewBox="0 0 ${w} ${r.length}" shape-rendering="crispEdges">${r.map((l,y)=>[...l].map((c,x)=>c=='#'?`<path d="M${x} ${y}h1v1h-1z"/>`:'').join('')).join('')}</svg>`};
const ic=[px(['.....##.....','....####....','...##..##...','..##....##..','.##......##.','##........##','.#........#.','.#..####..#.','.#..#..#..#.','.#..#..#..#.','.####..####.']),px(['####.####...','#..#.#..#...','#..#.#..###.','#..#.#..#.##','#..#.#..#..#','#..#.#..#..#','#..#.#..##.#','#..#.#..#.##','#..#.#..#..#','#..#.#..#..#','####.#######']),px(['............','##.#########','##.#########','............','............','##.#########','##.#########','............','............','##.#########','##.#########'])];
const rail=a=>`<div class="rail"><div class="isl"></div><span>9:41</span><div class="tb">${['Home','Library','More'].map((x,i)=>`<b class="${i==a?'on':''}">${ic[i]}${x}</b>`).join('')}</div></div>`;
const duoOut=k=>`<div class="ph b ${k} duo out"><main><header>${mark}<h1>Press Pause</h1></header>${W('Lantern Hollow',`${cv('door','wide')}<p>Stopped at the flooded lift, just past the chapel.</p><p><strong>Next:</strong> find who rings the bell at night.</p><button>Keep going</button>`,'act')}${W('Also paused',G.slice(1,3).map(g=>`<div class="row"><span>${g[1]}</span><i>${g[2]}</i></div>`).join(''))}</main>${rail(0)}</div>`;
const duoIn=k=>`<div class="ph b ${k} duo in"><main class="l"><header class="sp"><h1 class="big">Library</h1><button class="w s">Add game</button></header><div class="filt"><b class="on">All 4</b><b>Playing 3</b><b>Backlog 1</b></div><section class="list">${G.map((g,i)=>`<div class="it ${i?'':'on'}">${cv(g[0],'th')}<div><strong>${g[1]}</strong><i>${g[2]}</i></div></div>`).join('')}</section><button class="w">Quick note</button></main><main class="r">${bGame.split('<main>')[1].split('</main>')[0]}</main>${rail(1)}</div>`;
const duoSheet=k=>[duoOut(k),duoIn(k)];
const css=`${fonts}
*{box-sizing:border-box;margin:0;padding:0;min-width:0}i,em,u,s{font-style:normal;text-decoration:none}
body{background:#3b3833}.sheet{display:inline-flex;gap:36px;padding:36px}
.ph{width:390px;height:844px;overflow:hidden;position:relative;display:flex;flex-direction:column;border-radius:44px;font-size:15px;line-height:1.45}
.sb{height:50px;flex:none;display:flex;justify-content:space-between;align-items:center;padding:8px 30px 0;font-weight:600;font-size:15px}
.bat{width:25px;height:12px;border:1.500px solid;padding:1.500px;border-radius:3px}.bat i{display:block;height:100%;width:80%;background:currentColor}
main{flex:1;overflow:hidden;padding:10px 20px 0;display:flex;flex-direction:column;gap:18px}
header{display:flex;align-items:center;gap:12px}header.sp{justify-content:space-between}.mark{width:19px;height:22px}
canvas{display:block;width:100%;aspect-ratio:3/4;image-rendering:pixelated}canvas.wide{aspect-ratio:2/1}
button{font:inherit;border:0;color:inherit;background:none}
nav{flex:none;height:78px;display:flex;justify-content:space-around;align-items:flex-start;padding:10px 16px 0}nav b{font-weight:inherit;padding:8px 16px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:20px 16px}.grid h4{font-size:15px;margin-top:8px;line-height:1.3}.grid i{font-size:13px}
.row{display:flex;justify-content:space-between;gap:12px;align-items:center}.row span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.row i{flex:none;font-size:13px}
.filt{display:flex;gap:8px}.ob{display:flex;gap:10px}.ob>:first-child{flex:none;white-space:pre}.sm{font-size:13px}

.t{background:#1d1914;color:#ecdfc6;font-family:Plex,"IPAGothic","Noto Sans CJK JP",monospace}
.t .mark{fill:#f2a93b}.t h1{font-size:19px;font-weight:600}.t h1.big{font-size:27px;line-height:1.15}.t .mut,.t .grid i,.t .row i,.t .back{color:#ab9c83}
.t .back{color:#f2a93b}.t .back+h1{margin-top:-8px}.t h1.big+.mut{margin-top:-12px;font-size:13px}
.t section{border:1px solid #5b4e3d;position:relative;padding:18px 14px 14px;display:flex;flex-direction:column;gap:10px}
.t section h3{position:absolute;top:-11px;left:10px;background:#1d1914;padding:0 6px;font-size:14px;font-weight:600;line-height:20px}
.t section em{position:absolute;top:-11px;right:10px;background:#1d1914;padding:0 6px;font-size:13px;line-height:20px;color:#ab9c83}
.t .main{border-color:#f2a93b}.t .main h3{color:#f2a93b}
.t .hero{display:grid;grid-template-columns:112px 1fr;gap:14px}.t h2{font-size:19px;line-height:1.2;margin-bottom:8px}
.t .next u{color:#f2a93b;margin-right:10px;font-weight:600}
.t button{background:#f2a93b;color:#1d1914;font-weight:600;height:46px;padding:0 14px}.t button.q{background:#322a20;color:#ecdfc6}.t button.s{height:40px}
.t .act{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.t .dn{color:#ab9c83}.t .dn>:first-child{color:#a9bb68}.t .un>:first-child{color:#ee8163;font-weight:600}
.t .cnt{display:flex;gap:12px;align-items:center}.t .cnt button{width:44px;height:44px;padding:0;background:#322a20;color:#ecdfc6;font-size:20px}.t .seg{flex:1;display:flex;gap:2px;height:20px}.t .seg i{flex:1;background:#3a3126}.t .seg .f{background:#a9bb68}.t .cnt+p{margin-top:-4px}
.t nav{border-top:1px solid #5b4e3d;color:#ab9c83}.t nav .on,.t .filt .on{background:#ecdfc6;color:#1d1914;font-weight:600}.t .filt b{padding:7px 11px;font-size:13px;font-weight:400}

.o{background:#282c34;color:#c8cdd6;font-family:JB,"IPAGothic","Noto Sans CJK JP",monospace;font-size:14px}
.o .c,.o .row i,.o .grid i{color:#969eac}.o .y{color:#e5c07b}.o .p{color:#c678dd}.o .g{color:#98c379}.o .r{color:#e8818a;font-weight:700}.o .bl{color:#61afef}.o .or{color:#d8a06c}
.o .mark{fill:#e5c07b}.o h1{font-size:18px}.o h1.big{font-size:25px}.o h2{font-size:20px;color:#eceff4}.o h1{color:#eceff4}.o h3{font-size:14px;color:#969eac;font-weight:400;margin-bottom:-6px}
.o .card{background:#21252b;border-radius:6px;overflow:hidden}.o .in{padding:14px 16px 16px;display:flex;flex-direction:column;gap:10px}.o h2+.c{margin-top:-8px;font-size:13px}
.o button{background:#e5c07b;color:#21252b;font-weight:700;height:46px;border-radius:4px;padding:0 14px}.o button.s{height:40px;background:#3a404b;color:#eceff4}
.o .row{justify-content:flex-start}.o .row b,.o .row i{display:block}.o .row b{font-weight:400;color:#eceff4}canvas.th{width:39px;border-radius:3px;flex:none}.o .row+.row{margin-top:-6px}
.o .fab{position:absolute;right:20px;bottom:94px;background:#3a404b;color:#eceff4;padding:12px 16px;border-radius:4px}
.o nav{background:#21252b;color:#969eac}.o nav .on{color:#e5c07b;box-shadow:inset 0 -2px #e5c07b}
.o .tabs{display:flex;background:#21252b;flex:none}.o .tabs b{font-weight:400;padding:12px 15px;color:#969eac;font-size:13px}.o .tabs .on{background:#282c34;color:#eceff4;box-shadow:inset 0 2px #e5c07b}.o .in2{margin:0 -20px}
.o .np{padding:18px 0 0}.o .np h1{padding-left:46px}.o .ed .l{display:flex;padding:3px 16px 3px 0}.o .l s{width:46px;padding-right:16px;text-align:right;color:#8f98a7;flex:none;font-size:12px;line-height:20px}.o .cur{background:#323842}
.o .stat{height:30px;background:#e5c07b;color:#21252b;display:flex;justify-content:space-between;align-items:center;padding:0 16px;font-size:12px;flex:none}
.o .grid canvas{border-radius:4px}

.b{background:#cbc3ae;color:#26221c;font-family:PlexS,"IPAGothic","Noto Sans CJK JP",sans-serif}
.b h1,.b h3,.b nav,.b button,.b .filt,.b .cnt strong,.b .sb{font-family:Dep,"IPAGothic","Noto Sans CJK JP",monospace;font-weight:400}
.b .mark{fill:#b23a24}.b h1{font-size:22px}.b h1.big{font-size:33px;line-height:1.1}.b .mut{color:#4f493d}.b h1.big+.mut{margin-top:-12px}
.b section{border:2px solid #26221c;background:#f3eee1;box-shadow:3px 3px #26221c}.b h3{font-size:16.500px;border-bottom:2px solid #26221c;padding:4px 10px;line-height:22px;background:#e0d9c7}
.b .act h3{background:repeating-linear-gradient(#26221c 0 1px,#f3eee1 1px 4px);padding:4px 14px}.b .act h3 span{background:#f3eee1;padding:0 8px;display:inline-block}
.b .wb{padding:12px;display:flex;flex-direction:column;gap:10px}.b .wide{border:2px solid #26221c}
.b button{background:#b23a24;color:#fff9ec;border:2px solid #26221c;height:46px;font-size:16.500px;padding:0 12px}.b button.w{background:#f3eee1;color:#26221c;flex:none}.b button.s{height:42px}
.b .row i,.b .grid i{color:#4f493d}.b .ck{width:20px;height:20px;border:2px solid #26221c;background:#fffaf0;margin-top:1px;padding:2px}.b .ck svg{display:block;fill:#2f6b43}.b .dn{color:#4f493d}
.b .un>:first-child{font-family:Dep;background:#efb93f;border:2px solid #26221c;width:20px;height:20px;line-height:17px;text-align:center;margin-top:1px}
.b .cnt{display:flex;gap:12px;align-items:center}.b .cnt button{width:44px;height:44px;padding:0}.b .cnt strong{font-size:22px}.b .cnt .mut{margin-left:auto;font-size:14px}
.b nav{border-top:2px solid #26221c;background:#e0d9c7;font-size:16.500px}.b nav .on,.b .filt .on{background:#26221c;color:#f3eee1}.b .filt{gap:0;border:2px solid #26221c;background:#f3eee1;font-size:14px}.b .filt b{font-weight:400;flex:1;text-align:center;padding:8px 0}
.b .grid canvas{border:2px solid #26221c}.b .grid{gap:16px}

.b.k{background:#33302b;color:#eee6d3}.k .mark{fill:#e0664a}.k .mut,.k .row i,.k .grid i,.k .dn{color:#b8ae98}
.k section{background:#45413a;border-color:#12100d;box-shadow:3px 3px #12100d}.k h3{background:#544f46;border-color:#12100d}
.k .act h3{background:repeating-linear-gradient(#b8ae98 0 1px,#45413a 1px 4px)}.k .act h3 span{background:#45413a}
.k .wide,.k .grid canvas,.k button,.k button.w,.k .filt{border-color:#12100d}.k button{background:#bd4229}.k button.w{background:#5d574d;color:#eee6d3}
.k .ck{background:#2a2723;border-color:#b8ae98}.k .ck svg{fill:#9cc88a}.k .un>:first-child{color:#26221c;border-color:#12100d}
.k nav{background:#45413a;border-color:#12100d}.k nav .on,.k .filt .on{background:#eee6d3;color:#26221c}.k .filt{background:#45413a}

.b.n{background:#1d1914;color:#ecdfc6}.n .mark{fill:#f2a93b}.n .mut,.n .row i,.n .grid i,.n .dn{color:#ab9c83}
.n section{background:#2a231a;border-color:#7a6646;box-shadow:3px 3px #0b0906}.n h3{background:#3b3022;border-color:#7a6646}
.n .act{border-color:#f2a93b}.n .act h3{border-color:#f2a93b;background:repeating-linear-gradient(#f2a93b 0 1px,#2a231a 1px 4px);color:#f2a93b}.n .act h3 span{background:#2a231a}
.n .wide,.n .grid canvas,.n button.w,.n .filt{border-color:#7a6646}.n button{background:#f2a93b;color:#1d1914;border-color:#0b0906}.n button.w{background:#3b3022;color:#ecdfc6}
.n .ck{background:#1d1914;border-color:#ab9c83}.n .ck svg{fill:#a9bb68}.n .un>:first-child{background:#ee8163;color:#1d1914;border-color:#1d1914}
.n nav{background:#2a231a;border-color:#7a6646}.n nav .on,.n .filt .on{background:#ecdfc6;color:#1d1914}.n .filt{background:#2a231a}

.duo{flex-direction:row;border-radius:40px}.out{width:466px;height:678px}.in{width:951px;height:669px}
.duo main{padding:18px 16px 0 20px;gap:16px;flex:1}.in main.l{flex:0 0 468px;padding-right:24px}.in main.r{padding-left:20px;gap:13px}.in main.r .wb{padding:9px 12px;gap:7px}.in h1.big{font-size:27.5px}.in .sp{height:42px}
.rail{width:84px;flex:none;display:flex;flex-direction:column;align-items:center;padding:20px 0;gap:14px;font-family:Dep,monospace;font-size:15px;border-left:2px solid #26221c;background:#e0d9c7}
.isl{width:32px;height:86px;border-radius:16px;background:#000}.tb{margin-top:auto;display:flex;flex-direction:column;gap:6px}.rail b{font-weight:400;font-size:13.500px;width:72px;height:62px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}.rail svg{width:24px;height:22px;fill:currentColor}.rail .on{background:#26221c;color:#f3eee1}
.k .rail{background:#45413a;border-color:#12100d}.n .rail{background:#2a231a;border-color:#7a6646}.k .rail .on{background:#eee6d3;color:#26221c}.n .rail .on{background:#ecdfc6;color:#1d1914}
.b .list{gap:0}.it{display:flex;gap:14px;align-items:center;padding:12px;border-bottom:2px solid #26221c}.it:last-child{border:0}.it canvas{width:54px;border-radius:0}.it strong,.it i{display:block}.it strong{font-size:16px}.it i{font-size:13px;color:#4f493d}.it.on{background:#26221c;color:#f3eee1}.it.on i{color:#d6cdb8}
.n .it{border-color:#7a6646}.n .it i{color:#ab9c83}.n .it.on{background:#ecdfc6;color:#1d1914}.n .it.on i{color:#4f4433}
.sheet.duos{display:inline-grid;grid-template-columns:auto auto;align-items:center}
`;
const draw=()=>{const B=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const P={t:{door:['#2a1c14','#8a4a22','#f2a93b','#15100c'],light:['#1d2622','#5e7a63','#f3dfa8','#131a17'],peaks:['#3a1f1c','#b5573c','#f3cf8e','#1c100e'],trees:['#2b2917','#8b8a3c','#f0d98a','#17160c']},
o:{door:['#21252b','#7a5a3e','#e5c07b','#181a1f'],light:['#1f2c38','#3f7a9c','#e5c07b','#171c23'],peaks:['#30283a','#a35661','#eab8a0','#1b1a22'],trees:['#22302b','#5f8a54','#dcd9a0','#171e1b']},
b:{door:['#5a2b1e','#c9683c','#f6d27a','#26221c'],light:['#2f5a5c','#8fb3a2','#f6e7b4','#26221c'],peaks:['#a9543c','#eab777','#fbf0d2','#26221c'],trees:['#5d6b3a','#c3bd6a','#fbf0c4','#26221c']}};
for(const c of document.querySelectorAll('canvas')){const th=c.classList.contains('th'),w=c.classList.contains('wide'),W=th?39:w?112:56,H=th?52:w?56:75;c.width=W;c.height=H;const pc=c.closest('.ph').classList,d=pc.contains('n')?'t':pc[1],s=c.dataset.s,p=P[d][s],x=c.getContext('2d');
const px=(i,j,k)=>{x.fillStyle=k;x.fillRect(i,j,1,1)},di=(i,j,v,a,b)=>px(i,j,v*16>B[(j%4)*4+i%4]+.5?b:a);
const cx=W*(w?.62:.5),R=(i,a,b,f)=>a+Math.sin(i*f+b)*3+Math.sin(i*f*2.3+b*2)*2;
for(let j=0;j<H;j++)for(let i=0;i<W;i++){const u=i/W,v=j/H;
if(s=='door'){const dx=(i-cx),dy=j-H*.62,r=Math.hypot(dx,dy*1)/(H*.72);di(i,j,Math.max(0,1-r)*1.15,p[0],p[1]);
 const hw=H*.13,top=H*.42,bot=H*.8;const inD=Math.abs(dx)<hw&&j<bot&&(j>top||Math.hypot(dx,j-top)<hw);const inF=Math.abs(dx)<hw+3&&j<bot&&(j>top||Math.hypot(dx,j-top)<hw+3);
 if(inF)px(i,j,p[3]);if(inD)di(i,j,1.1-(bot-j)/(H*.75),p[1],p[2]);
 if(j>=bot){const sp=hw+(j-bot)*1.1;if(Math.abs(dx)<sp)di(i,j,.85-(j-bot)/(H*.24),p[3],p[2]);else px(i,j,p[3])}
 const st=H*.1+Math.abs(Math.sin(i*.55))*H*.09+(i%7==0?4:0)+Math.max(0,Math.abs(dx)-W*.32)*1.6;if(j<st)px(i,j,p[3]);
 const sg=H*.93-Math.max(0,Math.abs(dx)-W*.3)*1.5-Math.abs(Math.sin(i*.8))*3;if(j>sg&&Math.abs(dx)>W*.24)px(i,j,p[3])}
if(s=='light'){const hz=H*.66;const lx=Math.round(W*.34),ly=H*.27;
 if(j<hz){di(i,j,v*.95,p[0],p[1]);const a=(j-ly)/(i-lx);if(i>lx+2&&a>-.05&&a<.32)di(i,j,.95-(i-lx)/W*.8,p[1],p[2])}else{di(i,j,.8-(j-hz)/(H*.4),p[0],p[1]);if((j-Math.floor(hz))%3==0&&Math.sin(i*.9+j*2.1)>.35&&i>W*.42)px(i,j,p[2])}
 const tw=2.5+(j-ly)*.07;if(j>ly+3&&j<H*.75&&Math.abs(i-lx)<tw){px(i,j,(Math.floor((j-ly)/6)%2)?p[3]:p[2]);if(i>lx+tw*.3)px(i,j,p[3])}
 if(j>=ly-2&&j<=ly+2&&Math.abs(i-lx)<3)px(i,j,p[2]);if((j>ly-5&&j<ly-2&&Math.abs(i-lx)<ly-j+0>0&&Math.abs(i-lx)<4)||(Math.round(j)==Math.round(ly+3)&&Math.abs(i-lx)<5))px(i,j,p[3]);
 if(j>H*.72+Math.pow(Math.abs(i-lx+3)/(W*.32),2)*H*.2+Math.sin(i)*1)px(i,j,p[3])}
if(s=='peaks'){di(i,j,v*1.25,p[0],p[1]);if(Math.hypot(i-W*.68,j-H*.3)<H*.115)px(i,j,p[2]);
 const m=H*.36+Math.abs(i-W*.36)*1.15+Math.sin(i*1.3)*1.5;if(j>m){px(i,j,p[0]);if(j<m+7+Math.sin(i*1.9)*4&&j<H*.56)px(i,j,p[2]);else if(i<W*.36)di(i,j,.35,p[0],p[1]);if(j>H*.66)di(i,j,(j/H-.6)*2.4,p[0],p[1])}
 const n=R(i,H*.84,1,.16);if(j>n)px(i,j,p[3])}
if(s=='trees'){di(i,j,1.05-Math.abs(v-.62)*1.7,p[0],p[1]);if(Math.hypot(i-W*.5,j-H*.52)<H*.13)px(i,j,p[2]);
 const g=R(i,H*.78,2,.09);if(j>g)di(i,j,.45-(j-g)/(H*.3),p[3],p[0]);
 for(const [a,b,r] of [[.14,.34,.2],[.88,.3,.22],[.66,.62,.075],[.36,.63,.065]]){const dx=i-W*a,dy=j-H*b,rr=H*r+Math.sin(Math.atan2(dy,dx)*7)*H*r*.14;if(Math.hypot(dx,dy*1.1)<rr){px(i,j,p[3]);if(dx*(a<.5?1:-1)>rr*.35&&r>.1)di(i,j,.4,p[3],p[1]);if(r>.1&&(i*7+j*13)%47==0)px(i,j,p[2])}if(Math.abs(dx)<H*r*.13+.4&&dy>0&&j<H*(.8+r*.5))px(i,j,p[3])}}
}}};
const sheets={'1-warm-terminal':[tHome,tGame,tLib],'2-one-dark-pro':[oHome,oGame,oLib],'3-beige-desktop':[bHome,bGame,bLib],'3b-beige-desktop-dark':[bHome,bGame,bLib].map(dk),'3c-desktop-brown':[bHome,bGame,bLib].map(br),'compare-desktop':[br(bHome),dk(bHome),bHome],'4-iphone-duo':[...duoSheet('k n'),...duoSheet('')],'compare':[tGame,oGame,bGame]};
(async()=>{const br=await chromium.launch();const pg=await br.newPage({deviceScaleFactor:2,viewport:{width:1400,height:950}});
const out=__dirname+'/';fs.mkdirSync(out,{recursive:true});
for(const [n,a] of Object.entries(sheets)){const h=`<!doctype html><meta charset=utf-8><style>${css}</style><div class="sheet ${n.includes("duo")?"duos":""}">${a.join('')}</div>`;await pg.setContent(h);await pg.evaluate(()=>document.fonts.ready);await pg.evaluate(draw);
const o=await pg.evaluate(()=>[...document.querySelectorAll('main')].map(m=>m.scrollHeight-m.clientHeight));console.log(n,'overflow',o);
await pg.locator('.sheet').screenshot({path:out+n+'.png'});}
await br.close()})();
