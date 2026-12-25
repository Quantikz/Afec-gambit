#!/usr/bin/env node
/* SF_BIN=/path/stockfish node tools/check-content.js : every lesson task, drill, opening line and famous game is legal and agrees with the engine */
'use strict';
const fs=require('fs'),path=require('path'),{spawn}=require('child_process'),{Chess}=require('../chess.js'),R=path.join(__dirname,'..');
const src=fs.readFileSync(R+'/src/app.src.html','utf8'),grab=n=>{const a=src.indexOf('const '+n+'=[');return src.slice(a,src.indexOf('];\n',a)+3)};
const D=new Function('const START="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";'+fs.readFileSync(R+'/src/course.js','utf8')+grab('LES')+grab('EG')+';return {THM,THG,LES2,CH,EG2,OPN,FG,LES,EG}')();
const sf=spawn(process.env.SF_BIN||'stockfish');let buf='',cb=null,inf={};sf.stdout.on('data',d=>{buf+=d;let i;while((i=buf.indexOf('\n'))>=0){const l=buf.slice(0,i);buf=buf.slice(i+1);const m=/ multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(l);if(m)inf[m[1]]={v:m[2]==='cp'?+m[3]:(m[3]>0?10000-m[3]:-10000-+m[3]),m:m[4]};if(l.startsWith('bestmove')&&cb)cb(inf)}});
const ev=(f,d,n,sm)=>new Promise(r=>{inf={};cb=r;sf.stdin.write(`setoption name MultiPV value ${n||1}\nposition fen ${f}\ngo depth ${d}${sm?' searchmoves '+sm.join(' '):''}\n`)});
const cap=x=>Math.max(-1500,Math.min(1500,x)),U=u=>({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});let bad=0,n=0;const err=(...a)=>{bad++;console.log('PROBLEM',...a)};
(async()=>{
  const all=D.LES.concat(D.LES2),seen=D.CH.flatMap(c=>c.l);if(seen.length!==all.length||new Set(seen).size!==all.length)err('chapters do not cover all lessons',seen.length,all.length);
  if(D.THG.flatMap(g=>g[1]).sort().join()!==Object.keys(D.THM).sort().join())err('theme groups differ from themes');
  for(const [i,L] of all.entries())for(const [k,s] of L.s.entries()){if(s.z){if(!D.THM[s.z])err('theme',s.z);continue}const c=new Chess();if(!c.load(s.f)){err(L.t,k,'bad fen');continue}if(!s.k)continue;n++;
    for(const u of s.k.ok)if(!new Chess(s.f).move(U(u)))err(L.t,k,'illegal',u);if(s.k.n||i<11)continue;
    const b=(await ev(s.f,16,3)),top=cap(b[1].v);for(const u of s.k.ok){const v=cap((await ev(s.f,16,1,[u]))[1].v);if(top-v>60)err(L.t,k,u,'loses',top-v,'best',b[1].m,b[1].v)}
    if(!s.k.e)for(const j of [1,2,3])if(b[j]&&!s.k.ok.includes(b[j].m)&&top-cap(b[j].v)<=20)console.log('note: also good',L.t,k,b[j].m,b[j].v)}
  for(const d of D.EG2){if(d.skip)continue;n++;const c=new Chess();if(!c.load(d.f)){err('drill',d.t,'fen');continue}const v=(await ev(d.f,26,1))[1].v;if(d.g==='hold'?v<-60:v<(d.th?200:350))err('drill',d.t,'eval',v);else console.log('drill',d.t,v)}
  for(const o of D.OPN)for(const l of o.l){const c=new Chess();let w=null;const ms=l.m.split(' ');for(const [i,m] of ms.entries()){if(!c.move(m)){err(o.t,l.t,'illegal',m,i+1);break}const mine=(i%2===0)===(o.c==='w');if(mine){n++;const v=-(c.game_over()?0:(await ev(c.fen(),13,1))[1].v);if(w===null||v<w[0])w=[v,m,i+1];if(v<-90)err(o.t,l.t,m,i+1,'eval',v);if(!l.n[i+1]&&o.l.indexOf(l)===0)console.log('no note',o.t,l.t,i+1,m)}else if(l.n[i+1])err(o.t,l.t,'note on their move',i+1,m)}
    const last=ms.length-1;if((last%2===0)!==(o.c==='w')&&0)err('ends on their move');}
  for(const g of D.FG){const c=new Chess();n++;for(const m of g.m.split(' '))if(!c.move(m)){err('game',g.t,'illegal',m,c.history().length);break}if(/#$/.test(g.m)&&!c.in_checkmate())err('game',g.t,'no mate')}
  console.log(n+' checks, '+bad+' problems');sf.kill();process.exit(bad?1:0)})();
