'use strict';
const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
const icon=k=>`<svg class="icon" aria-hidden="true"><use href="#i-${k}"/></svg>`;
const escaped=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const price=n=>'₹'+n.toLocaleString('en-IN');
const sizes=['S','M','L','XL','XXL','XXXL'];
const colors={'Royal blue':'#194393','White':'#ffffff','Black':'#28282f','Ivory':'#faf1df','Lavender':'#cbbbeb','Navy':'#222e51','Charcoal':'#48474d','Washed navy':'#3a4559'};
const plans=[
 {name:'Essential',cost:499,print:'A5 print',format:'A5',cm:'14.8 × 21 cm',description:'Bring your ready-to-print artwork.',weight:'160–180 GSM',fits:['Regular'],palette:['Royal blue','White','Black','Ivory','Lavender','Navy'],pos:['Left chest','Centre front','Back'],sample:'Royal blue T-shirt with a small wave print on the left chest',tip:'Small logos and graphics'},
 {name:'Signature',cost:699,print:'A4 print',format:'A4',cm:'21 × 29.7 cm',description:'Add a name, date or text to a photo.',weight:'180–200 GSM',fits:['Regular','Oversized'],palette:['Ivory','Black','White','Lavender','Royal blue','Navy'],pos:['Centre front','Back','Left chest'],sample:'Ivory T-shirt with a yellow flower and a purple Bloom print',tip:'Photos and personal messages'},
 {name:'Elite',cost:999,print:'A3 + chest logo',format:'A3',cm:'29.7 × 42 cm',description:'Combine photos and text with a chest logo.',weight:'220–240 GSM',fits:['Oversized acid wash'],palette:['Charcoal','Washed navy'],pos:['Back + left chest'],sample:'Charcoal acid-wash T-shirt with large Pondy surf print on the back',tip:'Large back design plus a chest logo'}
];
const fabric=p=>p.fits.join(' or ').replace('Oversized','oversized').replace(/^o/,'O')+(p.fits.length===1&&p.fits[0]==='Regular'?' fit':'')+' · '+p.weight+' cotton';
const catalog=new Image();
catalog.src='assets/collection.webp';
const guide=$('#guide'),editor=$('#editor'),cart=$('#cart');
const bagKey='aiel-bag-v1';
let items=[],orderMode='Pickup in Puducherry',pin='',date='',draft=null,editIndex=-1,face='front',renderId=0,submitBusy=false;
try{
 const old=JSON.parse(localStorage.getItem(bagKey)||'[]');
 if(Array.isArray(old)) items=old.filter(item=>item&&Number.isInteger(item.tier)&&plans[item.tier]&&sizes.includes(item.size)&&Number.isInteger(item.qty)&&item.qty>0&&item.qty<=999&&plans[item.tier].palette.includes(item.color)&&plans[item.tier].pos.includes(item.position)&&plans[item.tier].fits.includes(item.fit)&&typeof item.text==='string'&&[item.art,item.logo].every(img=>!img||(/^data:image\/(png|jpeg|webp);base64,/.test(img.src)&&typeof img.name==='string')));
}catch{}
let stored=true;
function updateCount(){
 const n=items.reduce((sum,x)=>sum+x.qty,0);
 $('#count').textContent=n;
 $('#viewCart').setAttribute('aria-label',`Open bag, ${n} T-shirt${n!==1?'s':''}`);
}
function save(){
 try{localStorage.setItem(bagKey,JSON.stringify(items));stored=true}
 catch{stored=false;try{localStorage.removeItem(bagKey)}catch{}}
 updateCount();
}
const shot=i=>`<span class="productshot pic${i}" role="img" aria-label="${plans[i].sample}"></span>`;
function setup(){
 const points=Array.from({length:36},(_,i)=>{const r=i%2?51:60,a=i*Math.PI/18;return [60+r*Math.cos(a),60+r*Math.sin(a)].join(',')});
 $('#badge').innerHTML=`<polygon points="${points.join(' ')}" fill="#d6ff3c"/>`;
 $('#products').innerHTML=plans.map((p,i)=>`<article class="product">
 <button class="photo-btn" data-custom="${i}" aria-label="Customize ${p.name}">${shot(i)}<span class="tag">${p.print}</span></button>
 <div class="line"><h3>${p.name}</h3><b><small>From</small> ${price(p.cost)}</b></div><p>${p.description}</p><p class="fit">${fabric(p)}</p>
 <button class="btn outline" data-custom="${i}">${icon('pen')}Customize ${p.name}</button></article>`).join('');
 $('#shopmenu').innerHTML=plans.map((p,i)=>`<button data-custom="${i}">${shot(i)}<span>${p.name}<small>${p.print} · from ${price(p.cost)}</small></span></button>`).join('')+'<a href="#shop">Compare all packages</a>';
 $('#sizes').innerHTML=plans.map((p,i)=>{
  const [x,y,width]=[[62,36,17],[44,31,32],[37,24,46]][i];
  return `<button class="guideCard" data-custom="${i}"><svg viewBox="0 0 120 110" aria-hidden="true"><path d="M43 7 24 14 3 38 21 54 29 45V101H91V45L99 54 117 38 96 14 77 7Q60 ${i===2?11:22} 43 7Z" stroke="#111228" fill="#fff" stroke-width="1.7" stroke-linejoin="round"/><path d="M42 7Q60 ${i===2?18:33} 78 7M29 96H91" stroke="#111228" fill="none"/><rect x="${x}" y="${y}" width="${width}" height="${width*1.414}" fill="#d6ff3c" stroke="#111228" stroke-dasharray="3 2"/></svg>
  <h3>${p.print}</h3><span>${p.cm}</span><span>${p.tip}</span><b>Choose ${p.name}</b></button>`
 }).join('');
 updateCount();
}
setup();
const shopToggle=$('#shopToggle'),burger=$('#burger');
function shopMenu(on){shopToggle.setAttribute('aria-expanded',String(on));$('#shopmenu').hidden=!on}
function mobileMenu(on){
 burger.setAttribute('aria-expanded',String(on));burger.setAttribute('aria-label',on?'Close menu':'Open menu');
 $('#menu').classList.toggle('open',on);burger.innerHTML=icon(on?'close':'menu');shopMenu(false)
}
function show(d){
 mobileMenu(false);
 $$('dialog[open]').forEach(old=>{if(old!==d)old.close()});
 if(!d.open)d.showModal()
}
document.addEventListener('click',ev=>{
 let b=ev.target.closest('button,a');
 if(ev.target.closest('#shopToggle')){shopMenu($('#shopmenu').hidden);return}
 if(!ev.target.closest('#shopmenu'))shopMenu(false);
 if(ev.target.closest('#burger')){mobileMenu(!$('#menu').classList.contains('open'));return}
 if(!ev.target.closest('nav')||b)mobileMenu(false);
 if(!b)return;
 if(b.matches('[data-guide]'))show(guide);
 if(b.matches('[data-cart],#viewCart'))openBag();
 if(b.matches('[data-custom]'))openEditor(+b.dataset.custom);
 if(b.matches('[data-close]'))b.closest('dialog').close();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#shopmenu').hidden){shopMenu(false);shopToggle.focus()}else mobileMenu(false)}});
document.addEventListener('focusin',e=>{if(!e.target.closest('.shopnav'))shopMenu(false)});
$$('dialog').forEach(d=>d.addEventListener('click',e=>{
 if(e.target!==d)return;const r=d.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()
}));
function newDraft(tier){
 const p=plans[tier];
 return {tier,qty:1,size:'M',color:p.palette[0],fit:p.fits[0],position:p.pos[0],text:'',art:null,logo:null}
}
function openEditor(tier,index=-1){
 editIndex=index;draft=index<0?newDraft(tier):{...items[index]};
 face=draft.position.startsWith('Back')?'back':'front';
 $('#add').innerHTML=icon('bag')+(index<0?'Add to bag':'Save changes');
 renderSettings();show(editor);$('.editorgrid').scrollTop=0;
}
function choices(prop,label,list){
 return `<fieldset><legend>${label}</legend><div class="picks">${list.map(v=>`<button data-prop="${prop}" data-value="${v}" aria-pressed="${draft[prop]===v}">${v}</button>`).join('')}</div></fieldset>`
}
function qty(q,index){
 return `<div class="qty"><button data-qty="-1" data-index="${index}" aria-label="Decrease quantity" ${q<=1?'disabled':''}>${icon('minus')}</button><output aria-label="Quantity">${q}</output><button data-qty="1" data-index="${index}" aria-label="Increase quantity" ${q>=999?'disabled':''}>${icon('plus')}</button></div>`
}
function attach(k,label){
 return `<div class="attach"><label class="uploadlink">${icon('photo')}<span>${draft[k]?escaped(draft[k].name):label}</span><input aria-label="${label}" type="file" data-image="${k}" accept="image/png,image/jpeg,image/webp"></label>${draft[k]?`<button class="removeArt" data-remove="${k}">Remove</button>`:''}</div>`
}
function renderSettings(){
 const p=plans[draft.tier];
 $('#settings').innerHTML=`<label for="tier" class="field">Package</label>
 <select id="tier">${plans.map((x,i)=>`<option value="${i}" ${i===draft.tier?'selected':''}>${x.name} · ${x.print} · from ${price(x.cost)}</option>`).join('')}</select>
 <span class="hint">${fabric(p)}. ${p.description}</span>
 ${p.fits.length>1?choices('fit','Fit',p.fits):''}
 <fieldset><legend>Colour <span class="legendnote" id="colorName">${draft.color}</span></legend>
 <div class="swatches">${p.palette.map(v=>`<button aria-label="${v}" title="${v}" data-prop="color" data-value="${v}" aria-pressed="${draft.color===v}" style="background:${colors[v]}"></button>`).join('')}</div></fieldset>
 ${choices('size','Size',sizes)}
 ${p.pos.length>1?choices('position','Print position',p.pos):'<fieldset><legend>Print position</legend>A3 on the back + left chest logo</fieldset>'}
 <label class="field" for="words">Text to print <span class="legendnote">Optional</span></label>
 <input type="text" maxlength="48" id="words" value="${escaped(draft.text)}" placeholder="Your name, message or phrase" autocomplete="off">
 ${attach('art',draft.tier===2?'Preview back artwork':'Preview my artwork')}
 ${draft.tier===2?attach('logo','Preview chest logo'):''}
 <p class="hint">Preview a JPG, PNG or WebP up to 12 MB. Your files stay on this device. Attach the originals in WhatsApp or share your idea there.</p><div role="status" id="uploadError"></div>
 <div class="line" style="margin-top:18px"><strong class="field">Quantity</strong>${qty(draft.qty,-1)}</div>`;
 refreshEditor();
}
function refreshEditor(){
 $('#editorPrice').textContent=price(plans[draft.tier].cost*draft.qty);
 $('#colorName').textContent=draft.color;
 $('.viewtoggle').hidden=draft.tier!==2;
 $$('[data-face]').forEach(b=>b.setAttribute('aria-pressed',String(face===b.dataset.face)));
 $('#previewNote').textContent=(face==='back'?'Back':'Front')+' · '+draft.color+' · '+draft.size+' · Illustrative preview';
 const id=++renderId;
 paint({...draft},face).then(cv=>{if(id===renderId)$('#tee').getContext('2d').drawImage(cv,0,0)}).catch(()=>{$('#previewNote').textContent='Preview unavailable. Ask us for a mockup in WhatsApp.'});
}
function setBusy(v){
 submitBusy=v;
 $$('#settings button,#settings input,#settings select,#add,#downloadDesign').forEach(el=>el.disabled=v);
 if(!v){$('#settings [data-qty="-1"]').disabled=draft.qty===1;$('#settings [data-qty="1"]').disabled=draft.qty===999}
}
$('#settings').addEventListener('change',async e=>{
 const el=e.target;
 if(el.id==='tier'){
  const t=+el.value;
  const next=newDraft(t);
  for(const k of ['qty','size','art','text'])next[k]=draft[k];
  if(plans[t].palette.includes(draft.color))next.color=draft.color;
  draft=next;face=draft.position.startsWith('Back')?'back':'front';renderSettings();
  $('#tier').focus({preventScroll:true});return;
 }
 if(!el.dataset.image||!el.files[0])return;
 const selected=draft;
 setBusy(true);
 try{
  const file=el.files[0];
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error();
  const img=await createImageBitmap(file);
  const scale=Math.min(1,650/Math.max(img.width,img.height));
  const cv=document.createElement('canvas');
  cv.width=Math.max(1,Math.round(img.width*scale));cv.height=Math.max(1,Math.round(img.height*scale));
  cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);img.close();
  if(draft!==selected)return;
  draft[el.dataset.image]={name:file.name.slice(0,110),src:cv.toDataURL('image/webp',.87)};
  face=el.dataset.image==='logo'?'front':draft.position.startsWith('Back')?'back':'front';renderSettings();
 }catch{if(draft===selected){$('#uploadError').textContent='Use a valid PNG, JPG or WebP up to 12 MB.';el.value=''}}
 finally{setBusy(false)}
});
let wordsDebounceTimer=null;
$('#settings').addEventListener('input',e=>{if(e.target.id==='words'){draft.text=e.target.value;if(draft.tier===2)face='back';clearTimeout(wordsDebounceTimer);wordsDebounceTimer=setTimeout(()=>{if(draft)refreshEditor()},80)}});
editor.addEventListener('click',e=>{
 const btn=e.target.closest('button');if(!btn)return;
 const {prop,value,qty:step,remove,face:side}=btn.dataset;
 if(prop){draft[prop]=value;btn.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));if(prop==='position')face=value==='Back'?'back':'front';refreshEditor()}
 if(step){
  draft.qty=Math.max(1,Math.min(999,draft.qty+Number(step)));
  btn.parentElement.querySelector('output').value=draft.qty;
  $('#settings [data-qty="-1"]').disabled=draft.qty===1;$('#settings [data-qty="1"]').disabled=draft.qty===999;refreshEditor()
 }
 if(remove){draft[remove]=null;renderSettings()}
 if(side){face=side;refreshEditor()}
});
$('#add').onclick=()=>{
 if(submitBusy)return;
 draft.text=draft.text.trim();
 if(editIndex<0)items.push({...draft});else items[editIndex]={...draft};
 save();openBag();
};
$('#downloadDesign').onclick=async()=>{
 const cv=await paint(draft,face);const a=document.createElement('a');
 a.href=cv.toDataURL('image/png');a.download='AIEL-'+plans[draft.tier].name+'-'+face+'.png';a.click()
};

// An on-device mockup of the selected print and placement.
const teeOutline=new Path2D('M25 206 L100 124 Q116 103 139 85 L236 43 L258 37 Q317 65 370 37 L390 42 L477 77 Q503 89 524 120 L605 207 L520 296 L497 290 L497 580 Q465 580 430 580 Q305 587 225 580 L124 580 L127 289 L106 296 Z');
const artImageCache=new Map();
async function loadCachedArt(srcUrl){
 if(artImageCache.has(srcUrl))return artImageCache.get(srcUrl);
 const img=new Image();img.src=srcUrl;await img.decode();
 if(artImageCache.size>=12)artImageCache.delete(artImageCache.keys().next().value);
 artImageCache.set(srcUrl,img);
 return img;
}
async function paint(item,side){
 if(!catalog.complete||!catalog.naturalWidth)await catalog.decode();
 const cv=document.createElement('canvas');cv.width=cv.height=628;
 const g=cv.getContext('2d');
 g.drawImage(catalog,627,627,627,627,0,0,628,628);
 g.save();g.clip(teeOutline);
 g.fillStyle=colors[item.color];g.globalCompositeOperation='multiply';g.fillRect(0,0,628,628);g.restore();
 if(side==='back'){
  g.save();g.clip(teeOutline);g.fillStyle=colors[item.color];
  let fade=g.createRadialGradient(313,50,38,313,50,128);fade.addColorStop(0,colors[item.color]);fade.addColorStop(.48,colors[item.color]);fade.addColorStop(1,colors[item.color]+'00');
  g.fillStyle=fade;g.fillRect(180,26,267,155);
  g.strokeStyle='#00000024';g.lineWidth=3;g.beginPath();g.moveTo(234,40);g.quadraticCurveTo(315,86,391,40);g.stroke();g.restore()
 }
 const chest=item.position==='Left chest'||(item.tier===2&&side==='front');
 const cx=chest?398:313,y=chest?177:155,w=chest?83:[112,165,236][item.tier],maxH=chest?98:w*1.414;
 const logo=item.tier===2&&side==='front';
 const art=logo?item.logo:item.art;
 const words=logo?'':item.text.trim();
 const light=['White','Ivory','Lavender'].includes(item.color);
 g.textAlign='center';g.textBaseline='middle';g.fillStyle=light?'#13142c':'#fff';
 const lines=words?words.match(/.{1,16}(?:\s|$)|.{1,16}/gu)||[]:[];
 const fontSize=Math.min(w*.19,32,1.7*w/Math.max(4,...lines.map(s=>Array.from(s).length)));
 const totalH=fontSize*1.25*lines.length;
 let ty=y;
 if(art){
  const src=await loadCachedArt(art.src);
  const ratio=Math.min((maxH-totalH-10)/src.height,w/src.width);
  const imgH=ratio*src.height,imgW=ratio*src.width;
  g.drawImage(src,cx-imgW/2,y,imgW,imgH);ty=y+imgH+7;
 }
 if(words){
  g.font=`700 ${fontSize}px DM,Arial,sans-serif`;
  if(!art)ty+=Math.max(0,Math.min(48,maxH*.26)-totalH/2);
  lines.forEach((line,i)=>g.fillText(line.trim(),cx,ty+fontSize*(.62+i*1.25),w));
 }else if(!art){
  g.save();g.setLineDash([7,5]);g.strokeStyle=light?'#111229a6':'#ffffffc9';g.lineWidth=2;
  g.strokeRect(cx-w/2,y,w,maxH);
  g.font=`bold ${Math.min(23,w*.145)}px DM,sans-serif`;
  g.fillText('YOUR',cx,y+maxH/2-12);g.fillText(logo?'LOGO':'DESIGN',cx,y+maxH/2+12);g.restore()
 }
 return cv;
}
const total=()=>items.reduce((s,x)=>s+x.qty*plans[x.tier].cost,0);
function openBag(){
 show(cart);renderBag();$('#bagContent').scrollTop=0;
}
function renderBag(){
 const list=$('#bagContent');
 if(!items.length){
  list.innerHTML=`<div class="empty">${icon('bag')}<h3>Your bag is empty</h3><p>Choose a print package to start your first custom tee.</p><a class="btn lime" href="#shop" data-close>Shop packages</a></div>`;return;
 }
 const records=items.map((x,i)=>{
  const p=plans[x.tier];
  return `<div class="bagrow"><img id="thumb${i}" alt="${x.color} tee" width="110" style="aspect-ratio:1"><div>
    <div class="line"><h3>${p.name}</h3><b>${price(p.cost*x.qty)}</b></div><p class="sub">${x.color} · ${x.fit} · ${x.size}<br>${p.format} · ${x.position}${x.text?'<br>“'+escaped(x.text)+'”':''}${x.art?'<br>'+escaped(x.art.name):''}${x.logo?'<br>Logo: '+escaped(x.logo.name):''}</p>
    <div class="bagtools">${qty(x.qty,i)}<button data-edit="${i}">Edit</button><button data-delete="${i}">Remove</button></div>
    </div></div>`
 }).join('');
 const today=new Date();
 const min=new Date(today.valueOf()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
 list.innerHTML=`<div class="bagmain">
 ${records}<button class="textbtn" data-close id="more">${icon('plus')} Add another T-shirt</button>
 <label class="field" for="mode">How would you like your order?</label><select id="mode"><option>Pickup in Puducherry</option><option>Delivery</option></select>
 <div id="pinArea" ${orderMode==='Delivery'?'':'hidden'}><label class="field" for="pin">Delivery PIN code</label><input id="pin" autocomplete="postal-code" inputmode="numeric" maxlength="6" placeholder="6-digit PIN code" value="${escaped(pin)}"></div>
 <label class="field" for="date">Needed by <span class="legendnote">Optional</span></label><input type="date" id="date" value="${escaped(date)}" min="${min}">
 <p class="hint">AIEL will confirm the ready date and availability.</p>
 <div id="bagError" role="alert"></div></div>
 <div class="bagbottom"><div class="line"><b>Estimated subtotal</b><strong>${price(total())}</strong></div>
 <p>GST and delivery are extra. AIEL confirms the final price and mockup with you before printing.</p>
 <button class="btn lime" id="quote">${icon('wa')}Request quote on WhatsApp</button>
 <p>Send the draft in WhatsApp and attach your original artwork there. No payment is taken here.</p>
 ${stored?'':'<p>Your browser could not save this bag. Keep this page open while requesting your quote.</p>'}</div>`;
 items.forEach((x,i)=>{
  const el=$('#thumb'+i);
  paint(x,x.position.startsWith('Back')?'back':'front').then(cv=>el.src=cv.toDataURL('image/webp',.85)).catch(()=>{el.hidden=true})
 });
 $('#mode').value=orderMode;
 $('#mode').onchange=e=>{orderMode=e.target.value;$('#pinArea').hidden=orderMode!=='Delivery';$('#bagError').textContent=''};
 $('#pin').oninput=e=>{pin=e.target.value.replace(/\D/g,'');e.target.value=pin;$('#bagError').textContent=''};
 $('#date').onchange=e=>{date=e.target.value;$('#bagError').textContent=''};
 $('#more').onclick=()=>{location.hash='shop';$('#shop').scrollIntoView()};
 $('#quote').onclick=requestQuote;
}
function requestQuote(){
 const error=$('#bagError');error.textContent='';
 if(orderMode==='Delivery'&&!/^[1-9]\d{5}$/.test(pin)){error.textContent='Please enter a valid 6-digit delivery PIN code.';$('#pin').focus();return}
 if(!$('#date').checkValidity()){error.textContent='Please select today or a later date.';$('#date').focus();return}
 const lines=items.map((x,i)=>{
  const p=plans[x.tier];
  return [`${i+1}. ${x.qty} × ${p.name} · ${x.color} · size ${x.size} · ${x.fit} · ${p.weight} cotton`,
    `${p.format} · ${x.position} · est. ${price(p.cost*x.qty)}`,x.text?'Print text: '+x.text:'',
    x.art?'Artwork to attach: '+x.art.name:'',x.logo?'Chest logo to attach: '+x.logo.name:'',!x.art&&!x.text?'I’ll share the design in this chat.':''].filter(Boolean).join('\n')
 });
 const msg=['Hi AIEL! Please quote for these custom T-shirts.',...lines,orderMode+(orderMode==='Delivery'?' to PIN '+pin:'')+(date?'\nRequested date: '+date.split('-').reverse().join('/'):''),
 'Estimated subtotal: '+price(total())+' before GST and delivery.','Please confirm availability, the final total, ready date and mockup before printing.'].join('\n\n');
 window.open('https://wa.me/919150234277?text='+encodeURIComponent(msg),'_blank','noopener,noreferrer')
}
cart.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const a=b.dataset;
 if(a.edit!==undefined){openEditor(items[+a.edit].tier,+a.edit);return}
 if(a.delete!==undefined)items.splice(+a.delete,1);
 else if(a.qty)items[+a.index].qty=Math.min(999,Math.max(1,items[+a.index].qty+Number(a.qty)));
 else return;
 const top=$('#bagContent').scrollTop;save();renderBag();$('#bagContent').scrollTop=top;
 if(a.qty)$('#bagContent button[data-index="'+a.index+'"][data-qty="'+a.qty+'"]')?.focus({preventScroll:true})
});

// Keep the banner copy, offer and customizer selection together.
function setupHighlights(){
 const root=$('.hero'), controls=$('.banner-controls'), toggle=$('.banner-toggle');
 const slides=$$('.hero-message'), images=$$('.hero-art img'), indicators=$$('.banner-step');
 const artwork=images.map(img=>img.closest('.campaign')||img);
 const custom=$('.hero-actions [data-custom]'), burst=$('.hero-art .burst');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const period=6000;
 let active=0, paused=reduce.matches, inView=true, touching=false, start=null, timer, pending=null;
 const hidden=()=>document.hidden || !inView || touching || !!$('dialog[open]');
 function schedule(){
  clearTimeout(timer);
  const hold=paused||hidden();
  controls.classList.toggle('hold',hold);
  if(hold)return;
  timer=setTimeout(()=>{if(!hidden()&&!paused)move(1,false)},period);
 }
 function playState(stop){
  paused=stop;
  toggle.classList.toggle('paused',paused);
  const label=paused?'Play slideshow':'Pause slideshow';
  toggle.setAttribute('aria-label',label);
  toggle.title=label;
  schedule();
 }
 function select(i,announce=true){
  const img=images[i];
  pending=null;
  if(!img.complete || !img.naturalWidth){
   if(announce){
    pending=i;
    $('#bannerStatus').textContent='Loading the next photo.';
   }
   schedule();return;
  }
  active=i;
  root.dataset.slide=String(i);
  slides.forEach((slide,k)=>{
   slide.setAttribute('aria-hidden',String(k!==i));
   artwork[k].setAttribute('aria-hidden',String(k!==i));
   if(k===i)indicators[k].setAttribute('aria-current','true');
   else indicators[k].removeAttribute('aria-current');
  });
  custom.dataset.custom=slides[i].dataset.plan;
  const offer=plans[custom.dataset.custom], amount=price(offer.cost);
  burst.querySelector('strong').textContent=amount;
  burst.setAttribute('aria-label',offer.name+' from '+amount+'. Shop packages');
  $('#bannerStatus').textContent=announce?'Slide '+(i+1)+' of '+slides.length+'. '+offer.name+' from '+amount+'.':'';
  schedule();
 }
 function move(dir,announce=true){
  for(let offset=1;offset<slides.length;offset++){
   const target=(active+dir*offset+slides.length)%slides.length;
   if(!indicators[target].disabled){select(target,announce);return}
  }
  schedule();
 }
 indicators.forEach((b,i)=>{
  b.addEventListener('click',()=>{if(active!==i||pending!==null)select(i)});
  images[i].addEventListener('load',()=>{if(pending===i)select(i)});
  const unavailable=()=>{
   b.disabled=true;
   if(pending===i){pending=null;$('#bannerStatus').textContent='This photo could not be loaded.'}
   if(active===i)move(1,false);
   if(indicators.filter(x=>!x.disabled).length<2){controls.hidden=true;playState(true)}
  };
  images[i].addEventListener('error',unavailable);
  if(images[i].complete&&!images[i].naturalWidth)unavailable();
 });
 toggle.addEventListener('click',()=>playState(!paused));
 root.addEventListener('keydown',e=>{
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
  e.preventDefault();playState(true);
  move(e.key==='ArrowRight'?1:-1);
  indicators[active].focus({preventScroll:true});
 });
 root.addEventListener('focusin',e=>{
  if(e.target.matches(':focus-visible')&&e.target!==toggle)playState(true);
 });
 root.addEventListener('touchstart',e=>{
  if(e.touches.length!==1||e.target.closest('button,a')){start=null;return}
  start=e.touches[0];touching=true;schedule();
 },{passive:true});
 function touchEnd(e){
  touching=false;
  if(start&&e.type==='touchend'){
   const x=e.changedTouches[0].clientX-start.clientX,y=e.changedTouches[0].clientY-start.clientY;
   if(Math.abs(x)>45&&Math.abs(x)>1.4*Math.abs(y))move(x<0?1:-1);
  }
  start=null;schedule();
 }
 root.addEventListener('touchend',touchEnd,{passive:true});
 root.addEventListener('touchcancel',touchEnd,{passive:true});
 document.addEventListener('visibilitychange',schedule);
 const dialogs=new MutationObserver(schedule);
 $$('dialog').forEach(d=>dialogs.observe(d,{attributes:true,attributeFilter:['open']}));
 if('IntersectionObserver' in window){
  new IntersectionObserver(([entry])=>{
   if(inView!==entry.isIntersecting){inView=entry.isIntersecting;schedule()}
  }).observe(root);
 }
 reduce.addEventListener('change',ev=>{if(ev.matches)playState(true)});
 controls.hidden=indicators.filter(x=>!x.disabled).length<2;
 playState(reduce.matches||controls.hidden);
}
setupHighlights();
