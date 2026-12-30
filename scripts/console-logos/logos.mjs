// The joke logos for consoles, drawn from scratch: they tease how a brand presents itself, and copy no real
// logo, symbol or lettering. Each is a width, a height and shapes. Change one here, then run
// `python3 scripts/console-logos/bake.py`, which turns the letters into shapes for the app.
// A judge's gavel in a square of 24: a head with two bands on a slant, the handle, the block it hits.
const hammer=(x,y,k,fill='')=>`<g transform="translate(${x} ${y}) scale(${k})" ${fill}><g transform="rotate(45 9 8)"><rect x="5" y="1" width="8" height="14"/><rect x="3.4" y="-1.6" width="11.2" height="3.4"/><rect x="3.4" y="14.2" width="11.2" height="3.4"/><rect x="13" y="6.4" width="14" height="3.2"/></g><rect x="-3" y="20.6" width="13" height="3.4"/></g>`;
const tx=(x,y,s,str,len,more='')=>`<text x="${x}" y="${y}" font-size="${s}"${len?` textLength="${len}" lengthAdjust="spacingAndGlyphs"`:''} ${more}>${str}</text>`,bx=(x,y,w,h,more='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" ${more}/>`,
 px=(rows,x,y,s=1,more='')=>`<path transform="translate(${x} ${y}) scale(${s})" ${more} d="${rows.split(' ').map((r,j)=>[...r.matchAll(/#+/g)].map(m=>`M${m.index} ${j}h${m[0].length}v1h-${m[0].length}z`).join('')).join('')}"/>`,
 mid='text-anchor="middle"',lo='fill="var(--p1)"',pale='fill="var(--p2)"',hazard=(y,w=120)=>Array.from({length:Math.ceil(w/8)+1},(_,i)=>`<path d="M${i*8-4} ${y+4}l4 -4h4l-4 4z"/>`).join(''),

 sue=(x,y,s=7,len=38)=>tx(x,y,s,'sueyoubro',len);
// A briefcase to write in: x, y, how wide, how high.
const brief=(x,y,w,h)=>`<g fill="none" stroke="currentColor" stroke-width="2"><rect x="${x}" y="${y}" width="${w}" height="${h}"/><path d="M${x+w/2-9} ${y}v-5h18v5"/></g>`+bx(x+7,y-2,6,3)+bx(x+w-13,y-2,6,3);
const smallRing=`<g ${pale}><path transform="translate(5 1.5) scale(.13)" d="M30 20a17 17 0 1 0 15 9l-5 3a11 11 0 1 1 -10 -6zM22 6h14l4 5 -11 10 -11 -10z"/></g>`;
// One letter of RealDisc goes for each bit of disc that is gone.
const real=n=>{const left=[8,6,4,2,0][n-1],faint=[1,.5,.42,.34,.28][n-1];return [...'REALDISC'].map((c,i)=>tx(5+i*10,29,14,c,8,i<left?'':`opacity="${faint}"`)).join('')+tx(5,11,6,'S A N S',34)+bx(87,5,29,26)+tx(101.5,24,17,'RD'+n,24,mid+' '+pale)};
const logos={
 NES:[120,34,hazard(0)+hazard(30)+sue(6,13)+tx(6,26,14,'EVIDENCE SYSTEM',108)],
 FDS:[120,36,`<path fill-rule="evenodd" d="M2 3h21l5 5v25h-26zM12 11h6v6h-6zM12 21h6v9h-6z"/>`+tx(34,17,17,'DISK',40)+`<g transform="rotate(180 97 11)">${tx(80,16,13,'KSID',34,lo)}</g>`+tx(34,29,10,'EVIDENCE',84)+sue(34,35.5,5,28)+tx(68,35.5,5,'now turn it over',50)],
 SNES:[120,52,bx(0,0,120,52,lo)+`<g transform="skewX(-14)">${tx(16,24,27,'SUPER',100,pale)}${tx(14,22,27,'SUPER',100)}</g>`+bx(0,28,120,2)+tx(8,39,10,'EVIDENCE',104)+tx(8,48,7,'SYSTEM',44)+sue(66,48,6,46)],
 N64:[120,54,[...'LAWSUIT'].map((c,i)=>`<g transform="translate(${8+i*15.4} ${i%2?21:17}) rotate(${i%2?7:-7})">${tx(1.5,1.5,17,c,12,lo)}${tx(0,0,17,c,12)}</g>`).join('')+`<g transform="translate(46 50)">${tx(2.5,2.5,32,'69',40,lo)}${tx(0,0,32,'69',40)}</g>`+hammer(9,25,1.15)+sue(90,50,5,26)],
 GB:[120,40,brief(4,8,92,28)+tx(10,28,17,'CASE BOY',80)+['TM','(R)','TM','(C)','TM','(R)'].map((c,i)=>tx(100+i%2*9,12+i*4.6,5,c)).join('')+tx(35,34.5,5,'sueyoubro',30)],
 GBC:[120,40,brief(4,8,112,28)+tx(9,27,14,'CASE BOY',58)+[...'COLOR'].map((c,i)=>tx(70+i*8.6,27,14,c,7.5,`fill="${['#3a3a3a','#606060','#808080','#505050','#707070'][i]}"`)).join('')+tx(9,34,5,'sueyoubro',30)+tx(70,34,5,'shown in gray',42)],
 GBA:[120,40,brief(4,8,112,28)+tx(9,21,10,'CASE BOY',54)+tx(9,32,10,'APPEAL',54)+`<g transform="translate(72 29) rotate(-14)"><rect x="-2" y="-12" width="42" height="17" fill="var(--p2)" stroke="currentColor" stroke-width="2"/>${tx(2,1,11,'DENIED',34)}</g>`],
 VB:[120,36,`<g fill="#c3202b">${tx(8,24,18,'REAL RED BOI',104)}</g><g fill="#c3202b" opacity=".45">${tx(4,27,18,'REAL RED BOI',104)}</g>`+sue(6,8,6,34)+tx(68,34,5,'look away hourly',46)],
 GCN:[120,40,Array.from({length:12},(_,i)=>`<g transform="translate(${6+i%6*9} ${5+(i/6|0)*17})"${i===8?' '+lo:''}><circle cx="3" cy="2.5" r="2.5"/><path d="M0 12v-3a3 3 0 0 1 6 0v3z"/></g>`).join('')+bx(4,18,54,1.5)+bx(4,35,54,1.5)+tx(64,16,12,'COURT',50)+tx(64,28,12,'CUBE',50)+tx(64,36,6,'sueyoubro',32)],
 Wii:[120,34,tx(60,21,18,'fee',30,mid)+tx(80,21,5,'+ tax',15)+tx(60,31,5,'sueyoubro',26,mid)],
 WiiU:[120,34,tx(14,21,18,'fee',30)+px('.####....... ############ ############ .#######.... .######..... ..#####.....',49,11,1.7)+tx(75,21,18,'you',30)+tx(60,31,5,'sueyoubro',26,mid)],
 DS:[120,26,tx(6,12,10,'DUAL SUBPOENA',108)+`<g transform="rotate(180 60 13)">${tx(6,12,10,'DUAL SUBPOENA',108,lo)}</g>`],
 '3DS':[120,26,[[10,20,.3],[7,17,.55],[4,14,1]].map(([x,y,o])=>`<g opacity="${o}">${tx(x,y,11,'TRIPLE SUBPOENA',88)}</g>`).join('')+bx(100,3,17,20)+tx(108.5,19,15,'3',9,mid+' '+pale)],
 NS:[60,44,tx(6,16,13,'SETTLE',48)+tx(6,33,9,'x')+bx(13,33,41,1)+tx(14,31,9,'~~v~',20)+tx(13,40,4.5,'sign here',26)],
 NS2:[60,44,tx(4,16,13,'SETTLE',40)+tx(47,17,17,'2',9)+tx(6,33,9,'x')+bx(13,33,41,1)+tx(13,40,4.5,'sign here, again',40)],
 PS1:[120,36,real(1)],PS2:[120,36,real(2)],PS3:[120,36,real(3)],PS4:[120,36,real(4)],PS5:[120,36,real(5)],
 PSP:[120,44,[0,1,2].map(r=>[0,1,2,3,4,5,6].map(i=>bx(i*20-(r%2?10:0),r*9,18.6,7.6,lo)).join('')).join('')+tx(9,25,27,'RDB',62)+tx(6,38,8,'Sans RealDisc Brick',108)],
 Vita:[120,40,tx(5,23,22,'RDM',50)+'<path d="M60 15h12l3 -8 5 15 4 -11 2 4h31" fill="none" stroke="currentColor" stroke-width="2"/>'+tx(5,35,8,'Sans RealDisc Mortis',110)],
 Xbox:[120,38,bx(0,0,120,38)+`<g ${pale}>${tx(6,24,21,'Z-SPHERE',108)}</g>`+Array.from({length:18},(_,i)=>bx(6+i*6,29,4,5,lo)).join('')+smallRing+tx(12,7,5,'RED RING',26,pale)],
 X360:[120,38,bx(0,0,120,38)+`<g ${pale}>${tx(6,26,17,'Z-SPHERE',72)}<g transform="rotate(180 99 20)">${tx(84,26,17,'180',30)}</g>${smallRing+tx(12,7,5,'RED RING',26)}${tx(6,35,5,'this side down',38)}</g>`],
 XB1:[120,38,bx(0,0,120,38)+`<g ${pale}>${smallRing+tx(12,7,5,'RED RING',26)}${tx(6,26,17,'Z-SPHERE',66)}${tx(77,26,17,'NONE',37)}${tx(77,34,5,'(the third one)',37)}</g>`],
 XSX:[120,38,bx(0,0,120,38)+`<g ${pale}>${smallRing+tx(12,7,5,'RED RING',26)}${tx(6,21,13,'Z-SPHERE',70)}${tx(6,33,9,'SERIES',40)}${tx(82,33,30,'WHY',34)}</g>`],
 XSS:[120,38,bx(0,0,120,38)+`<g ${pale}>${smallRing+tx(12,7,5,'RED RING',26)}${tx(6,21,13,'Z-SPHERE',70)}${tx(6,33,9,'SERIES',40)}${tx(52,33,7,'less',15)}</g>`],
 GEN:[120,38,[0,1,2,3].map(i=>bx(0,8+i*7,12-i*2,2,lo)).join('')+`<g transform="skewX(-16)">${tx(22,26,24,'NADA',58)}</g>`+`<g transform="translate(84 27) rotate(0)">${tx(0,-8,11,'EXODUS',33)}</g>`+bx(80,24,38,11)+tx(99,32.5,8,'0-BIT',30,mid+' '+pale)],
 SMS:[120,36,bx(6,5,24,26)+tx(18,27,24,'L',14,mid+' '+pale)+tx(37,11,7,'NADA',24)+tx(37,22,11,'APPRENTICE',78)+tx(37,31,8,'SYSTEM',40)],
 GG:[120,36,tx(6,13,9,'NADA',30)+tx(6,28,14,'NEUTRAL',74)+'<path d="M92 8v20M102 8v20M112 8v20M92 18h20" stroke="currentColor" stroke-width="2" fill="none"/>'+bx(98,14,8,8)+tx(102,20.5,7,'N',5,mid+' '+pale)],
 SCD:[120,40,'<circle cx="20" cy="20" r="17"/><circle cx="20" cy="20" r="12" fill="none" stroke="var(--p2)" stroke-width=".7"/><circle cx="20" cy="20" r="9" fill="none" stroke="var(--p2)" stroke-width=".7"/><circle cx="20" cy="20" r="6" fill="var(--p1)"/><circle cx="20" cy="20" r="1.4" fill="var(--p2)"/>'+tx(43,17,9,'NADA',30)+tx(43,32,15,'VINYL',70)],
 DC:[120,36,tx(46,15,7,'nada',20)+tx(46,27,12,'nightmare',70)+'<path d="M4 20c7 -10 25 -10 32 0c-7 10 -25 10 -32 0z"/><path d="M7 20c6 -7 20 -7 26 0c-6 7 -20 7 -26 0z" fill="var(--p2)"/><path d="M20 14a6 6 0 1 0 5 9a5 5 0 0 1 -5 -9z"/><path d="M6 12l-3 -4M13 8l-2 -5M20 6v-5M27 8l2 -5M34 12l3 -4" stroke="currentColor" stroke-width="2" fill="none"/>'],
 PC:[120,40,px('######.###### ##..##.##..## ######.###### ##.....##.... ##.....##....',6,7,5)+[...'FLOPPY'].map((c,i)=>`<g transform="translate(${[78,85,92,98.5,104.5,109][i]} ${[17,17.3,18.4,20.8,25,31.5][i]}) rotate(${[0,4,12,24,42,66][i]})">${tx(0,0,13,c,8)}</g>`).join('')],
 'PC DVD':[120,40,px('######.###### ##..##.##..## ######.###### ##.....##.... ##.....##....',6,7,5)+bx(76,7,40,25)+tx(96,25,15,'DVD',30,mid+' '+pale)],
 Saturn:[120,26,'<circle cx="13" cy="13" r="10"/><path d="M13 3c3 4 3 10 0 14" fill="none" stroke="var(--p2)" stroke-width="1.4"/>'+tx(29,11,7,'NADA',24)+tx(29,22,12,'URANUS',84)],
};
const shortLogos=Object.fromEntries([1,2,3,4,5].map(n=>['PS'+n,[72,36,tx(5,28,30,'RD'+n,62)]]));
logos['No console']=[66,40,px('######.###### ##..##.##..## ######.###### ##.....##.... ##.....##....',6,7,4.2)];
const makerLogos={
 n:[60,60,Array.from({length:12},(_,i)=>`<rect x="9" y="9" width="42" height="42" transform="rotate(${i*7.5} 30 30)"/>`).join('')+hammer(14,15,1.35,pale)],
 // The serifs have fallen off.
 p:[60,40,tx(3,24,24,'SANS',54)+[[4,33,0],[13,35,20],[22,33,-15],[31,35,0],[39,33,30],[50,35,-10]].map(([x,y,a])=>`<rect x="${x}" y="${y}" width="6" height="2" transform="rotate(${a} ${x} ${y})"/>`).join('')],
 r:[60,60,'<path d="M30 20a17 17 0 1 0 15 9l-5 3a11 11 0 1 1 -10 -6z"/><path d="M42 22l5 3 -2 4 -5 -3z" transform="translate(6 -4) rotate(12 42 22)"/><path d="M22 6h14l4 5 -11 10 -11 -10z"/><path d="M48 10c-3 -3 3 -5 0 -8M54 12c-3 -3 3 -5 0 -8" fill="none" stroke="currentColor" stroke-width="2"/>'],
 s:[72,40,`<g transform="skewX(-14)">${tx(12,33,25,'NAD',42)}</g><g transform="translate(66 35) rotate(-90)">${tx(0,0,25,'A',12)}</g>`+bx(0,36,72,2)],
 b:[60,40,'<path fill-rule="evenodd" transform="translate(6 4) scale(3.7)" d="M0 0h6v5h-4v2h-2zM2 2v1h2v-1zM7 0h6v5h-4v2h-2zM9 2v1h2v-1z"/>'+bx(4,33,52,3)]};
export { logos, makerLogos, shortLogos };
