/* SMART MANZIL v5 — Supabase-backed app logic. Graceful degradation if schema-v2 tables are missing. */
const cfg = window.SMART_MANZIL_CONFIG || {};
const sb = (cfg.SUPABASE_URL && window.supabase) ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => 'Rs ' + Number(n||0).toLocaleString();
const PAGE = document.body.dataset.page || '';
let me = null, myProfile = null;
const store = { get(k,d){ try{ const v=localStorage.getItem('sm2_'+k); return v?JSON.parse(v):d }catch(e){ return d } }, set(k,v){ try{localStorage.setItem('sm2_'+k,JSON.stringify(v))}catch(e){} } };

function msg(id, text, kind='ok'){ const el=document.getElementById(id); if(!el) return; el.className='msg '+kind; el.textContent=text; }
function roleNorm(r){ r=(r||'user').toLowerCase(); if(r==='driver') return 'user'; return r; }
const isAdmin = () => myProfile && ['admin','super_admin'].includes(myProfile.role);
const isSuper = () => myProfile && myProfile.role==='super_admin';
const isSecurity = () => myProfile && ['security','admin','super_admin'].includes(myProfile.role);

async function initAuth(){
  if(!sb) return;
  const { data } = await sb.auth.getSession();
  if(data?.session){
    const u = data.session.user;
    me = u;
    const { data: prof } = await sb.from('profiles').select('*').eq('id', u.id).maybeSingle();
    myProfile = prof ? { ...prof, role: roleNorm(prof.role) } : { id:u.id, full_name: u.user_metadata?.full_name||u.email, email:u.email, role: roleNorm(u.user_metadata?.role) };
  }
  renderAuthArea();
}
function renderAuthArea(){
  const el = $('#authArea'); if(!el) return;
  if(me){ const nm = myProfile.full_name||me.email; const initial = esc(String(nm).trim().charAt(0).toUpperCase()||'U');
    el.innerHTML = `<span class="auth-user"><span class="auth-avatar">${initial}</span><span class="auth-name">${esc(nm)}</span></span> <a class="btn small ghost" href="${dashHome()}">Dashboard</a> <button class="btn small dark" id="logoutBtn">Logout</button>`;
    $('#logoutBtn').onclick = async () => { await sb.auth.signOut(); location.href='index.html'; };
  } else { el.innerHTML = `<button class="btn auth-cta" id="authOpenBtn" type="button">Login / Sign Up</button>`;
    $('#authOpenBtn').onclick = () => openAuthModal('user'); }
  const who = $('#sideWho'); if(who && myProfile) who.textContent = `${myProfile.full_name} · ${myProfile.role.replace('_',' ')}`;
  const conn = $('#connBadge'); if(conn){ conn.textContent = sb ? 'Live database connected' : 'Database not configured'; conn.className = 'badge-conn' + (sb?'':' off'); }
}
/* ---------- Navbar auth popup (User / Admin / Security login + Sign Up) ---------- */
let authMode = 'user';
const AUTH_TITLES = { user:'Welcome Back', admin:'Administrator Login', security:'Security Login', signup:'Create Your Account' };
const AUTH_SUBMIT = { user:'Login', admin:'Login as Administrator', security:'Login as Security', signup:'Create Account' };
function ensureAuthModal(){
  if(document.getElementById('authModal')) return;
  const wrap = document.createElement('div');
  wrap.innerHTML = `<div class="modal auth-modal" id="authModal" role="dialog" aria-modal="true" aria-labelledby="authTitle">
    <div class="box">
      <button class="auth-close" id="authClose" type="button" aria-label="Close">&times;</button>
      <div class="eyebrow">Smart Manzil Account</div>
      <h2 id="authTitle">Welcome Back</h2>
      <div class="auth-tabs" id="authTabs">
        <button type="button" data-mode="user" class="active">User Login</button>
        <button type="button" data-mode="admin">Admin Login</button>
        <button type="button" data-mode="security">Security Login</button>
        <button type="button" data-mode="signup">Sign Up</button>
      </div>
      <div class="msg" id="authMsg"></div>
      <form id="authLoginForm">
        <label>Email<input type="email" id="authEmail" required placeholder="you@example.com" autocomplete="email"></label>
        <label>Password<input type="password" id="authPass" required placeholder="Your password" autocomplete="current-password"></label>
        <button class="btn auth-submit" id="authLoginBtn" type="submit">Login</button>
      </form>
      <form id="authSignupForm" hidden>
        <label>Full Name<input id="authName" required placeholder="Your full name" autocomplete="name"></label>
        <label>Email<input type="email" id="authSuEmail" required placeholder="you@example.com" autocomplete="email"></label>
        <label>Password<input type="password" id="authSuPass" required placeholder="Choose a password" autocomplete="new-password"></label>
        <button class="btn auth-submit" id="authSignupBtn" type="submit">Create Account</button>
      </form>
    </div>
  </div>`;
  document.body.appendChild(wrap.firstElementChild);
  $('#authClose').onclick = closeAuthModal;
  $('#authModal').addEventListener('click', e=>{ if(e.target.id==='authModal') closeAuthModal(); });
  document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeAuthModal(); });
  $$('#authTabs button').forEach(b=>b.onclick=()=>setAuthMode(b.dataset.mode));
  $('#authLoginForm').addEventListener('submit', authLoginSubmit);
  $('#authSignupForm').addEventListener('submit', authSignupSubmit);
}
function setAuthMode(mode){
  authMode = mode;
  $$('#authTabs button').forEach(b=>b.classList.toggle('active', b.dataset.mode===mode));
  const t=$('#authTitle'); if(t) t.textContent = AUTH_TITLES[mode]||'Welcome Back';
  const lf=$('#authLoginForm'), sf=$('#authSignupForm');
  if(lf) lf.hidden = mode==='signup';
  if(sf) sf.hidden = mode!=='signup';
  const btn=$('#authLoginBtn'); if(btn) btn.textContent = AUTH_SUBMIT[mode]||'Login';
  const m=$('#authMsg'); if(m){ m.className='msg'; m.textContent=''; }
}
function openAuthModal(mode='user'){
  ensureAuthModal(); setAuthMode(mode);
  $('#authModal').classList.add('open');
  const f = mode==='signup' ? $('#authName') : $('#authEmail'); if(f) setTimeout(()=>f.focus(),50);
}
function closeAuthModal(){ const m=$('#authModal'); if(m) m.classList.remove('open'); }
async function loadSessionProfile(){
  if(!sb) return;
  const { data } = await sb.auth.getSession();
  if(data?.session){ const u=data.session.user; me=u;
    const { data: prof } = await sb.from('profiles').select('*').eq('id', u.id).maybeSingle();
    myProfile = prof ? { ...prof, role: roleNorm(prof.role) } : { id:u.id, full_name: u.user_metadata?.full_name||u.email, email:u.email, role: roleNorm(u.user_metadata?.role) };
  }
}
async function authLoginSubmit(e){
  e.preventDefault();
  if(!sb) return msg('authMsg','Database is not configured. Please try again later.','err');
  const btn=$('#authLoginBtn'); const original=btn.textContent;
  btn.disabled=true; btn.textContent='Please wait…';
  const { error } = await sb.auth.signInWithPassword({ email:$('#authEmail').value.trim(), password:$('#authPass').value });
  if(error){ btn.disabled=false; btn.textContent=original; return msg('authMsg','Sign-in failed: '+error.message,'err'); }
  await loadSessionProfile();
  const role = myProfile?.role || 'user';
  const reject = async text => { await sb.auth.signOut(); me=null; myProfile=null; renderAuthArea(); btn.disabled=false; btn.textContent=original; msg('authMsg',text,'err'); };
  if(authMode==='admin' && !['admin','super_admin'].includes(role)) return reject('This account is not an administrator account.');
  if(authMode==='security' && !['security','admin','super_admin'].includes(role)) return reject('This account is not a security staff account.');
  msg('authMsg','Login successful. Redirecting…','ok');
  const next = new URLSearchParams(location.search).get('next');
  let target = next || dashHome();
  if(authMode==='admin') target = 'admin.html';
  if(authMode==='security') target = 'security.html';
  const here = location.pathname.split('/').pop() || 'index.html';
  setTimeout(()=>{ if(here===target){ closeAuthModal(); renderAuthArea(); } else location.href = target; }, 400);
}
async function authSignupSubmit(e){
  e.preventDefault();
  if(!sb) return msg('authMsg','Database is not configured. Please try again later.','err');
  const btn=$('#authSignupBtn'); btn.disabled=true; btn.textContent='Please wait…';
  const name=$('#authName').value.trim(), email=$('#authSuEmail').value.trim();
  const { data, error } = await sb.auth.signUp({ email, password:$('#authSuPass').value, options:{ data:{ full_name:name, role:'user' } } });
  if(error){ btn.disabled=false; btn.textContent='Create Account'; return msg('authMsg','Registration failed: '+error.message,'err'); }
  if(data.user){ try{ await sb.from('profiles').insert({ id:data.user.id, full_name:name, email, role:'user' }); }catch(err){} }
  if(data.session){ await loadSessionProfile(); renderAuthArea(); msg('authMsg','Account created. Redirecting…','ok');
    setTimeout(()=>location.href='dashboard.html',700);
  } else { btn.disabled=false; btn.textContent='Create Account'; msg('authMsg','Account created. Please log in.','ok'); setAuthMode('user'); }
}
function maybeOpenAuthFromQuery(){
  if(me) return;
  const mode = new URLSearchParams(location.search).get('auth');
  if(mode && ['user','admin','security','signup'].includes(mode)) openAuthModal(mode);
}
function dashHome(){ if(isAdmin()) return 'admin.html'; if(myProfile?.role==='security') return 'security.html'; return 'dashboard.html'; }
function guard(roles){
  if(!me){ location.href='index.html?auth=user&next='+encodeURIComponent(location.pathname.split('/').pop()); return false; }
  if(roles && !roles.includes(myProfile.role)){ document.querySelector('.main, main').innerHTML = '<div class="empty"><h3>Access restricted</h3><p>Your account role does not have permission to view this page.</p></div>'; return false; }
  return true;
}
async function notifyUser(email, title, message, type='general'){
  if(!sb || !email) return;
  try{ await sb.from('notifications').insert({ user_email:email, title, message, type, is_read:false }); }
  catch(e){ try{ await sb.from('notifications').insert({ user_email:email, message:`${title}: ${message}` }); }catch(_){} }
}
async function logActivity(action, details){
  if(!sb) return;
  try{ await sb.from('activity_logs').insert({ user_email: me?.email||null, action, details }); }catch(e){}
}
/* ---------- Data loaders ---------- */
async function loadZones(){ if(!sb) return store.get('zones',[]); const {data} = await sb.from('zones').select('*').order('name'); return data||[]; }
async function loadSlots(){ if(!sb) return store.get('slots',[]); const {data} = await sb.from('slots').select('*, zones(name, hourly_rate, location)').order('code'); return (data||[]).map(s=>({...s, zone_name:s.zones?.name||'', hourly_rate:s.zones?.hourly_rate||50, zone_location:s.zones?.location||''})); }
async function loadBookings(){ if(!sb) return store.get('bookings',[]); const {data} = await sb.from('bookings').select('*').order('created_at',{ascending:false}).limit(500); return data||[]; }
async function loadVehicles(email){ if(!sb) return store.get('vehicles',[]); let q = sb.from('vehicles').select('*').order('created_at',{ascending:false}); if(email) q=q.eq('user_email',email); const {data}=await q; return data||[]; }
async function loadPayments(){ if(!sb) return store.get('payments',[]);
  const {data,error} = await sb.from('payments').select('*').order('created_at',{ascending:false}).limit(500);
  if(error){ const bs = await loadBookings(); return bs.map(b=>({ id:'B'+b.id, booking_id:b.id, user_email:b.user_email, amount:b.amount, method:b.payment_method, status:b.payment_status, transaction_id:b.transaction_id||('TXN-'+b.id), created_at:b.created_at })); }
  return data||[];
}
function bookingCode(b){ return b.booking_code || ('SM-' + String(b.id).padStart(6,'0')); }
function overlaps(aStart,aEnd,bStart,bEnd){ return aStart < bEnd && bStart < aEnd; }
async function hasOverlap(slotCode, date, startTime, hours, excludeId){
  const bookings = await loadBookings();
  const start = new Date(`${date}T${startTime}`), end = new Date(start.getTime()+hours*3600e3);
  return bookings.some(b=>{ if(b.slot_code!==slotCode || b.date!==date || b.status==='cancelled' || b.id===excludeId) return false;
    const bs=new Date(`${b.date}T${b.start_time}`), be=new Date(bs.getTime()+(b.hours||1)*3600e3); return overlaps(start,end,bs,be); });
}
/* ---------- Public pages ---------- */
async function renderHomeStats(){
  const [zones, slots] = await Promise.all([loadZones(), loadSlots()]);
  const set=(id,v)=>{const e=document.getElementById(id); if(e) e.textContent=v;};
  set('statZones', zones.length); set('statSlots', slots.length); set('statAvail', slots.filter(s=>s.status==='available').length);
  try{ const bookings = await loadBookings(); set('statBookings', bookings.length); }catch(e){ set('statBookings', 0); }
  const zc=$('#zoneCards'); if(zc) zc.innerHTML = zones.map(z=>{ const zs=slots.filter(s=>s.zone_name===z.name); return `<div class="card"><div class="icon">P</div><h3>${esc(z.name)}</h3><p>${esc(z.location||'')}</p><p><b>${zs.filter(s=>s.status==='available').length}</b> of ${zs.length} slots available · ${money(z.hourly_rate)}/hour</p><a class="btn small" href="slots.html?zone=${encodeURIComponent(z.name)}">View Slots</a></div>`;}).join('') || '<div class="empty">No parking zones available yet.</div>';
}
async function renderSlotsPage(){
  const [zones, slots] = await Promise.all([loadZones(), loadSlots()]);
  const zf=$('#zoneFilter'), tf=$('#typeFilter'), sf=$('#statusFilter'), q=$('#slotSearch');
  if(zf && zf.options.length<=1) zones.forEach(z=>{ const o=document.createElement('option'); o.textContent=z.name; zf.appendChild(o); });
  const params=new URLSearchParams(location.search); if(params.get('zone')&&zf) zf.value=params.get('zone');
  const draw=()=>{ const zone=zf?.value||'', type=tf?.value||'', st=sf?.value||'', query=(q?.value||'').toLowerCase();
    const list=slots.filter(s=>(!zone||s.zone_name===zone)&&(!type||(s.vehicle_type||'car')===type)&&(!st||s.status===st)&&(!query||s.code.toLowerCase().includes(query)));
    $('#slotGrid').innerHTML = list.map(s=>`<div class="slot ${s.status}" data-code="${esc(s.code)}">${esc(s.code)}<small>${esc(s.zone_name)} · ${s.status}</small></div>`).join('') || '<div class="empty">No slots match your filters.</div>';
    $$('#slotGrid .slot.available').forEach(el=>el.onclick=()=>{ location.href = me ? `book.html?slot=${encodeURIComponent(el.dataset.code)}` : 'index.html?auth=user'; });
    const c=$('#availCount'); if(c) c.textContent = slots.filter(s=>s.status==='available').length + ' slots available now';
  };
  [zf,tf,sf].forEach(e=>e&&e.addEventListener('change',draw)); q&&q.addEventListener('input',draw); draw();
  if(sb){ sb.channel('slots-rt').on('postgres_changes',{event:'*',schema:'public',table:'slots'},()=>renderSlotsPageSoft(draw)).subscribe(); setInterval(async()=>{ const s2=await loadSlots(); slots.splice(0,slots.length,...s2); draw(); },30000); }
}
function renderSlotsPageSoft(draw){ loadSlots().then(draw); }
/* ---------- Auth forms ---------- */
function initAuthForms(){
  const loginForm=$('#loginForm'); if(loginForm) loginForm.addEventListener('submit', async e=>{ e.preventDefault();
    const { data, error } = await sb.auth.signInWithPassword({ email:$('#liEmail').value.trim(), password:$('#liPass').value });
    if(error) return msg('liMsg','Sign-in failed: '+error.message,'err');
    await initAuth(); const next=new URLSearchParams(location.search).get('next'); location.href = next || dashHome(); });
  const regForm=$('#registerForm'); if(regForm) regForm.addEventListener('submit', async e=>{ e.preventDefault();
    const name=$('#rgName').value.trim(), email=$('#rgEmail').value.trim(), phone=$('#rgPhone').value.trim();
    const { data, error } = await sb.auth.signUp({ email, password:$('#rgPass').value, options:{ data:{ full_name:name, role:'user' } } });
    if(error) return msg('rgMsg','Registration failed: '+error.message,'err');
    if(data.user){ try{ await sb.from('profiles').insert({ id:data.user.id, full_name:name, email, role:'user', phone }); }catch(err){}
      const plate=$('#rgPlate').value.trim(); if(plate){ try{ await sb.from('vehicles').insert({ user_email:email, plate:plate.toUpperCase(), model:$('#rgModel').value.trim() }); }catch(err){} } }
    msg('rgMsg', data.session ? 'Account created. Redirecting…' : 'Account created. Please log in.', 'ok');
    if(data.session) setTimeout(()=>location.href='dashboard.html',700); });
  const contact=$('#contactForm'); if(contact) contact.addEventListener('submit', async e=>{ e.preventDefault();
    if(sb){ try{ await sb.from('complaints').insert({ user_email: me?.email||$('#ctEmail').value.trim(), subject:$('#ctSubject').value.trim(), message:$('#ctMsg').value.trim(), category:'support', status:'open' }); }catch(err){} }
    msg('ctMsgOut','Thank you. Your message has been received and our support team will respond shortly.','ok'); contact.reset(); });
}
/* ---------- User dashboard ---------- */
async function renderUserDash(){
  if(!guard(['user','admin','security','super_admin'])) return;
  const [bookings, vehicles, slots] = await Promise.all([loadBookings(), loadVehicles(me.email), loadSlots()]);
  const mine = bookings.filter(b=>b.user_email===me.email);
  const set=(id,v)=>{const e=document.getElementById(id); if(e) e.textContent=v;};
  set('kBookings', mine.length); set('kActive', mine.filter(b=>b.status==='active').length); set('kVehicles', vehicles.length); set('kAvail', slots.filter(s=>s.status==='available').length);
  const el=$('#recentBookings'); if(el) el.innerHTML = mine.slice(0,5).map(b=>`<tr><td>${bookingCode(b)}</td><td>${esc(b.slot_code)}</td><td>${b.date}</td><td>${esc(b.start_time||'')}</td><td><span class="pill ${b.status}">${b.status}</span></td></tr>`).join('') || '<tr><td colspan="5">No bookings yet.</td></tr>';
}
async function renderBook(){
  if(!guard(['user','admin','security','super_admin'])) return;
  const [slots, vehicles] = await Promise.all([loadSlots(), loadVehicles(me.email)]);
  const sel=$('#bSlot'); const params=new URLSearchParams(location.search);
  sel.innerHTML = slots.filter(s=>s.status==='available').map(s=>`<option value="${esc(s.code)}">${esc(s.code)} — ${esc(s.zone_name)} (${money(s.hourly_rate)}/hr)</option>`).join('') || '<option value="">No available slots</option>';
  if(params.get('slot')) sel.value=params.get('slot');
  const vs=$('#bVehicle'); vs.innerHTML = vehicles.map(v=>`<option value="${esc(v.plate)}">${esc(v.plate)} — ${esc(v.model||'Vehicle')}</option>`).join('') || '<option value="">No vehicle registered — add one in My Vehicles</option>';
  if($('#bDate')) $('#bDate').value=new Date().toISOString().slice(0,10);
  const calc=()=>{ const s=slots.find(x=>x.code===sel.value); const h=+($('#bHours').value||1); const fee=(s?.hourly_rate||0)*h; const f=$('#feeBox'); if(f) f.textContent = s? `Estimated fee: ${money(fee)} (${money(s.hourly_rate)} × ${h} hour${h>1?'s':''})` : ''; return fee; };
  sel.onchange=calc; $('#bHours').onchange=calc; calc();
  $('#bookForm').addEventListener('submit', async e=>{ e.preventDefault();
    if(!vs.value) return msg('bookMsg','Please register a vehicle first in My Vehicles.','err');
    const slotCode=sel.value, date=$('#bDate').value, startTime=$('#bTime').value, hours=+$('#bHours').value, method=$('#bPay').value;
    if(!slotCode||!date||!startTime) return msg('bookMsg','Please complete all booking fields.','err');
    // Server-side re-check + double-booking prevention
    const fresh=await loadSlots(); const slot=fresh.find(s=>s.code===slotCode);
    if(!slot || slot.status==='maintenance' || slot.status==='occupied') return msg('bookMsg','This slot is no longer available. Please choose another slot.','err');
    if(await hasOverlap(slotCode,date,startTime,hours)) return msg('bookMsg','This slot is already booked for an overlapping time period. Please choose a different time or slot.','err');
    const amount=(slot.hourly_rate||50)*hours; const payStatus = method==='cash' ? 'pending' : 'paid';
    const txn='TXN-'+Date.now().toString(36).toUpperCase();
    const payload={ user_email:me.email, vehicle_plate:vs.value, slot_code:slotCode, zone_name:slot.zone_name, date, start_time:startTime, hours, amount, payment_method:method, payment_status:payStatus, status:'active', transaction_id:txn };
    let inserted=null;
    if(sb){ const { data, error } = await sb.from('bookings').insert(payload).select().single(); if(error) return msg('bookMsg','Booking failed: '+error.message,'err'); inserted=data;
      try{ await sb.from('payments').insert({ booking_id:data.id, user_email:me.email, amount, method, status:payStatus, transaction_id:txn }); }catch(err){}
      try{ await sb.from('slots').update({ status:'reserved' }).eq('code',slotCode); }catch(err){}
    }
    const code = inserted ? bookingCode(inserted) : 'SM-'+Date.now();
    await notifyUser(me.email,'Booking confirmed',`Your booking ${code} for slot ${slotCode} on ${date} at ${startTime} is confirmed. Amount: ${money(amount)}.`,'booking');
    await logActivity('booking_created', code);
    msg('bookMsg',`Booking confirmed. Your Booking ID is ${code}. View it in My Bookings to see your QR code.`,'ok');
    e.target.querySelector('button[type=submit]').disabled=true; setTimeout(()=>location.href='mybookings.html',1200);
  });
}
function bookingCard(b, actions=true){
  return `<div class="card"><h3>${bookingCode(b)} · ${esc(b.slot_code)}</h3><p>${esc(b.zone_name||'')} · ${b.date} at ${esc(b.start_time||'')} · ${b.hours}h · Vehicle ${esc(b.vehicle_plate)}</p><p>${money(b.amount)} · ${esc(b.payment_method||'')} · <span class="pill ${b.payment_status}">${esc(b.payment_status||'')}</span> · <span class="pill ${b.status}">${b.status}</span></p>${actions?`<a class="btn small" href="booking-details.html?id=${b.id}">Details & QR</a> ${b.status==='active'?`<button class="btn small danger" onclick="cancelBooking(${b.id})">Cancel</button>`:''}`:''}</div>`;
}
window.cancelBooking = async id => { if(!confirm('Cancel this booking?')) return;
  const bookings=await loadBookings(); const b=bookings.find(x=>x.id===id); if(!b) return;
  const start=new Date(`${b.date}T${b.start_time}`); if(start < new Date()){ alert('This booking has already started and can no longer be cancelled.'); return; }
  if(sb){ await sb.from('bookings').update({ status:'cancelled', cancelled_at:new Date().toISOString() }).eq('id',id).then(()=>{},()=>sb.from('bookings').update({status:'cancelled'}).eq('id',id));
    try{ await sb.from('payments').update({ status: b.payment_status==='paid' ? 'refunded':'pending' }).eq('booking_id',id); }catch(e){}
    const still = (await loadBookings()).some(x=>x.slot_code===b.slot_code && x.status==='active' && x.date===b.date);
    if(!still) try{ await sb.from('slots').update({ status:'available' }).eq('code',b.slot_code); }catch(e){}
  }
  await notifyUser(me.email,'Booking cancelled',`Your booking ${bookingCode(b)} has been cancelled.${b.payment_status==='paid'?' A refund has been recorded.':''}`,'booking');
  location.reload(); };
async function renderMyBookings(){
  if(!guard(['user','admin','security','super_admin'])) return;
  const bookings=await loadBookings(); const mine=bookings.filter(b=>b.user_email===me.email);
  $('#myBookings').innerHTML = mine.map(b=>bookingCard(b)).join('') || '<div class="empty">No bookings yet. <a href="book.html">Book a parking slot</a>.</div>';
  const hist=$('#historyList'); if(hist) hist.innerHTML = mine.filter(b=>['completed','cancelled'].includes(b.status)).map(b=>bookingCard(b,false)).join('') || '<div class="empty">No past parking history yet.</div>';
}
async function renderBookingDetails(){
  if(!guard(['user','admin','security','super_admin'])) return;
  const id=+new URLSearchParams(location.search).get('id'); const bookings=await loadBookings(); const b=bookings.find(x=>x.id===id);
  if(!b){ $('#detailBox').innerHTML='<div class="empty">Booking not found.</div>'; return; }
  $('#detailBox').innerHTML=`<div class="card"><h3>Booking ${bookingCode(b)}</h3><p>Slot: <b>${esc(b.slot_code)}</b> · Zone: ${esc(b.zone_name||'')}</p><p>Date: ${b.date} · Start: ${esc(b.start_time||'')} · Duration: ${b.hours} hour(s)</p><p>Vehicle: ${esc(b.vehicle_plate)} · Amount: ${money(b.amount)}</p><p>Payment: ${esc(b.payment_method||'')} — <span class="pill ${b.payment_status}">${esc(b.payment_status||'')}</span> · Status: <span class="pill ${b.status}">${b.status}</span></p><p>Transaction ID: ${esc(b.transaction_id||('TXN-'+b.id))}</p><div class="qrbox"><div id="qr"></div><small>Show this QR code at the entry gate</small></div><br><br><button class="btn" onclick="window.print()">Print Receipt</button> ${b.status==='active'?`<button class="btn danger" onclick="cancelBooking(${b.id})">Cancel Booking</button>`:''}</div>`;
  if(window.QRCode) new QRCode($('#qr'), { text: bookingCode(b), width:160, height:160 });
}
async function renderVehicles(){
  if(!guard(['user','admin','security','super_admin'])) return;
  const draw=async()=>{ const vs=await loadVehicles(me.email); $('#vehicleList').innerHTML = vs.map(v=>`<tr><td>${esc(v.plate)}</td><td>${esc(v.model||'')}</td><td>${esc(v.color||'')}</td><td><button class="btn small grey" onclick="editVehicle(${v.id},'${esc(v.plate)}','${esc(v.model||'')}','${esc(v.color||'')}')">Edit</button> <button class="btn small danger" onclick="deleteVehicle(${v.id})">Remove</button></td></tr>`).join('') || '<tr><td colspan="4">No vehicles registered yet.</td></tr>'; };
  window.editVehicle=(id,plate,model,color)=>{ $('#vId').value=id; $('#vPlate').value=plate; $('#vModel').value=model; $('#vColor').value=color; window.scrollTo({top:0,behavior:'smooth'}); };
  window.deleteVehicle=async id=>{ if(!confirm('Remove this vehicle?')) return; if(sb) await sb.from('vehicles').delete().eq('id',id); draw(); };
  $('#vehicleForm').addEventListener('submit', async e=>{ e.preventDefault(); const id=$('#vId').value; const payload={ user_email:me.email, plate:$('#vPlate').value.trim().toUpperCase(), model:$('#vModel').value.trim(), color:$('#vColor').value.trim() };
    if(sb){ const r = id ? await sb.from('vehicles').update(payload).eq('id',id) : await sb.from('vehicles').insert(payload); if(r.error) return msg('vMsg',r.error.message,'err'); }
    msg('vMsg','Vehicle saved.','ok'); e.target.reset(); $('#vId').value=''; draw(); });
  draw();
}
async function renderPayments(){
  if(!guard(['user','admin','security','super_admin'])) return;
  const pays=(await loadPayments()).filter(p=>p.user_email===me.email);
  $('#payList').innerHTML = pays.map(p=>`<tr><td>${esc(p.transaction_id||'')}</td><td>${p.booking_id?('SM-'+String(p.booking_id).padStart(6,'0')):'—'}</td><td>${money(p.amount)}</td><td style="text-transform:capitalize">${esc(p.method||'')}</td><td><span class="pill ${p.status}">${esc(p.status)}</span></td><td>${new Date(p.created_at).toLocaleString()}</td><td><button class="btn small ghost" onclick="showReceipt('${esc(p.transaction_id||'')}','${p.amount}','${esc(p.method||'')}','${esc(p.status)}','${new Date(p.created_at).toLocaleString()}')">Receipt</button></td></tr>`).join('') || '<tr><td colspan="7">No payments yet.</td></tr>';
  window.showReceipt=(txn,amt,method,status,date)=>{ $('#receiptBox').innerHTML=`<h3>Payment Receipt</h3><p>Transaction ID: <b>${txn}</b></p><p>Amount: ${money(amt)} · Method: ${method} · Status: ${status}</p><p>Date: ${date}</p><p>SMART MANZIL — Smart Parking Management System</p><button class="btn" onclick="window.print()">Print</button>`; $('#receiptModal').classList.add('open'); };
}
async function renderNotifications(){
  if(!guard(['user','admin','security','super_admin'])) return;
  let list=[];
  if(sb){ const {data,error}=await sb.from('notifications').select('*').eq('user_email',me.email).order('created_at',{ascending:false}).limit(100); list = error ? [] : (data||[]).map(n=>({...n, title:n.title||'Notification', is_read:n.is_read??false})); }
  $('#notifList').innerHTML = list.map(n=>`<div class="notif ${n.is_read?'':'unread'}"><div><b>${esc(n.title)}</b><br>${esc(n.message)}<br><small>${new Date(n.created_at).toLocaleString()}</small></div>${n.is_read?'':'<button class="btn small" style="margin-left:auto" onclick="markRead('+n.id+')">Mark read</button>'}</div>`).join('') || '<div class="empty">No notifications yet.</div>';
  window.markRead=async id=>{ if(sb) try{ await sb.from('notifications').update({is_read:true}).eq('id',id); }catch(e){} renderNotifications(); };
  const all=$('#markAll'); if(all) all.onclick=async()=>{ if(sb) try{ await sb.from('notifications').update({is_read:true}).eq('user_email',me.email); }catch(e){} renderNotifications(); };
}
async function renderComplaints(){
  if(!guard(['user','admin','security','super_admin'])) return;
  const draw=async()=>{ let list=[]; if(sb){ const {data}=await sb.from('complaints').select('*').eq('user_email',me.email).order('created_at',{ascending:false}); list=data||[];
    for(const c of list){ try{ const {data:r}=await sb.from('complaint_responses').select('*').eq('complaint_id',c.id).order('created_at'); c.responses=r||[]; }catch(e){ c.responses=[]; } } }
    $('#complaintList').innerHTML = list.map(c=>`<div class="card"><h3>${esc(c.subject)}</h3><p>${esc(c.message)}</p><p>Category: ${esc(c.category||'general')} · <span class="pill ${c.status}">${String(c.status).replace('_',' ')}</span> · ${new Date(c.created_at).toLocaleDateString()}</p>${c.reply?`<p><b>Staff reply:</b> ${esc(c.reply)}</p>`:''}${(c.responses||[]).map(r=>`<p><b>Response:</b> ${esc(r.message)} <small>(${new Date(r.created_at).toLocaleString()})</small></p>`).join('')}</div>`).join('') || '<div class="empty">No complaints submitted yet.</div>'; };
  $('#complaintForm').addEventListener('submit', async e=>{ e.preventDefault();
    if(sb){ const {error}=await sb.from('complaints').insert({ user_email:me.email, subject:$('#cTitle').value.trim(), message:$('#cMsg').value.trim(), category:$('#cCat').value, status:'open' }); if(error) return msg('cMsgOut',error.message,'err'); }
    msg('cMsgOut','Complaint submitted. Our team will review it shortly.','ok'); e.target.reset(); draw(); });
  draw();
}
async function renderProfile(){
  if(!guard(['user','admin','security','super_admin'])) return;
  $('#pName').value=myProfile.full_name||''; $('#pEmail').value=me.email; $('#pPhone').value=myProfile.phone||''; $('#pRole').value=myProfile.role;
  $('#profileForm').addEventListener('submit', async e=>{ e.preventDefault();
    if(sb){ const {error}=await sb.from('profiles').update({ full_name:$('#pName').value.trim(), phone:$('#pPhone').value.trim() }).eq('id',me.id); if(error) return msg('pMsg',error.message,'err');
      await sb.auth.updateUser({ data:{ full_name:$('#pName').value.trim() } }); }
    msg('pMsg','Profile updated.','ok'); });
  const pw=$('#pwForm'); if(pw) pw.addEventListener('submit', async e=>{ e.preventDefault(); const {error}=await sb.auth.updateUser({ password:$('#pPass').value }); msg('pwMsg', error?error.message:'Password updated.', error?'err':'ok'); });
}
/* ---------- Admin ---------- */
let charts={};
function makeChart(id,type,labels,data,label){ const el=document.getElementById(id); if(!el||!window.Chart) return; if(charts[id]) charts[id].destroy(); charts[id]=new Chart(el,{type,data:{labels,datasets:[{label,data,backgroundColor:['#a3e635','#16a34a','#e23b3b','#9aa0a6','#f59e0b','#65a30d'],borderColor:'#a3e635'}]},options:{responsive:true,plugins:{legend:{display:type==='doughnut'}}}}); }
async function renderAdminDash(){
  if(!guard(['admin','super_admin'])) return;
  const [zones,slots,bookings,pays,users] = await Promise.all([loadZones(),loadSlots(),loadBookings(),loadPayments(), sb?sb.from('profiles').select('*').then(r=>r.data||[]):[]]);
  const set=(id,v)=>{const e=document.getElementById(id); if(e) e.textContent=v;};
  set('kUsers',users.length); set('kZones',zones.length); set('kSlots',slots.length);
  set('kAvail',slots.filter(s=>s.status==='available').length); set('kRes',slots.filter(s=>s.status==='reserved').length);
  set('kOcc',slots.filter(s=>s.status==='occupied').length); set('kMaint',slots.filter(s=>s.status==='maintenance').length);
  set('kBookings',bookings.length); set('kToday',bookings.filter(b=>b.date===new Date().toISOString().slice(0,10)).length);
  set('kRevenue', money(pays.filter(p=>p.status==='paid').reduce((a,p)=>a+Number(p.amount||0),0)));
  makeChart('chStatus','doughnut',['Available','Reserved','Occupied','Maintenance'],[slots.filter(s=>s.status==='available').length,slots.filter(s=>s.status==='reserved').length,slots.filter(s=>s.status==='occupied').length,slots.filter(s=>s.status==='maintenance').length],'Slots');
  const days=[...Array(7)].map((_,i)=>{ const d=new Date(); d.setDate(d.getDate()-(6-i)); return d.toISOString().slice(0,10); });
  makeChart('chRevenue','bar',days,days.map(d=>pays.filter(p=>p.status==='paid'&&String(p.created_at).slice(0,10)===d).reduce((a,p)=>a+Number(p.amount||0),0)),'Daily revenue (Rs)');
  const zoneCount=zones.map(z=>bookings.filter(b=>b.zone_name===z.name).length);
  makeChart('chZones','bar',zones.map(z=>z.name),zoneCount,'Bookings per zone');
  const hours=Array.from({length:24},(_,h)=>bookings.filter(b=>parseInt(String(b.start_time||'0').slice(0,2))===h).length);
  makeChart('chPeak','line',hours.map((_,h)=>h+':00'),hours,'Bookings by hour');
}
async function renderAdminUsers(){
  if(!guard(['admin','super_admin'])) return;
  const draw=async()=>{ const {data}=await sb.from('profiles').select('*').order('created_at',{ascending:false}); const list=data||[];
    $('#userRows').innerHTML=list.map(u=>`<tr><td>${esc(u.full_name)}</td><td>${esc(u.email)}</td><td>${esc(roleNorm(u.role))}</td><td>${u.is_active===false?'<span class="pill rejected">Inactive</span>':'<span class="pill paid">Active</span>'}</td><td><button class="btn small grey" onclick="toggleUser('${u.id}',${u.is_active===false})">${u.is_active===false?'Activate':'Deactivate'}</button> ${isSuper()?`<select onchange="setRole('${u.id}',this.value)"><option value="">Set role…</option><option>user</option><option>security</option><option>admin</option><option>super_admin</option></select>`:''}</td></tr>`).join('')||'<tr><td colspan="5">No users found.</td></tr>'; };
  window.toggleUser=async(id,activate)=>{ try{ await sb.from('profiles').update({is_active:activate}).eq('id',id); }catch(e){ alert('Could not update. Run supabase/schema-v2.sql to add the is_active column.'); } draw(); };
  window.setRole=async(id,role)=>{ if(!role) return; await sb.from('profiles').update({role}).eq('id',id); draw(); };
  const sf=$('#staffForm'); if(sf) sf.addEventListener('submit', async e=>{ e.preventDefault();
    const {data,error}=await sb.auth.signUp({ email:$('#sfEmail').value.trim(), password:$('#sfPass').value, options:{data:{full_name:$('#sfName').value.trim(), role:$('#sfRole').value}} });
    if(error) return msg('sfMsg',error.message,'err');
    if(data.user) try{ await sb.from('profiles').insert({ id:data.user.id, full_name:$('#sfName').value.trim(), email:$('#sfEmail').value.trim(), role:$('#sfRole').value }); }catch(err){}
    msg('sfMsg','Staff account created.','ok'); draw(); });
  draw();
}
async function renderAdminZones(){
  if(!guard(['admin','super_admin'])) return;
  const draw=async()=>{ const zones=await loadZones(); const slots=await loadSlots();
    $('#zoneRows').innerHTML=zones.map(z=>`<tr><td>${esc(z.name)}</td><td>${esc(z.location||'')}</td><td>${money(z.hourly_rate)}</td><td>${slots.filter(s=>s.zone_name===z.name).length}</td><td><button class="btn small grey" onclick="editZone(${z.id},'${esc(z.name)}','${esc(z.location||'')}',${z.hourly_rate})">Edit</button> <button class="btn small danger" onclick="delZone(${z.id})">Delete</button></td></tr>`).join('')||'<tr><td colspan="5">No zones yet.</td></tr>'; };
  window.editZone=(id,name,loc,rate)=>{ $('#zId').value=id; $('#zName').value=name; $('#zLoc').value=loc; $('#zRate').value=rate; };
  window.delZone=async id=>{ if(!confirm('Delete this zone and its slots?')) return; await sb.from('zones').delete().eq('id',id); draw(); };
  $('#zoneForm').addEventListener('submit', async e=>{ e.preventDefault(); const id=$('#zId').value; const payload={ name:$('#zName').value.trim(), location:$('#zLoc').value.trim(), hourly_rate:+$('#zRate').value };
    if(id){ await sb.from('zones').update(payload).eq('id',id); } else { const {data,error}=await sb.from('zones').insert(payload).select().single(); if(error) return msg('zMsg',error.message,'err');
      const count=+($('#zCount').value||0); if(data&&count>0){ const rows=Array.from({length:count},(_,i)=>({ zone_id:data.id, code:`${payload.name}-${String(i+1).padStart(2,'0')}`, status:'available' })); await sb.from('slots').insert(rows); } }
    msg('zMsg','Zone saved.','ok'); e.target.reset(); $('#zId').value=''; draw(); });
  draw();
}
async function renderAdminSlots(){
  if(!guard(['admin','super_admin'])) return;
  const zones=await loadZones(); const zs=$('#sZone'); if(zs) zs.innerHTML=zones.map(z=>`<option value="${z.id}">${esc(z.name)}</option>`).join('');
  const draw=async()=>{ const slots=await loadSlots(); $('#slotRows').innerHTML=slots.map(s=>`<tr><td>${esc(s.code)}</td><td>${esc(s.zone_name)}</td><td>${esc(s.vehicle_type||'car')}</td><td><span class="pill ${s.status}">${s.status}</span></td><td>${money(s.fee||s.hourly_rate)}</td><td><select onchange="setSlotStatus(${s.id},this.value)"><option value="">Change status…</option><option>available</option><option>reserved</option><option>occupied</option><option>maintenance</option></select> <button class="btn small danger" onclick="delSlot(${s.id})">Delete</button></td></tr>`).join(''); };
  window.setSlotStatus=async(id,status)=>{ if(!status) return; const {error}=await sb.from('slots').update({status}).eq('id',id); if(error) alert('Status update failed: '+error.message+' (maintenance status needs schema-v2)'); draw(); };
  window.delSlot=async id=>{ if(!confirm('Delete this slot?')) return; await sb.from('slots').delete().eq('id',id); draw(); };
  $('#slotForm').addEventListener('submit', async e=>{ e.preventDefault(); const payload={ zone_id:+$('#sZone').value, code:$('#sCode').value.trim(), status:$('#sStatus').value, vehicle_type:$('#sType').value };
    try{ payload.fee=+$('#sFee').value||null; payload.description=$('#sDesc').value.trim(); }catch(err){}
    const {error}=await sb.from('slots').insert(payload); if(error){ const r=await sb.from('slots').insert({ zone_id:payload.zone_id, code:payload.code, status:payload.status==='maintenance'?'available':payload.status }); if(r.error) return msg('sMsg',r.error.message,'err'); }
    msg('sMsg','Slot added.','ok'); e.target.reset(); draw(); });
  draw();
}
async function renderAdminBookings(){
  if(!guard(['admin','super_admin'])) return;
  const bookings=await loadBookings();
  $('#bookingRows').innerHTML=bookings.map(b=>`<tr><td>${bookingCode(b)}</td><td>${esc(b.user_email)}</td><td>${esc(b.slot_code)}</td><td>${esc(b.vehicle_plate)}</td><td>${b.date} ${esc(b.start_time||'')}</td><td>${money(b.amount)}</td><td><span class="pill ${b.status}">${b.status}</span></td><td>${b.status==='active'?`<button class="btn small danger" onclick="cancelBookingAdmin(${b.id})">Cancel</button>`:''}</td></tr>`).join('')||'<tr><td colspan="8">No bookings.</td></tr>';
  window.cancelBookingAdmin=async id=>{ if(!confirm('Cancel this booking?')) return; await sb.from('bookings').update({status:'cancelled'}).eq('id',id); location.reload(); };
  const vs=await loadVehicles(); const vr=$('#vehicleRows'); if(vr) vr.innerHTML=vs.map(v=>`<tr><td>${esc(v.plate)}</td><td>${esc(v.user_email)}</td><td>${esc(v.model||'')}</td><td>${esc(v.color||'')}</td></tr>`).join('')||'<tr><td colspan="4">No vehicles.</td></tr>';
  const pays=await loadPayments(); const pr=$('#payRows'); if(pr) pr.innerHTML=pays.map(p=>`<tr><td>${esc(p.transaction_id||'')}</td><td>${esc(p.user_email||'')}</td><td>${money(p.amount)}</td><td>${esc(p.method||'')}</td><td><span class="pill ${p.status}">${esc(p.status)}</span></td><td>${new Date(p.created_at).toLocaleString()}</td><td><select onchange="setPayStatus('${p.id}',this.value)"><option value="">Set status…</option><option>pending</option><option>paid</option><option>failed</option><option>refunded</option></select></td></tr>`).join('')||'<tr><td colspan="7">No payments.</td></tr>';
  window.setPayStatus=async(id,status)=>{ if(!status) return; try{ await sb.from('payments').update({status}).eq('id',isNaN(+id)?id:+id); }catch(e){} location.reload(); };
}
async function renderAdminGate(){
  if(!guard(['admin','super_admin'])) return;
  let rows=[]; try{ const {data,error}=await sb.from('entry_exit_records').select('*').order('created_at',{ascending:false}).limit(200); if(!error) rows=data||[]; }catch(e){}
  if(!rows.length){ try{ const {data}=await sb.from('gate_logs').select('*').order('created_at',{ascending:false}).limit(200); rows=(data||[]).map(g=>({ vehicle_plate:g.vehicle_plate, booking_id:g.booking_id, action:g.action, verified_by:g.verified_by, created_at:g.created_at })); }catch(e){} }
  $('#gateRows').innerHTML=rows.map(r=>`<tr><td>${esc(r.vehicle_plate)}</td><td>${r.booking_id?('SM-'+String(r.booking_id).padStart(6,'0')):'—'}</td><td style="text-transform:capitalize">${esc(r.action)}</td><td>${esc(r.verified_by||'')}</td><td>${new Date(r.created_at).toLocaleString()}</td></tr>`).join('')||'<tr><td colspan="5">No entry/exit records yet.</td></tr>';
}
async function renderAdminReports(){
  if(!guard(['admin','super_admin'])) return;
  const gen=async()=>{ const from=$('#rFrom').value, to=$('#rTo').value; let bookings=await loadBookings(); let pays=await loadPayments();
    if(from) bookings=bookings.filter(b=>b.date>=from), pays=pays.filter(p=>String(p.created_at).slice(0,10)>=from);
    if(to) bookings=bookings.filter(b=>b.date<=to), pays=pays.filter(p=>String(p.created_at).slice(0,10)<=to);
    const rev=pays.filter(p=>p.status==='paid').reduce((a,p)=>a+Number(p.amount||0),0);
    $('#reportBox').innerHTML=`<div class="kpis"><div class="kpi"><small>Total Bookings</small><b>${bookings.length}</b></div><div class="kpi"><small>Cancelled</small><b>${bookings.filter(b=>b.status==='cancelled').length}</b></div><div class="kpi"><small>Total Revenue</small><b>${money(rev)}</b></div><div class="kpi"><small>Payments</small><b>${pays.length}</b></div></div>`;
    window._reportRows=bookings; };
  $('#genReport').onclick=gen; gen();
  $('#csvBtn').onclick=()=>{ const rows=window._reportRows||[]; const csv=['Booking ID,User,Slot,Vehicle,Date,Start,Hours,Amount,Payment,Status',...rows.map(b=>[bookingCode(b),b.user_email,b.slot_code,b.vehicle_plate,b.date,b.start_time,b.hours,b.amount,b.payment_method,b.status].join(','))].join('\n');
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download='smart-manzil-report.csv'; a.click(); };
}
async function renderAdminComplaints(){
  if(!guard(['admin','super_admin'])) return;
  const draw=async()=>{ const {data}=await sb.from('complaints').select('*').order('created_at',{ascending:false}); const list=data||[];
    $('#compRows').innerHTML=list.map(c=>`<div class="card"><h3>${esc(c.subject)}</h3><p>${esc(c.message)}</p><p>From: ${esc(c.user_email)} · Category: ${esc(c.category||'general')} · <span class="pill ${c.status}">${String(c.status).replace('_',' ')}</span></p><label>Response<textarea id="resp-${c.id}" rows="2">${esc(c.reply||'')}</textarea></label><label>Status<select id="st-${c.id}"><option ${c.status==='open'?'selected':''}>open</option><option value="in_progress" ${c.status==='in_progress'?'selected':''}>in_progress</option><option ${c.status==='resolved'?'selected':''}>resolved</option><option ${c.status==='rejected'?'selected':''}>rejected</option></select></label><button class="btn small" onclick="replyComplaint(${c.id})">Save Response</button></div>`).join('')||'<div class="empty">No complaints.</div>'; };
  window.replyComplaint=async id=>{ const message=$(`#resp-${id}`).value.trim(), status=$(`#st-${id}`).value;
    await sb.from('complaints').update({ reply:message, status }).eq('id',id);
    try{ await sb.from('complaint_responses').insert({ complaint_id:id, responder_email:me.email, message }); }catch(e){}
    const {data:c}=await sb.from('complaints').select('*').eq('id',id).single(); if(c) await notifyUser(c.user_email,'Complaint update',`Your complaint "${c.subject}" is now ${status.replace('_',' ')}.`,'complaint');
    draw(); };
  draw();
}
async function renderAdminNotifications(){
  if(!guard(['admin','super_admin'])) return;
  $('#annForm').addEventListener('submit', async e=>{ e.preventDefault(); const title=$('#aTitle').value.trim(), message=$('#aMsg').value.trim();
    const {data:users}=await sb.from('profiles').select('email'); let ok=0;
    for(const u of (users||[])){ try{ const r=await sb.from('notifications').insert({ user_email:u.email, title, message, type:'announcement', is_read:false }); if(!r.error) ok++; }catch(err){ try{ await sb.from('notifications').insert({ user_email:u.email, message:`${title}: ${message}` }); ok++; }catch(_){}} }
    msg('aMsgOut',`Announcement sent to ${ok} user(s).`,'ok'); e.target.reset(); });
  const setForm=$('#settingsForm'); if(setForm){ const saved=store.get('settings',{siteName:'SMART MANZIL', supportEmail:'', maintenanceMode:false});
    $('#setName').value=saved.siteName; $('#setSupport').value=saved.supportEmail||''; $('#setMaint').checked=!!saved.maintenanceMode;
    setForm.addEventListener('submit', e=>{ e.preventDefault(); store.set('settings',{ siteName:$('#setName').value, supportEmail:$('#setSupport').value, maintenanceMode:$('#setMaint').checked }); msg('setMsg','Settings saved locally for this demo deployment. In production these are stored in the system settings table (see schema-v2).','ok'); }); }
}
/* ---------- Security ---------- */
async function findBooking(query){
  const bookings=await loadBookings(); query=String(query||'').trim().toLowerCase(); if(!query) return null;
  return bookings.find(b=>bookingCode(b).toLowerCase()===query || String(b.id)===query || b.vehicle_plate.toLowerCase()===query) || null;
}
function bookingSummary(b){ return b?`<div class="card"><h3>${bookingCode(b)} · ${esc(b.slot_code)}</h3><p>Vehicle: <b>${esc(b.vehicle_plate)}</b> · Zone: ${esc(b.zone_name||'')}</p><p>${b.date} at ${esc(b.start_time||'')} · ${b.hours}h · <span class="pill ${b.status}">${b.status}</span></p></div>`:'<div class="empty">No matching booking found.</div>'; }
async function gateAction(action){
  const b=await findBooking($('#vQuery').value); const out=$('#verifyResult'); if(out) out.innerHTML=bookingSummary(b); if(!b) return;
  if(action==='entry'){ if(b.status!=='active'){ msg('gateMsg','Booking is not active, entry cannot be confirmed.','err'); return; }
    if(sb){ try{ await sb.from('entry_exit_records').insert({ booking_id:b.id, vehicle_plate:b.vehicle_plate, action:'entry', verified_by:me.email }); }catch(e){ try{ await sb.from('gate_logs').insert({ booking_id:b.id, vehicle_plate:b.vehicle_plate, action:'entry', verified_by:me.email }); }catch(_){}}
      await sb.from('slots').update({ status:'occupied' }).eq('code',b.slot_code); }
    await notifyUser(b.user_email,'Vehicle entry recorded',`Your vehicle ${b.vehicle_plate} has entered slot ${b.slot_code}.`,'gate'); msg('gateMsg','Entry confirmed. Slot marked as Occupied.','ok'); }
  if(action==='exit'){ if(sb){ try{ await sb.from('entry_exit_records').insert({ booking_id:b.id, vehicle_plate:b.vehicle_plate, action:'exit', verified_by:me.email }); }catch(e){ try{ await sb.from('gate_logs').insert({ booking_id:b.id, vehicle_plate:b.vehicle_plate, action:'exit', verified_by:me.email }); }catch(_){}}
      await sb.from('bookings').update({ status:'completed' }).eq('id',b.id);
      const others=(await loadBookings()).some(x=>x.slot_code===b.slot_code&&x.status==='active'&&x.id!==b.id);
      await sb.from('slots').update({ status: others?'reserved':'available' }).eq('code',b.slot_code); }
    await notifyUser(b.user_email,'Vehicle exit recorded',`Your vehicle ${b.vehicle_plate} has exited. Thank you for using Smart Manzil.`,'gate'); msg('gateMsg','Exit confirmed. Booking completed and slot released.','ok'); }
}
async function renderSecurity(){
  if(!guard(['security','admin','super_admin'])) return;
  const slots=await loadSlots(); const set=(id,v)=>{const e=document.getElementById(id); if(e) e.textContent=v;};
  set('kOcc',slots.filter(s=>s.status==='occupied').length); set('kAvail',slots.filter(s=>s.status==='available').length); set('kRes',slots.filter(s=>s.status==='reserved').length); set('kTotal',slots.length);
  const grid=$('#statusGrid'); if(grid) grid.innerHTML=slots.map(s=>`<div class="slot ${s.status}">${esc(s.code)}<small>${s.status}</small></div>`).join('');
  const bookings=await loadBookings(); const br=$('#secBookingRows'); if(br) br.innerHTML=bookings.map(b=>`<tr><td>${bookingCode(b)}</td><td>${esc(b.vehicle_plate)}</td><td>${esc(b.slot_code)}</td><td>${b.date}</td><td><span class="pill ${b.status}">${b.status}</span></td></tr>`).join('');
  const vs=await loadVehicles(); const vr=$('#secVehicleRows'); if(vr) vr.innerHTML=vs.map(v=>`<tr><td>${esc(v.plate)}</td><td>${esc(v.model||'')}</td><td>${esc(v.color||'')}</td><td>${esc(v.user_email)}</td></tr>`).join('');
  const verifyBtn=$('#verifyBtn'); if(verifyBtn) verifyBtn.onclick=async()=>{ const b=await findBooking($('#vQuery').value); $('#verifyResult').innerHTML=bookingSummary(b); };
  const entryBtn=$('#entryBtn'); if(entryBtn) entryBtn.onclick=()=>gateAction('entry');
  const exitBtn=$('#exitBtn'); if(exitBtn) exitBtn.onclick=()=>gateAction('exit');
  const inc=$('#incidentForm'); if(inc) inc.addEventListener('submit', async e=>{ e.preventDefault();
    if(sb) await sb.from('complaints').insert({ user_email:me.email, subject:'Incident: '+$('#iTitle').value.trim(), message:$('#iMsg').value.trim(), category:'incident', status:'open' });
    msg('iMsgOut','Incident reported to the administration team.','ok'); e.target.reset(); });
}
/* ---------- Boot ---------- */
(async function(){
  ensureAuthModal();
  await initAuth(); initAuthForms(); maybeOpenAuthFromQuery();
  const map={ home:renderHomeStats, locations:renderHomeStats, slots:renderSlotsPage, dashboard:renderUserDash, book:renderBook,
    mybookings:renderMyBookings, history:renderMyBookings, details:renderBookingDetails, vehicles:renderVehicles, payments:renderPayments,
    notifications:renderNotifications, complaints:renderComplaints, profile:renderProfile,
    admin:renderAdminDash, adminUsers:renderAdminUsers, adminStaff:renderAdminUsers, adminZones:renderAdminZones, adminSlots:renderAdminSlots,
    adminBookings:renderAdminBookings, adminVehicles:renderAdminBookings, adminPayments:renderAdminBookings, adminGate:renderAdminGate,
    adminReports:renderAdminReports, adminComplaints:renderAdminComplaints, adminNotifications:renderAdminNotifications, adminSettings:renderAdminNotifications,
    security:renderSecurity, secVerify:renderSecurity, secEntry:renderSecurity, secExit:renderSecurity, secStatus:renderSecurity, secBookings:renderSecurity, secVehicles:renderSecurity, secIncident:renderSecurity };
  if(map[PAGE]){ try{ await map[PAGE](); }catch(e){ console.error(e); } }
  $$('.burger').forEach(b=>b.onclick=()=>document.querySelector('.nav nav')?.classList.toggle('open'));
})();
