// Local medication search with the uploaded RxNorm/local-catalogue module as a broader fallback.
(function(){
const $=id=>document.getElementById(id);
const baseNames=typeof medCatalog!=="undefined"?medCatalog:[];
let MED=baseNames.map(n=>({n,a:[],s:[],f:[]}));
let localRecords=[];
let searchMedications=null;
let remoteTimer=null,requestId=0;
fetch("/medications.json").then(r=>r.json()).then(a=>{
 if(!Array.isArray(a))return;
 localRecords=a;
 const have=new Set(a.map(m=>String(m.genericName||m.name||"").toLowerCase()).filter(Boolean));
 MED=a.filter(m=>m&&typeof m==="object").map(m=>({n:m.genericName||m.name||m.brandName||"",a:m.aliases||[],s:m.strengths||[],f:m.forms||[]})).filter(m=>m.n);
 baseNames.forEach(n=>{if(!have.has(n.toLowerCase()))MED.push({n,a:[],s:[],f:[]})});
}).catch(()=>{});
const st=document.createElement("style");st.textContent="#medBox{position:absolute;z-index:90;display:none;max-height:min(46vh,340px);overflow-y:auto;background:#fff;border:1px solid #cfdae2;border-radius:10px;box-shadow:0 14px 30px #17343a30;padding:4px}#medBox button{display:block;width:100%;text-align:left;background:#fff;color:#173b4c;border-radius:8px;padding:9px 11px;font-weight:600;border-bottom:1px solid #edf3f2}#medBox button small{display:block;font-weight:400;color:#6d8287;font-size:12px}#medBox button.on,#medBox button:hover{background:#e3f4f1}#medBox .mh{font-size:11px;color:#6d8287;padding:4px 8px}#medCatalogAttribution{font-size:11px;line-height:1.45}";document.head.appendChild(st);
const box=document.createElement("div");box.id="medBox";document.body.appendChild(box);
let cur=null,rows=[],act=-1,mute=false;
const place=()=>{if(!cur)return;const r=cur.getBoundingClientRect();box.style.left=r.left+scrollX+"px";box.style.top=r.bottom+scrollY+3+"px";box.style.width=r.width+"px"};
const hide=()=>{box.style.display="none";act=-1};
function draw(head,list){box.innerHTML="";rows=list;if(!list.length){hide();return}
 const h=document.createElement("div");h.className="mh";h.textContent=head;box.appendChild(h);
 list.forEach((x,i)=>{const b=document.createElement("button");b.type="button";b.textContent=x.t;if(x.s){const s=document.createElement("small");s.textContent=x.s;b.appendChild(s)}b.onmousedown=ev=>{ev.preventDefault();choose(i)};box.appendChild(b)});
 place();box.style.display="block";box.scrollTop=0;act=-1}
function find(q){q=q.toLowerCase().trim();if(!q)return[];const pre=[],wd=[];
 MED.forEach(m=>{let hit=null,ty=0;for(const x of [m.n,...m.a]){const l=String(x).toLowerCase();if(l.startsWith(q)){hit=x;ty=1;break}if(ty<2&&l.split(/[\s+\/(),-]+/).some(w=>w.startsWith(q))){hit=x;ty=2}}
  if(ty){const o={t:m.n,s:(hit!==m.n?"Alias: "+hit+" · ":"")+[m.f[0],m.s.length?m.s.length+" strengths":""].filter(Boolean).join(" · "),m,k:hit};(ty==1?pre:wd).push(o)}});
 const by=(a,b)=>a.k.localeCompare(b.k);return pre.sort(by).concat(wd.sort(by))}
function asLocalShape(item){const name=item?.name||item?.genericName||item?.brandName||"";return {n:name,a:[...(item?.aliases||[]),item?.brandName].filter(Boolean),s:item?.strength?[item.strength]:item?.strengths||[],f:item?.dosageForm?[item.dosageForm]:item?.forms||[]}}
function mergeRemote(local,remote){const seen=new Set(local.map(x=>x.t.toLowerCase()));return local.concat(remote.map(asLocalShape).filter(m=>m.n&&!seen.has(m.n.toLowerCase())).map(m=>({t:m.n,s:[m.f[0],m.s[0]?"Broader catalogue":""].filter(Boolean).join(" · "),m,k:m.n})))}
function strengths(m){const l=[{t:m.n,s:"Use name only",set:m.n}];m.s.forEach(s=>l.push({t:m.n+" "+s,s:m.f[0]||"",set:m.n+" "+s}));return l}
function choose(i){const x=rows[i];if(!x)return;
 if(x.m&&x.m.s.length){cur.value=x.m.n;draw(x.m.n+": choose strength",strengths(x.m));return}
 cur.value=x.set||x.t;hide();mute=true;cur.dispatchEvent(new Event("input",{bubbles:true}));mute=false}
function loadBroaderSearch(){import("./medication-catalog.js").then(mod=>{
 searchMedications=mod.searchMedications;
 const host=$("medicines")?.parentElement;
 if(host&&!$("medCatalogAttribution")){const p=document.createElement("p");p.id="medCatalogAttribution";p.className="hint";p.textContent=mod.NLM_ATTRIBUTION||"Medication search includes the local catalogue and NLM RxNorm data.";host.appendChild(p)}
}).catch(()=>{});}
loadBroaderSearch();
document.addEventListener("input",e=>{if(mute||!e.target.classList?.contains("m-name"))return;cur=e.target;const q=cur.value;const local=find(q);draw(local.length?local.length+" local medicine"+(local.length>1?"s":"")+" starting with “"+q.trim()+"”":"",local);
 clearTimeout(remoteTimer);const current=++requestId;if(!searchMedications||!q.trim())return;remoteTimer=setTimeout(()=>{searchMedications(q,{localRecords,limit:24,useRxNorm:true}).then(remote=>{if(current!==requestId||!remote.length)return;const merged=mergeRemote(local,remote);draw(merged.length+" medicine"+(merged.length>1?"s":"")+" found for “"+q.trim()+"”",merged)}).catch(()=>{});},240)});
document.addEventListener("keydown",e=>{if(!cur||box.style.display!=="block"||!e.target.classList?.contains("m-name"))return;const b=[...box.querySelectorAll("button")];
 if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();act=e.key==="ArrowDown"?Math.min(act+1,b.length-1):Math.max(act-1,0);b.forEach((x,i)=>x.classList.toggle("on",i==act));b[act]?.scrollIntoView({block:"nearest"})}
 else if(e.key==="Enter"&&act>=0){e.preventDefault();choose(act)}else if(e.key==="Escape")hide()});
document.addEventListener("mousedown",e=>{if(!box.contains(e.target)&&!e.target.classList?.contains("m-name"))hide()});
addEventListener("resize",()=>{if(cur&&box.style.display==="block")place()});
})();
