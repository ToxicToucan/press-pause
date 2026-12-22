// Draws the theme mockups. Needs playwright, @fontsource/departure-mono and @fontsource/ibm-plex-sans.
// Usage: node mockups.js [output folder]
const fs=require('fs');const {chromium}=require('playwright');
const face=(fam,pkg,w)=>{const f=`node_modules/@fontsource/${pkg}/files/${pkg}-latin-${w}-normal.woff2`;return `@font-face{font-family:"${fam}";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(f).toString('base64')})}`};
const fonts=[['Dep','departure-mono',400],['PlexS','ibm-plex-sans',400],['PlexS','ibm-plex-sans',600]].map(a=>face(...a)).join('');
// Themes change these colors and nothing else.
const names='background surface header tabBar surfaceRaised line shadow mainLine mainStripe mainTitle text textMuted accent onAccent mark done unresolved onUnresolved selected onSelected box boxLine link danger'.split(' ');
const set=t=>Object.fromEntries(names.map((n,i)=>[n,'#'+t.split(' ')[i]]));
const themes={
beige:set('cbc3ae f3eee1 e0d9c7 e0d9c7 f3eee1 26221c 26221c 26221c 26221c 26221c 26221c 4f493d b23a24 fff9ec b23a24 2f6b43 efb93f 26221c 26221c f3eee1 fffaf0 26221c 26221c 8c2413'),
brown:set('1d1914 2a231a 3b3022 2a231a 3b3022 7a6646 0b0906 f2a93b f2a93b f2a93b ecdfc6 ab9c83 f2a93b 1d1914 f2a93b a9bb68 ee8163 1d1914 ecdfc6 1d1914 1d1914 ab9c83 f2a93b ff927c'),
onedark:set('282c34 2f343e 3b414d 21252b 3b414d 5c6475 181a1f 61afef 61afef 61afef d7dae0 a7aebb 61afef 181a1f 61afef 98c379 e5c07b 21252b d7dae0 21252b 21252b a7aebb 61afef f0929a')};

// Popular editor themes, built from each project's published colors.
const hex=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)),toHex=a=>a.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const mix=(a,b,k)=>toHex(hex(a).map((v,i)=>v+(hex(b)[i]-v)*k));
const lum=h=>{const c=hex(h).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
// Moves a color toward the text color until it is readable on every given background.
const readable=(c,to,...bg)=>{let k=0,r=c;while(bg.some(b=>contrast(r,b)<4.5)&&k<1)r=mix(c,to,k+=.04);return r};
const paint={};
const make=(key,label,p)=>{const [background,surface,header,tabBar,line,text,muted,accent,done,unresolved,danger]=p.ui.split(' '),dark=p.dark,light=!!p.light;
const all=[background,surface];const main=light?line:readable(accent,text,...all),fill=light?readable(accent,dark,p.paper):accent,shadow=light?line:mix(tabBar,'000000',.45);
const t={background,surface,header,tabBar,surfaceRaised:light?surface:header,line,shadow,mainLine:main,mainStripe:main,mainTitle:light?text:main,text,textMuted:readable(muted,text,...all),accent:fill,onAccent:light?p.paper:readable(dark,'000000',fill),mark:fill,done:readable(done,text,surface),unresolved,onUnresolved:dark,selected:text,onSelected:light?p.paper:background,box:light?p.paper:tabBar,boxLine:light?line:readable(muted,text,...all),link:light?text:main,danger:readable(danger,text,...all)};
themes[key]=Object.fromEntries(names.map(n=>[n,'#'+t[n]]));labels[key]=label;
const [door,sea,peak,tree,glow,pale]=p.art.split(' '),d=light?mix(dark,background,.12):mix(tabBar,'000000',.25);
const four=(c,g)=>[mix(d,c,.22),mix(d,c,.72),g,d].map(x=>'#'+x);
paint[key]={door:four(door,glow),light:four(sea,glow),peaks:four(peak,pale),trees:four(tree,pale)}};
const labels={beige:'Beige',brown:'Brown',onedark:'One Dark Pro'};
make('dracula','Dracula',{ui:'282a36 343746 44475a 21222c 6272a4 f8f8f2 6272a4 bd93f9 50fa7b ffb86c ff5555',dark:'21222c',art:'bd93f9 8be9fd ff79c6 50fa7b ffb86c f1fa8c'});
make('synthwave','SynthWave ’84',{ui:'262335 322c4a 463465 241b2f 7a5bb0 f4eeff b6b1b1 ff7edb 72f1b8 fede5d fe4450',dark:'1c1526',art:'ff7edb 36f9f6 fe4450 72f1b8 fede5d fede5d'});
make('catppuccin','Catppuccin',{ui:'1e1e2e 313244 45475a 181825 6c7086 cdd6f4 a6adc8 cba6f7 a6e3a1 f9e2af f38ba8',dark:'11111b',art:'fab387 89b4fa f5c2e7 a6e3a1 f9e2af f5e0dc'});
make('tokyonight','Tokyo Night',{ui:'1a1b26 24283b 343a55 16161e 565f89 c0caf5 9aa5ce 7aa2f7 9ece6a e0af68 f7768e',dark:'16161e',art:'ff9e64 7aa2f7 bb9af7 73daca e0af68 c0caf5'});
make('gruvbox','Gruvbox',{ui:'282828 3c3836 504945 1d2021 7c6f64 ebdbb2 bdae93 fe8019 b8bb26 fabd2f fb4934',dark:'1d2021',art:'fe8019 83a598 fb4934 b8bb26 fabd2f ebdbb2'});
make('nord','Nord',{ui:'2e3440 3b4252 4c566a 2b303b 6d7a94 eceff4 c2cbda 88c0d0 a3be8c ebcb8b bf616a',dark:'242933',art:'d08770 81a1c1 b48ead a3be8c ebcb8b eceff4'});
make('monokai','Monokai',{ui:'272822 35362e 49483e 1e1f1c 75715e f8f8f2 b5b19c f92672 a6e22e fd971f f92672',dark:'1b1c18',art:'fd971f 66d9ef f92672 a6e22e e6db74 f8f8f2'});
make('rosepine','Rosé Pine',{ui:'191724 26233a 403d52 1f1d2e 6e6a86 e0def4 908caa ebbcba 9ccfd8 f6c177 eb6f92',dark:'16141f',art:'eb6f92 9ccfd8 c4a7e7 31748f f6c177 ebbcba'});
make('solarized','Solarized Light',{light:1,paper:'fdf6e3',ui:'eee8d5 fdf6e3 ddd6c1 ddd6c1 586e75 073642 586e75 268bd2 859900 b58900 dc322f',dark:'002b36',art:'cb4b16 2aa198 d33682 859900 eec552 fdf6e3'});

// Old computer looks. Some need text colors per surface, beveled edges or a solid title bar.
const styles={};
const retro=(key,label,colors,style,covers)=>{themes[key]=colors;labels[key]=label;styles[key]=style;paint[key]=covers};
retro('ninetyeight','Ninety-Eight',{background:'#008080',surface:'#c0c0c0',header:'#6b6b6b',tabBar:'#c0c0c0',surfaceRaised:'#c0c0c0',line:'#808080',shadow:'#008080',mainLine:'#808080',mainStripe:'#000080',mainTitle:'#ffffff',text:'#000000',textMuted:'#404040',accent:'#000080',onAccent:'#ffffff',mark:'#ffffff',done:'#005000',unresolved:'#ffff00',onUnresolved:'#000000',selected:'#000080',onSelected:'#ffffff',box:'#ffffff',boxLine:'#808080',link:'#ffffff',danger:'#8b0000',onBackground:'#ffffff',onBackgroundMuted:'#f0ffff',onHeader:'#ffffff'},{titleBar:'solid',bevel:{light:'#ffffff',dark:'#404040'}},
{door:['#400000','#c05000','#ffff00','#000000'],light:['#000080','#008080','#ffff80','#000000'],peaks:['#800080','#ff6090','#ffffff','#000000'],trees:['#004000','#00a000','#ffff80','#000000']});
retro('onebit','One-Bit',{background:'#dcdcdc',surface:'#ffffff',header:'#ffffff',tabBar:'#ffffff',surfaceRaised:'#ffffff',line:'#000000',shadow:'#000000',mainLine:'#000000',mainStripe:'#000000',mainTitle:'#000000',text:'#000000',textMuted:'#4a4a4a',accent:'#000000',onAccent:'#ffffff',mark:'#000000',done:'#000000',unresolved:'#ffffff',onUnresolved:'#000000',selected:'#000000',onSelected:'#ffffff',box:'#ffffff',boxLine:'#000000',link:'#000000',danger:'#000000'},{},
Object.fromEntries(['door','light','peaks','trees'].map(k=>[k,['#000000','#ffffff','#ffffff','#000000']])));
retro('bluedisk','Blue Disk',{background:'#0055aa',surface:'#004a96',header:'#ffffff',tabBar:'#003a78',surfaceRaised:'#003a78',line:'#ffffff',shadow:'#000022',mainLine:'#ff8800',mainStripe:'#ff8800',mainTitle:'#ffffff',text:'#ffffff',textMuted:'#c4dcf4',accent:'#ff8800',onAccent:'#000022',mark:'#ff8800',done:'#ffffff',unresolved:'#ff8800',onUnresolved:'#000022',selected:'#ff8800',onSelected:'#000022',box:'#003a78',boxLine:'#ffffff',link:'#ffffff',danger:'#ffc78a',onHeader:'#0055aa'},{},
{door:['#00264d','#0055aa','#ff8800','#000022'],light:['#00264d','#3f86cc','#ffffff','#000022'],peaks:['#0055aa','#ff8800','#ffffff','#000022'],trees:['#00264d','#7fb2e5','#ff8800','#000022']});
retro('phosphor','Phosphor',{background:'#08110a',surface:'#0c1a0f',header:'#14381d',tabBar:'#0c1a0f',surfaceRaised:'#14381d',line:'#2f8a45',shadow:'#030704',mainLine:'#5dff84',mainStripe:'#5dff84',mainTitle:'#5dff84',text:'#9af5ad',textMuted:'#5fbf77',accent:'#5dff84',onAccent:'#08110a',mark:'#5dff84',done:'#5dff84',unresolved:'#d4ff7a',onUnresolved:'#08110a',selected:'#9af5ad',onSelected:'#08110a',box:'#08110a',boxLine:'#5fbf77',link:'#5dff84',danger:'#e6ff9e'},{},
Object.fromEntries(['door','light','peaks','trees'].map(k=>[k,['#0a2a12','#2f9a4a','#a6ffba','#050b06']])));
for(const [k,t] of Object.entries(themes)){t.onBackground??=t.text;t.onBackgroundMuted??=t.textMuted;t.onHeader??=t.text;t.onTabBar??=t.text;t.onSurfaceRaised??=t.text;styles[k]={titleBar:'striped',bevel:null,...styles[k]}}
const theme=(n,h)=>h.replace('class="ph',`data-t="${n}" style="${Object.entries(themes[n]).map(([k,v])=>`--${k}:${v}`).join(';')};${styles[n].bevel?`--hi:${styles[n].bevel.light};--lo:${styles[n].bevel.dark};--lift:none;`:''}" data-bar="${styles[n].titleBar}" data-bevel="${styles[n].bevel?1:0}" class="ph`);
const cv=(s,cls='')=>`<canvas class="cv ${cls}" data-s="${s}"></canvas>`;
const mark=`<svg class="mark" viewBox="0 0 14 16" shape-rendering="crispEdges"><path d="M0 0h6v16h-1v-1h-1v-1h-2v1h-1v1h-1zM8 0h6v16h-1v-1h-1v-1h-2v1h-1v1h-1z"/></svg>`;
const bar=`<div class="sb"><span>9:41</span><span class="bat"><i></i></span></div>`;
const G=[['door','Lantern Hollow','Yesterday'],['light','Tidewatch','3 weeks ago'],['peaks','霧の灯台 – Émile’s Quest','47 days ago'],['trees','The Ninth Orchard','Not started']];
const phone=(h)=>`<div class="ph b">${bar}${h}</div>`;
const obj=[[1,'Oil the lift chain'],[0,'Find who rings the bell at night'],[0,'Bring three moth wings to Odd Hat']];

const W=(t,h,c='')=>`<section class="${c}"><h3><span>${t}</span></h3><div class="wb">${h}</div></section>`;
const bNav=a=>`<nav>${['Home','Library','More'].map((x,i)=>`<b class="${i==a?'on':''}">${x}</b>`).join('')}</nav>`;
const bHome=phone(`<main><header>${mark}<h1>Press Pause</h1></header>
${W('Lantern Hollow',`${cv('door','wide')}<p>Stopped at the flooded lift, just past the chapel.</p><p><strong>Next:</strong> find who rings the bell at night.</p><button>Keep going</button>`,'act')}
${W('Also paused',G.slice(1,3).map(g=>`<div class="row"><span>${g[1]}</span><i>${g[2]}</i></div>`).join(''))}
<button class="w">Quick note</button></main>${bNav(0)}`);
const bGame=phone(`<main><h1 class="big">Lantern Hollow</h1><p class="mut">Session 12. Paused yesterday, 11:40 PM.</p>
${W('Where was I?',`<p>Flooded lift, just past the chapel. The water drops when the bell rings.</p>`,'act')}
${W('To do',obj.map(o=>`<div class="ob ${o[0]?'dn':''}"><span class="ck">${o[0]?'<svg viewBox="0 0 9 9" shape-rendering="crispEdges"><path d="M0 4h1v1h1v1h1v1h1v-1h1v-1h1v-1h1v-1h1v-1h1v2h-1v1h-1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1z"/></svg>':''}</span><span>${o[1]}</span></div>`).join(''))}
${W('Moth wings',`<div class="cnt"><button class="w">-</button><strong>17 of ?</strong><button class="w">+</button><span class="mut">Reminder at 20</span></div>`)}
${W('Unsolved',`<div class="ob un"><span>?</span><span>Weird door behind the waterfall</span></div><div class="ob un"><span>?</span><span>Why do the statues face away?</span></div>`)}
</main>${bNav(1)}`);
const bLib=phone(`<main><header class="sp"><h1 class="big">Library</h1><button class="w s">Add game</button></header><div class="filt"><b class="on">All 4</b><b>Playing 3</b><b>Backlog 1</b></div>
<div class="grid">${G.map(g=>`<div>${cv(g[0])}<h4>${g[1]}</h4><i>${g[2]}</i></div>`).join('')}</div></main>${bNav(1)}`);

const px=(r)=>{const w=r[0].length;return `<svg viewBox="0 0 ${w} ${r.length}" shape-rendering="crispEdges">${r.map((l,y)=>[...l].map((c,x)=>c=='#'?`<path d="M${x} ${y}h1v1h-1z"/>`:'').join('')).join('')}</svg>`};
const ic=[px(['.....##.....','....####....','...##..##...','..##....##..','.##......##.','##........##','.#........#.','.#..####..#.','.#..#..#..#.','.#..#..#..#.','.####..####.']),px(['####.####...','#..#.#..#...','#..#.#..###.','#..#.#..#.##','#..#.#..#..#','#..#.#..#..#','#..#.#..##.#','#..#.#..#.##','#..#.#..#..#','#..#.#..#..#','####.#######']),px(['............','##.#########','##.#########','............','............','##.#########','##.#########','............','............','##.#########','##.#########'])];
const rail=a=>`<div class="rail"><div class="isl"></div><span>9:41</span><div class="tb">${['Home','Library','More'].map((x,i)=>`<b class="${i==a?'on':''}">${ic[i]}${x}</b>`).join('')}</div></div>`;
const duoOut=`<div class="ph b duo out"><main><header>${mark}<h1>Press Pause</h1></header>${W('Lantern Hollow',`${cv('door','wide')}<p>Stopped at the flooded lift, just past the chapel.</p><p><strong>Next:</strong> find who rings the bell at night.</p><button>Keep going</button>`,'act')}${W('Also paused',G.slice(1,3).map(g=>`<div class="row"><span>${g[1]}</span><i>${g[2]}</i></div>`).join(''))}</main>${rail(0)}</div>`;
const duoIn=`<div class="ph b duo in"><main class="l"><header class="sp"><h1 class="big">Library</h1><button class="w s">Add game</button></header><div class="filt"><b class="on">All 4</b><b>Playing 3</b><b>Backlog 1</b></div><section class="list">${G.map((g,i)=>`<div class="it ${i?'':'on'}">${cv(g[0],'th')}<div><strong>${g[1]}</strong><i>${g[2]}</i></div></div>`).join('')}</section><button class="w">Quick note</button></main><main class="r">${bGame.split('<main>')[1].split('</main>')[0]}</main>${rail(1)}</div>`;
// Concept screens for the README
const box=(t,d)=>`<div class="ob ${d?'dn':''}"><span class="ck">${d?obj.tick:''}</span><span>${t}</span></div>`;
obj.tick=(bGame.match(/<span class="ck">(<svg.*?<\/svg>)/)||[])[1];
const cRecap=phone(`<main><h1 class="big">Where was I?</h1><p class="mut">Lantern Hollow. You last played 47 days ago.</p>${W('You stopped here','<p>Near the falls, just before the old mill.</p><button>Listen</button>','act')}${W('Do next',box('Try the upper path')+box('Go back to Spider Faces at 20 gold spiders'))}${W('Unsolved nearby','<div class="ob un"><span>?</span><span>Locked door behind the waterfall</span></div>')}</main>${bNav(0)}`);
const key=l=>`<div>${[...l].map(k=>`<i>${k}</i>`).join('')}</div>`;
const cNote=phone(`<main><header class="sp"><h1 class="big">Quick note</h1><button class="w s">Cancel</button></header>${W('Lantern Hollow','<div class="field">Weird door near the waterfall<u></u></div><div class="row"><span>Place</span><i>Optional</i></div><div class="row"><span>Come back later</span><i>Off</i></div><button>Save</button>','act')}</main><div class="keys">${key('qwertyuiop')}${key('asdfghjkl')}${key('zxcvbnm')}<div><i class="wide">space</i></div></div>`);
const cWho=phone(`<main><h1 class="big">Spider Faces</h1><p class="mut">Your own nickname for them</p>${W('Gold spiders','<div class="cnt"><button class="w">-</button><strong>17 of ?</strong><button class="w">+</button><span class="mut">Reminder at 20</span></div>','act')}${W('To do',box('Return at 20')+box('Ask about the mill')+box('Find where they live',1))}${W('Notes','<p>They said the oldest one won’t come downstairs.</p>')}</main>${bNav(1)}`);
const swatch=`<div class="ph b sw"><main><header>${mark}<h1>Press Pause</h1></header>${W('Where was I?',`${cv('door','wide')}<button>Keep going</button>`,'act')}</main></div>`;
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

canvas.th{flex:none}
.b{background:var(--background);color:var(--onBackground);font-family:PlexS,"IPAGothic","Noto Sans CJK JP",sans-serif}
.b h1,.b h3,.b nav,.b button,.b .filt,.b .cnt strong,.b .sb,.rail{font-family:Dep,"IPAGothic","Noto Sans CJK JP",monospace;font-weight:400}
.mark{fill:var(--mark)}.b h1{font-size:22px}.b h1.big{font-size:33px;line-height:1.1}.mut,.row i,.grid i,.dn,.it i{color:var(--textMuted)}h1.big+.mut{margin-top:-12px}
section{border:2px solid var(--line);background:var(--surface);box-shadow:3px 3px var(--shadow)}h3{font-size:16.500px;border-bottom:2px solid var(--line);padding:4px 10px;line-height:22px;background:var(--header)}
.act,.act h3{border-color:var(--mainLine)}.act h3{color:var(--mainTitle);background:repeating-linear-gradient(var(--mainStripe) 0 1px,var(--surface) 1px 4px);padding:4px 14px}.act h3 span{background:var(--surface);padding:0 8px;display:inline-block}
.wb{padding:12px;display:flex;flex-direction:column;gap:10px}.wide,.grid canvas{border:2px solid var(--line)}
button{background:var(--accent);color:var(--onAccent);border:2px solid var(--shadow);height:46px;font-size:16.500px;padding:0 12px}button.w{background:var(--surfaceRaised);color:var(--text);border-color:var(--line);flex:none}button.s{height:42px}
.ck{width:20px;height:20px;border:2px solid var(--boxLine);background:var(--box);margin-top:1px;padding:2px}.ck svg{display:block;fill:var(--done)}
.un>:first-child{font-family:Dep;background:var(--unresolved);color:var(--onUnresolved);border:2px solid var(--onUnresolved);width:20px;height:20px;line-height:17px;text-align:center;margin-top:1px}
.cnt{display:flex;gap:12px;align-items:center}.cnt button{width:44px;height:44px;padding:0}.cnt strong{font-size:22px}.cnt .mut{margin-left:auto;font-size:14px}
nav{border-top:2px solid var(--line);background:var(--tabBar);font-size:16.500px}nav .on,.filt .on,.rail .on,.it.on{background:var(--selected);color:var(--onSelected)}.b .filt{gap:0;border:2px solid var(--line);background:var(--surface);font-size:14px}.filt b{font-weight:400;flex:1;text-align:center;padding:8px 0}
.b .grid{gap:16px}
.duo{flex-direction:row;border-radius:40px}.out{width:466px;height:678px}.in{width:951px;height:669px}
.duo main{padding:18px 16px 0 20px;gap:16px;flex:1}.in main.l{flex:0 0 468px;padding-right:24px}.in main.r{padding-left:20px;gap:13px}.in main.r .wb{padding:9px 12px;gap:7px}.in h1.big{font-size:27.5px}.in .sp{height:42px}
.rail{width:84px;flex:none;display:flex;flex-direction:column;align-items:center;padding:20px 0;gap:14px;font-size:15px;border-left:2px solid var(--line);background:var(--tabBar)}
.isl{width:32px;height:86px;border-radius:16px;background:#000}.tb{margin-top:auto;display:flex;flex-direction:column;gap:6px}.rail b{font-weight:400;font-size:13.500px;width:72px;height:62px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}.rail svg{width:24px;height:22px;fill:currentColor}
.b .list{gap:0}.it{display:flex;gap:14px;align-items:center;padding:12px;border-bottom:2px solid var(--line)}.it:last-child{border:0}.it canvas{width:54px}.it strong,.it i{display:block}.it strong{font-size:16px}.it i{font-size:13px}.it.on i{color:inherit}
.tile{width:390px}.tile>p{color:#f3eee1;font:400 22px Dep;text-align:center;padding-top:14px}.sheet.tiles{display:inline-grid;grid-template-columns:repeat(3,390px)}
section,.b .filt{color:var(--text)}main>.mut,.grid i{color:var(--onBackgroundMuted)}h3{color:var(--onHeader)}nav,.rail{color:var(--onTabBar)}button.w{color:var(--onSurfaceRaised)}
[data-bar=solid] .act h3{background:var(--mainStripe)}[data-bar=solid] .act h3 span{background:none;padding:0}[data-bar=solid] .act h3{padding:4px 10px}
[data-bevel="1"] :is(section,button,button.w,.act,.filt){border-color:var(--hi) var(--lo) var(--lo) var(--hi);box-shadow:none}[data-bevel="1"] :is(.ck,.wide,.grid canvas){border-color:var(--lo) var(--hi) var(--hi) var(--lo)}[data-bevel="1"] h3{border:0;margin:2px}[data-bevel="1"] nav{border-color:var(--hi)}[data-bevel="1"] button{border-color:#8080ff #000040 #000040 #8080ff}
.sheet.four{grid-template-columns:repeat(4,390px)}
.sw{height:auto;border-radius:0;padding:12px 0 24px}.field{border:2px solid var(--boxLine);background:var(--box);padding:12px;height:110px;font-size:19px}.field u{display:inline-block;width:2px;height:22px;background:var(--mark);vertical-align:-4px;margin-left:2px}
.keys{background:var(--tabBar);border-top:2px solid var(--line);padding:12px 6px 34px;display:grid;gap:9px}.keys div{display:flex;gap:6px;justify-content:center}.keys i{width:31px;height:42px;display:grid;place-items:center;background:var(--surfaceRaised);color:var(--onSurfaceRaised);font-size:18px}.keys i.wide{width:200px;font-size:15px;border:0}
.sheet.duos{display:inline-grid;grid-template-columns:auto auto;align-items:center}
`;
const draw=(extra)=>{const B=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const P={brown:{door:['#2a1c14','#8a4a22','#f2a93b','#15100c'],light:['#1d2622','#5e7a63','#f3dfa8','#131a17'],peaks:['#3a1f1c','#b5573c','#f3cf8e','#1c100e'],trees:['#2b2917','#8b8a3c','#f0d98a','#17160c']},
onedark:{door:['#21252b','#7a5a3e','#e5c07b','#181a1f'],light:['#1f2c38','#3f7a9c','#e5c07b','#171c23'],peaks:['#30283a','#a35661','#eab8a0','#1b1a22'],trees:['#22302b','#5f8a54','#dcd9a0','#171e1b']},
beige:{door:['#5a2b1e','#c9683c','#f6d27a','#26221c'],light:['#2f5a5c','#8fb3a2','#f6e7b4','#26221c'],peaks:['#a9543c','#eab777','#fbf0d2','#26221c'],trees:['#5d6b3a','#c3bd6a','#fbf0c4','#26221c']}};
Object.assign(P,extra);for(const c of document.querySelectorAll('canvas')){const th=c.classList.contains('th'),w=c.classList.contains('wide'),W=th?39:w?112:56,H=th?52:w?56:75;c.width=W;c.height=H;const d=c.closest('.ph').dataset.t,s=c.dataset.s,p=P[d][s],x=c.getContext('2d');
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
const all=[bHome,bGame,bLib],sheets={beige:all.map(h=>theme('beige',h)),brown:all.map(h=>theme('brown',h)),'one-dark-pro':all.map(h=>theme('onedark',h)),themes:Object.keys(themes).map(n=>theme(n,bGame)),...Object.fromEntries(Object.keys(paint).map(n=>[n,all.map(h=>theme(n,h))])),'readme-concepts':[[cRecap,'See where you were'],[cNote,'Save a thought'],[cWho,'Track people and counts']].map(([h,t])=>`<div class="tile">${theme('brown',h)}<p>${t}</p></div>`),'readme-themes':['beige','brown','onedark','dracula','synthwave','catppuccin','tokyonight','gruvbox','nord','monokai','rosepine','solarized','ninetyeight','onebit','bluedisk','phosphor'].map(n=>`<div class="tile">${theme(n,swatch)}<p>${labels[n]}</p></div>`),'old-computers':['ninetyeight','onebit','bluedisk','phosphor'].map(n=>`<div class="tile">${theme(n,bHome)}</div>`).concat(['ninetyeight','onebit','bluedisk','phosphor'].map(n=>`<div class="tile">${theme(n,bGame)}<p>${labels[n]}</p></div>`)),'popular-themes':Object.keys(paint).slice(0,9).map((n,i)=>`<div class="tile">${theme(n,i%2?bGame:bHome)}<p>${labels[n]}</p></div>`),'iphone-duo':['brown','beige'].flatMap(n=>[theme(n,duoOut),theme(n,duoIn)])};
(async()=>{const br=await chromium.launch(),out=(process.argv[2]||__dirname)+'/';fs.mkdirSync(out,{recursive:true});
const jobs=Object.entries(sheets);await Promise.all([0,1,2].map(async()=>{const pg=await br.newPage({deviceScaleFactor:2,viewport:{width:1800,height:950}});
for(let j;j=jobs.shift();){const [n,a]=j;await pg.setContent(`<!doctype html><meta charset=utf-8><style>${css}</style><div class="sheet ${n=="iphone-duo"?"duos":n=="popular-themes"?"tiles":n=="old-computers"||n=="readme-themes"?"tiles four":""}">${a.join('')}</div>`);await pg.evaluate(()=>document.fonts.ready);await pg.evaluate(draw,paint);
const o=await pg.evaluate(()=>[...document.querySelectorAll('main')].map(m=>m.scrollHeight-m.clientHeight));if(o.some(x=>x>0))console.log(n,'overflow',o);await pg.locator('.sheet').screenshot({path:out+n+'.png'})}}));await br.close()})();
if(process.argv[3])console.log(JSON.stringify({labels,themes,paint,styles}));
