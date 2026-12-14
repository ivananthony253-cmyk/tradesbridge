const db=supabase.createClient(SUPABASE_URL,SUPABASE_KEY),$=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
let rows=[],saved=new Set(),user=null,profile={};
async function load(){
  const r=await db.from('listings').select('*').order('created_at',{ascending:false}).limit(200);
  if(r.error){$('listings').innerHTML=`<div class="empty">Could not load listings: ${esc(r.error.message)}</div>`;return}
  rows=r.data;saved=new Set();profile={};
  if(user){
    const [s,p]=await Promise.all([db.from('saved_listings').select('listing_id'),db.from('profiles').select('*').eq('id',user.id).maybeSingle()]);
    saved=new Set((s.data||[]).map(x=>x.listing_id));profile=p.data||{};
  }
  const countries=[...new Set(rows.map(x=>x.country).filter(Boolean))].sort(),keep=$('countryFilter').value;
  $('countryFilter').innerHTML='<option value="all">All markets</option>'+countries.map(c=>`<option>${esc(c)}</option>`).join('');
  $('countryFilter').value=countries.includes(keep)?keep:'all';
  $('offerCount').textContent=rows.filter(x=>x.type==='offer').length;
  $('buyerCount').textContent=rows.filter(x=>x.type==='demand').length;
  $('marketCount').textContent=countries.length;
  renderListings();renderSaved();renderAccount();
}
function card(x){return `<article class="listing"><div class="top"><span class="tag">${x.type==='offer'?'AVAILABLE SUPPLY':'BUYER DEMAND'}</span><span class="price">${Number(x.price)?esc(`${x.currency} ${x.price}${x.unit?' / '+x.unit:''}`):'Price negotiable'}</span></div><h3>${esc(x.emoji||'📦')} ${esc(x.title)}</h3><div class="details">⌖ ${esc([x.city,x.country].filter(Boolean).join(', '))} · ${esc(x.qty)}<br>${esc(x.seller)}${x.verified?' · ✔ Verified':''}<br>${esc(x.contact)}<br>${esc(x.description)}</div><div class="actions" style="margin:10px 0 0"><button class="btn" data-save="${x.id}">${saved.has(x.id)?'♥ Saved':'♡ Save opportunity'}</button>${user&&x.seller_id===user.id?`<button class="btn" data-del="${x.id}">Delete</button>`:''}</div></article>`}
function renderListings(){
  const q=$('search').value.toLowerCase(),t=$('typeFilter').value,c=$('countryFilter').value;
  const a=rows.filter(x=>(t==='all'||x.type===t)&&(c==='all'||x.country===c)&&[x.title,x.city,x.country,x.seller,x.category,x.description].join(' ').toLowerCase().includes(q));
  $('listings').innerHTML=a.map(card).join('')||'<div class="empty">No opportunities found. Post the first one.</div>';
}
function renderSaved(){$('savedList').innerHTML=rows.filter(x=>saved.has(x.id)).map(card).join('')||'<div class="panel empty">'+(user?'No saved opportunities yet. Save a listing from Explore.':'Log in on the Account tab to save listings.')+'</div>'}
const input=(n,l,v='',a='')=>`<label>${l}<input name="${n}" value="${esc(v)}" ${a}></label>`;
function renderAccount(){
  $('accountBox').innerHTML=user?`<form id="profileForm">${input('business_name','Business name',profile.business_name)}${input('country','Country',profile.country)}${input('email','Business email',profile.email||user.email)}${input('phone','Phone',profile.phone)}<label>About<textarea name="about">${esc(profile.about)}</textarea></label><button class="btn primary">Save profile</button> <button type="button" class="btn" id="logout">Log out</button></form>`
  :`<form id="authForm">${input('email','Email','','type="email" required')}${input('password','Password (6+ characters)','','type="password" minlength="6" required')}<button class="btn primary" value="in">Log in</button> <button class="btn" value="up">Create account</button></form>`;
}
function showTab(tab){
  if(tab==='post'&&!user){alert('Log in or create an account to post.');tab='account'}
  const target=tab==='explore'?'market':tab;
  ['market','post','saved','account'].forEach(id=>$(id).classList.toggle('hidden',id!==target));
  document.querySelectorAll('.bottom button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  if(tab==='explore')$('search').focus();
}
document.addEventListener('click',async e=>{
  if(e.target.id==='logout')return db.auth.signOut();
  const {save,del}=e.target.dataset;
  if(save){
    if(!user)return showTab('account');
    const id=Number(save),t=db.from('saved_listings');
    const {error}=saved.has(id)?await t.delete().match({user_id:user.id,listing_id:id}):await t.insert({user_id:user.id,listing_id:id});
    if(error)return alert(error.message);
    saved.has(id)?saved.delete(id):saved.add(id);renderListings();renderSaved();
  }
  if(del&&confirm('Delete this listing?')){const {error}=await db.from('listings').delete().eq('id',del);error?alert(error.message):load()}
});
document.addEventListener('submit',async e=>{
  e.preventDefault();
  const f=e.target,d=Object.fromEntries(new FormData(f)),b=e.submitter;b.disabled=true;
  let error;
  if(f.id==='authForm'){
    const up=b.value==='up';
    const r=up?await db.auth.signUp({...d,options:{emailRedirectTo:location.origin+location.pathname}}):await db.auth.signInWithPassword(d);
    error=r.error;
    if(!error&&up&&!r.data.session)alert('Check your email to confirm your account.');
  }else if(f.id==='profileForm'){
    ({error}=await db.from('profiles').upsert({id:user.id,...d}));
    if(!error){alert('Profile saved');await load()}
  }else{
    ({error}=await db.from('listings').insert({...d,price:Number(d.price)||0,seller_id:user.id,seller:profile.business_name||'Unnamed business',emoji:'📦'}));
    if(!error){f.reset();await load();showTab('market');alert('Listing published')}
  }
  if(error)alert(error.message);
  b.disabled=false;
});
db.auth.onAuthStateChange((_,s)=>{user=s?.user||null;setTimeout(load)});
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js');
