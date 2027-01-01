// invented month: unbalanced on purpose
export function syn(nCP,nFO,type,from='2027-01-01',days=31,seed=7,perDay=5){
  let s=seed; const rnd=()=>(s=(s*16807)%2147483647)/2147483647, pick=a=>a[Math.floor(rnd()*a.length)];
  const t0=Date.parse(from+'T00:00:00Z'),iso=(d,m)=>new Date(t0+d*864e5+m*6e4).toISOString();
  const mk=(n,r)=>[...Array(n)].map((_,i)=>({id:`${r==='CP'?1:2}${String(i).padStart(3,'0')}`,name:`PILOT, ${r}${i}`,rank:r,type,codes:Array(days).fill(''),acts:[]}));
  const C=[...mk(nCP,'CP'),...mk(nFO,'FO')];
  C.forEach((c,i)=>{ if(i%6===5){const a=8+i%9;for(let d=a;d<a+8&&d<days;d++)c.codes[d]='CONG';} if(i%7===3)c.codes[14]='CRM'; if(i%5===2)c.codes[20]='ROFF';
    if(i%8===1){c.codes[17]='SIM';c.acts.push({kind:'SIM',day:17,start:iso(17,480),end:iso(17,720),spanDays:[17]})}});
  const last={};
  const busyRun=(c,d)=>{let n=0;for(let k=d-1;k>=0&&c.codes[k]&&!['RLH','CONG','ROFF','AVLB'].includes(c.codes[k]);k--)n++;return n};
  const ok=(c,d,n,st)=>{for(let k=d;k<d+n;k++)if(k>=days||c.codes[k])return false;return busyRun(c,d)+n<=5&&(!last[c.id]||iso(d,st-75)>new Date(Date.parse(last[c.id])+12.6*36e5).toISOString())};
  const D=['HME','ORN','CZL','TMR','AZR','GHA','BJA'];
  for(let d=0;d<days;d++)for(let f=0;f<perDay;f++){const night=f===0&&d%2===0&&d<days-1,st=300+f*130,dst=pick(D),flt=String(1000+f*10+d%3);
    for(const r of['CP','FO']){const L=C.filter(c=>c.rank===r&&ok(c,d,night?2:1,st)); if(!L.length)continue; const c=rnd()<.6?L[0]:pick(L);   // the first names get too much
      if(night){c.acts.push({kind:'FLT',flt,day:d,start:iso(d,st),end:iso(d,st+150),route:['ALG',dst],block:140,dh:false,mark:null,spanDays:[d]},{kind:'FLT',flt:flt+'',day:d+1,start:iso(d+1,500),end:iso(d+1,650),route:[dst,'ALG'],block:140,dh:false,mark:null,spanDays:[d+1]});c.codes[d]=flt;c.codes[d+1]=flt;last[c.id]=iso(d+1,650)}
      else{const b=180+Math.floor(rnd()*8)*20;c.acts.push({kind:'FLT',flt,day:d,start:iso(d,st),end:iso(d,st+b+60),route:['ALG',dst,'ALG'],block:b,dh:false,mark:null,spanDays:[d]});c.codes[d]=flt;last[c.id]=iso(d,st+b+60)}}
    if(f===0)for(const r of['CP','FO']){const c=C.find(c=>c.rank===r&&ok(c,d,1,360));if(c){c.codes[d]='SBY';c.acts.push({kind:'SBY',day:d,start:iso(d,360),end:iso(d,1080),spanDays:[d]});last[c.id]=iso(d,1080)}}}
  C.forEach(c=>{for(let d=0;d<days;d++)if(!c.codes[d]){c.codes[d]=busyRun(c,d)>=3||d%3?'RLH':'AVLB'}});
  const a=C.find(c=>c.rank==='CP'&&c.acts.some(x=>x.day>12&&x.kind==='FLT')).acts.find(x=>x.day>12&&x.kind==='FLT');a.mark='I';
  C.forEach(c=>c.acts.sort((x,y)=>x.start<y.start?-1:1));
  return {source:'synthetic',period:{from,to:iso(days-1,0).slice(0,10),days},crews:C,timesUTC:true};
}
