// SMART MANZIL v3 — every feature on its own page. Entry gate: login first (Supabase Auth).
const cfg = window.SMART_MANZIL_CONFIG || {};
const hasSb = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
const sb = hasSb ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
const $ = s => document.querySelector(s);
const on = (s,ev,fn)=>{ const el=$(s); if(el) el.addEventListener(ev,fn); };
const store = { get(k,d){ try{return JSON.parse(localStorage.getItem('sm_'+k)) ?? d}catch(e){return d} }, set(k,v){ localStorage.setItem('sm_'+k, JSON.stringify(v)) } };
const PAGE = location.pathname.split('/').pop() || 'index.html';
const PUBLIC_PAGES = ['login.html','admin.html','security.html'];

let user = store.get('user', null);
let zones = store.get('zones', [
  {name:'Zone A', location:'Main Gate — COMSATS Sahiwal', hourly_rate:50},
  {name:'Zone B', location:'Library Block', hourly_rate:40},
  {name:'Zone C', location:'Hostel & Sports Complex', hourly_rate:30}]);
let slots = store.get('slots', null);
if(!slots){ slots=[]; zones.forEach(z=>{ for(let i=1;i<=12;i++){ slots.push({code:`${z.name}-${String(i).padStart(2,'0')}`, zone_name:z.name, status: (i===3||i===7)?'reserved':(i===5?'occupied':'available')}); }}); store.set('slots',slots); }
let bookings = store.get('bookings', []), notifs = store.get('notifs', []), gateLogs = store.get('gate_logs', []), complaints = store.get('complaints', []), users = store.get('users', []);
function save(){ store.set('slots',slots); store.set('bookings',bookings); store.set('notifs',notifs); store.set('gate_logs',gateLogs); store.set('complaints',complaints); store.set('users',users); store.set('zones',zones); store.set('user',user); }
function notify(msg){ notifs.unshift({message:msg, at:new Date().toLocaleString()}); if(sb){ try{ sb.from('notifications').insert({user_email:user?.email||null, message:msg}); }catch(e){} } save(); render(); }

async function syncSession(){
  if(!sb) return;
  try{ const { data } = await sb.auth.getSession();
    if(data?.session){ const u=data.session.user; user={id:u.id, email:u.email, name:u.user_metadata?.full_name||u.email, role:u.user_metadata?.role||'driver'}; save(); }
  }catch(e){}
}
async function loadFromSupabase(){
  if(!sb) return;
  try{
    const [z,s,b,p] = await Promise.all([ sb.from('zones').select('*').order('name'), sb.from('slots').select('*, zones(name)').order('code'), sb.from('bookings').select('*').order('created_at',{ascending:false}).limit(50), sb.from('profiles').select('*').limit(50) ]);
    if(z.data?.length) zones = z.data;
    if(s.data?.length) slots = s.data.map(x=>({code:x.code, zone_name:x.zones?.name||'', status:x.status}));
    if(b.data) bookings = b.data;
    if(p.data?.length) users = p.data.map(x=>({name:x.full_name, email:x.email, role:x.role}));
    save();
  }catch(e){ console.warn('Supabase load failed, using local data', e); }
}
function isAdmin(){ return user && (user.role==='admin' || user.email==='admin@smartmanzil.com'); }
function isSecurity(){ return user && (user.role==='security' || user.email==='security@smartmanzil.com'); }

function render(){
  const badge=$('#dbBadge'); if(badge) badge.textContent = sb ? 'Supabase: Connected' : 'Demo Mode';
  const foot=$('#footDb'); if(foot) foot.textContent = sb ? 'Data: Supabase (live) · Accounts: Supabase Auth' : 'Data: Demo (local)';
  const ub=$('#userBtn'); if(ub) ub.textContent = user ? `${user.name} (${user.role})` : 'Guest';
  const lb=$('#logoutBtn'); if(lb) lb.hidden = !user;
  const avail = slots.filter(s=>s.status==='available').length;
  if($('#statAvail')) $('#statAvail').textContent = avail;
  if($('#statTotal')) $('#statTotal').textContent = slots.length;
  const zf=$('#zoneFilter');
  if(zf && zf.options.length<=1){ zones.forEach(z=>{ const o=document.createElement('option'); o.value=z.name; o.textContent=z.name; zf.appendChild(o); }); }
  if($('#zoneCards')) $('#zoneCards').innerHTML = zones.map(z=>{ const zs=slots.filter(s=>s.zone_name===z.name); return `<div class="card"><h3>${z.name}</h3><p>${z.location||''}</p><p>Rs ${z.hourly_rate}/hour · ${zs.filter(s=>s.status==='available').length}/${zs.length} free</p></div>` }).join('');
  if($('#slotGrid')){ const q=($('#slotSearch')?.value||'').toLowerCase(), zone=zf?.value||'';
    $('#slotGrid').innerHTML = slots.filter(s=>(!zone||s.zone_name===zone)&&(!q||s.code.toLowerCase().includes(q))).map(s=>`<div class="slot ${s.status}">${s.code}<small>${s.status}</small></div>`).join('') || '<p>No slots match.</p>'; }
  if($('#bSlot')) $('#bSlot').innerHTML = slots.filter(s=>s.status==='available').map(s=>`<option>${s.code}</option>`).join('');
  if($('#myBookings')){ const mine = user ? bookings.filter(b=>b.user_email===user.email) : [];
    $('#myBookings').innerHTML = mine.length ? mine.map(b=>`<div class="card"><h3>${b.slot_code} — ${b.status}</h3><p>${b.date} · ${b.start_time} · ${b.hours}h · ${b.vehicle_plate}</p><p>Rs ${b.amount} · ${b.payment_method} · ${b.payment_status}</p>${b.status==='active'?`<button class="btn small" onclick="cancelBooking(${b.id})">Cancel Booking</button>`:''}</div>`).join('') : '<p>Abhi koi booking nahi — <a href="book.html" style="color:var(--amber)">pehli booking karo</a>.</p>'; }
  if($('#notifs')) $('#notifs').innerHTML = notifs.slice(0,8).map(n=>`<div>${n.message}<br><small>${n.at||''}</small></div>`).join('') || '<div>No notifications yet.</div>';
  if($('#gateLogs')) $('#gateLogs').innerHTML = gateLogs.slice(0,8).map(g=>`<div>${g.action.toUpperCase()} — ${g.vehicle_plate} · ${g.result} · ${g.at}</div>`).join('') || '<div>No gate activity yet.</div>';
  if($('#complaintList')) $('#complaintList').innerHTML = complaints.map(c=>`<div><strong>${c.subject}</strong> — ${c.status}<br>${c.message}</div>`).join('') || '<div>No complaints yet.</div>';
  if($('#userList')) $('#userList').innerHTML = users.length ? users.map(u=>`<div>${u.name} — ${u.email} (${u.role})</div>`).join('') : 'No registered users yet.';
  if($('#allBookings')) $('#allBookings').innerHTML = bookings.length ? bookings.slice(0,10).map(b=>`<div>${b.slot_code} — ${b.user_email} · ${b.status} · Rs ${b.amount}</div>`).join('') : 'No bookings yet.';
  const ap=$('#adminPanel'); if(ap) ap.hidden = !isAdmin();
  const gp=$('#gatePanel'); if(gp) gp.hidden = !isSecurity();
}
window.cancelBooking = async id => {
  const b = bookings.find(x=>x.id===id); if(!b) return;
  b.status='cancelled'; const s=slots.find(x=>x.code===b.slot_code); if(s) s.status='available';
  if(sb){ try{ await sb.from('bookings').update({status:'cancelled'}).eq('id',id); await sb.from('slots').update({status:'available'}).eq('code',b.slot_code); }catch(e){} }
  notify(`Booking cancelled: ${b.slot_code} is available again.`); save(); render();
};

// LOGIN PAGE — tabs
on('#tabSignup','click', ()=>{ $('#signupForm').hidden=false; $('#loginForm').hidden=true; });
on('#tabLogin','click', ()=>{ $('#signupForm').hidden=true; $('#loginForm').hidden=false; });
// SIGN UP — real Supabase Auth account creation (open for everyone)
on('#signupForm','submit', async e=>{ e.preventDefault();
  const name=$('#suName').value.trim(), email=$('#suEmail').value.trim(), pw=$('#suPass').value;
  if(sb){
    const { data, error } = await sb.auth.signUp({ email, password: pw, options:{ data:{ full_name:name, role:'driver' } } });
    if(error){ $('#suMsg').textContent = 'Error: ' + error.message; return; }
    if(data.user){ try{ await sb.from('profiles').insert({id:data.user.id, full_name:name, email, role:'driver'}); }catch(err){}
      if($('#suPlate').value){ try{ await sb.from('vehicles').insert({user_email:email, plate:$('#suPlate').value.trim(), model:$('#suModel').value.trim()}); }catch(err){} } }
    if(data.session){ user={id:data.user.id, name, email, role:'driver'}; save(); $('#suMsg').textContent='Account ban gaya! Website mein ja rahe hain…'; setTimeout(()=>location.href='index.html', 800); }
    else { $('#suMsg').textContent='Account ban gaya hai — email confirmation ke baad Login tab se login karo.'; }
  } else {
    user={name, email, role:'driver'}; if(!users.find(u=>u.email===email)) users.push(user); save(); location.href='index.html';
  }
});
// LOGIN — Supabase Auth
on('#loginForm','submit', async e=>{ e.preventDefault();
  const email=$('#liEmail').value.trim(), pw=$('#liPass').value;
  if(sb){
    const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
    if(error){ $('#liMsg').textContent='Login nahi hua: ' + error.message; return; }
    const u=data.user; user={id:u.id, email:u.email, name:u.user_metadata?.full_name||u.email, role:u.user_metadata?.role||'driver'}; save();
    $('#liMsg').textContent='Login ho gaya! Andar ja rahe hain…'; setTimeout(()=>location.href='index.html', 600);
  } else { user={name:email, email, role:'driver'}; save(); location.href='index.html'; }
});
// ADMIN LOGIN — separate page, admin account only
on('#adminLoginForm','submit', async e=>{ e.preventDefault();
  const email=$('#aEmail').value.trim(), pw=$('#aPass').value;
  if(sb){
    const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
    if(error){ $('#adminLoginMsg').textContent='Login nahi hua: ' + error.message; return; }
    const u=data.user; const role=u.user_metadata?.role;
    if(!(email==='admin@smartmanzil.com' || role==='admin')){ await sb.auth.signOut(); user=null; save(); $('#adminLoginMsg').textContent='Ye admin account nahi hai — admin page sirf admin ke liye hai.'; render(); return; }
    user={id:u.id, email, name:'Admin', role:'admin'}; save(); await loadFromSupabase(); render(); $('#adminLoginMsg').textContent='Admin login successful — panel khul gaya hai.';
  }
});
// SECURITY LOGIN — separate page, security account only
on('#secLoginForm','submit', async e=>{ e.preventDefault();
  const email=$('#sEmail').value.trim(), pw=$('#sPass').value;
  if(sb){
    const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
    if(error){ $('#secLoginMsg').textContent='Login nahi hua: ' + error.message; return; }
    const u=data.user; const role=u.user_metadata?.role;
    if(!(email==='security@smartmanzil.com' || role==='security')){ await sb.auth.signOut(); user=null; save(); $('#secLoginMsg').textContent='Ye security account nahi hai.'; render(); return; }
    user={id:u.id, email, name:'Security', role:'security'}; save(); render(); $('#secLoginMsg').textContent='Security login successful — gate khul gaya hai.';
  }
});
on('#logoutBtn','click', async ()=>{ if(sb){ try{ await sb.auth.signOut(); }catch(e){} } user=null; save(); location.href='index.html'; });

// BOOKING
on('#bookForm','submit', async e=>{ e.preventDefault();
  if(!user){ openAuth(); $('#bookMsg').textContent='Pehle upar wale Login / Sign Up button se login karo — popup khul gaya hai.'; return; }
  const code=$('#bSlot').value, slot=slots.find(s=>s.code===code); if(!slot){ $('#bookMsg').textContent='No available slot selected.'; return; }
  const zone=zones.find(z=>z.name===slot.zone_name); const hours=+$('#bHours').value; const amount=(zone?.hourly_rate||50)*hours;
  const b={id:Date.now(), user_email:user.email, vehicle_plate:$('#bPlate').value.trim().toUpperCase(), slot_code:code, zone_name:slot.zone_name, date:$('#bDate').value, start_time:$('#bTime').value, hours, amount, payment_method:$('#bPay').value, payment_status:'paid', status:'active'};
  bookings.unshift(b); slot.status='reserved';
  if(sb){ try{ const r=await sb.from('bookings').insert({user_email:b.user_email, vehicle_plate:b.vehicle_plate, slot_code:code, zone_name:b.zone_name, date:b.date, start_time:b.start_time, hours, amount, payment_method:b.payment_method}).select().single(); if(r.data) b.id=r.data.id; await sb.from('slots').update({status:'reserved'}).eq('code',code); }catch(err){} }
  $('#bookMsg').textContent=`Booked! ${code} for Rs ${amount} (${b.payment_method}). Confirmation sent.`;
  notify(`Booking confirmed: ${code} on ${b.date} at ${b.start_time} — Rs ${amount} paid via ${b.payment_method}.`); save(); render();
});
// GATE
on('#gateForm','submit', async e=>{ e.preventDefault();
  const plate=$('#gPlate').value.trim().toUpperCase(), action=$('#gAction').value;
  const b=bookings.find(x=>x.vehicle_plate===plate && x.status==='active');
  let result;
  if(action==='entry'){ result = b ? `Verified — booking ${b.slot_code} matches. Entry allowed.` : 'No active booking found for this vehicle.'; if(b){ const s=slots.find(x=>x.code===b.slot_code); if(s) s.status='occupied'; } }
  else { result = b ? `Exit confirmed — ${b.slot_code} released.` : 'Exit recorded (no active booking).'; if(b){ b.status='completed'; const s=slots.find(x=>x.code===b.slot_code); if(s) s.status='available'; } }
  gateLogs.unshift({vehicle_plate:plate, action, result, at:new Date().toLocaleString()});
  if(sb){ try{ await sb.from('gate_logs').insert({vehicle_plate:plate, booking_id:b?.id||null, action, verified_by:user?.email||'security'}); }catch(err){} }
  $('#gateMsg').textContent=result; save(); render();
});
// ADMIN ZONES
on('#zoneForm','submit', async e=>{ e.preventDefault();
  if(!isAdmin()){ $('#zoneMsg').textContent='Pehle admin login karo.'; return; }
  const name=$('#zName').value.trim(); if(zones.find(z=>z.name===name)){ $('#zoneMsg').textContent='Zone already exists.'; return; }
  const z={name, location:$('#zLoc').value.trim(), hourly_rate:+$('#zRate').value}; zones.push(z);
  for(let i=1;i<=+$('#zCount').value;i++) slots.push({code:`${name}-${String(i).padStart(2,'0')}`, zone_name:name, status:'available'});
  if(sb){ try{ const r=await sb.from('zones').insert({name, location:z.location, hourly_rate:z.hourly_rate}).select().single(); if(r.data){ const rows=slots.filter(s=>s.zone_name===name).map(s=>({zone_id:r.data.id, code:s.code, status:'available'})); await sb.from('slots').insert(rows); } }catch(err){} }
  $('#zoneMsg').textContent=`Zone ${name} added.`; save(); render();
});
on('#helpForm','submit', async e=>{ e.preventDefault();
  const c={subject:$('#hSubject').value.trim(), message:$('#hMsg').value.trim(), status:'open', user_email:user?.email||'guest'};
  complaints.unshift(c); if(sb){ try{ await sb.from('complaints').insert(c); }catch(err){} }
  $('#helpMsg').textContent='Complaint sent — staff will follow up until resolved.'; save(); render();
});
on('#genReport','click', ()=>{ const paid=bookings.filter(b=>b.payment_status==='paid'&&b.status!=='cancelled'); const rb=$('#reportBox'); if(rb) rb.textContent=`Bookings: ${bookings.length} · Active: ${bookings.filter(b=>b.status==='active').length} · Revenue: Rs ${paid.reduce((a,b)=>a+b.amount,0)} · Occupancy: ${slots.filter(s=>s.status!=='available').length}/${slots.length} slots`; });
on('#refreshSlots','click', async ()=>{ await loadFromSupabase(); render(); });
on('#slotSearch','input', render); on('#zoneFilter','change', render);
if($('#bDate')) $('#bDate').value = new Date().toISOString().slice(0,10);
(async()=>{ await syncSession(); await loadFromSupabase(); render(); })();

// ===== AUTH POPUP (navbar Login / Sign Up button -> modal) =====
function buildAuth(){
  const navRight = document.querySelector('.nav-right');
  if(navRight && !$('#authOpenBtn')){
    const b=document.createElement('button'); b.className='btn small'; b.id='authOpenBtn'; b.textContent='Login / Sign Up';
    b.addEventListener('click', openAuth); navRight.appendChild(b);
  }
  if($('#authModal')) return;
  const m=document.createElement('div'); m.id='authModal'; m.className='modal-back'; m.hidden=true;
  m.innerHTML=`<div class="modal-card" role="dialog" aria-modal="true" aria-label="Login or Sign Up">
    <button class="modal-x" id="authClose" aria-label="Close">×</button>
    <div class="logo" style="margin-bottom:6px">SMART<span>MANZIL</span></div>
    <div class="tabs"><button class="btn small" id="mTabSignup" type="button">Sign Up</button><button class="btn small ghost" id="mTabLogin" type="button">Login</button></div>
    <form id="mSignupForm">
      <label>Full name<input required id="mSuName" placeholder="Kashif Ali"></label>
      <label>Email<input required type="email" id="mSuEmail" placeholder="you@example.com"></label>
      <label>Password<input required type="password" id="mSuPass" placeholder="Kam az kam 6 characters"></label>
      <label>Vehicle plate (optional)<input id="mSuPlate" placeholder="LEA-1234"></label>
      <button class="btn big" type="submit">Create My Account</button>
      <p class="msg" id="mSuMsg" role="status"></p>
    </form>
    <form id="mLoginForm" hidden>
      <label>Email<input required type="email" id="mLiEmail" placeholder="you@example.com"></label>
      <label>Password<input required type="password" id="mLiPass" placeholder="••••••••"></label>
      <button class="btn big" type="submit">Login</button>
      <p class="msg" id="mLiMsg" role="status"></p>
    </form>
    <p class="hint">Ye sirf users ke liye hai. Admin aur Security ke login un ke alag pages par hain (neeche footer mein).</p>
  </div>`;
  document.body.appendChild(m);
  $('#authClose').addEventListener('click', closeAuth);
  m.addEventListener('click', e=>{ if(e.target===m) closeAuth(); });
  $('#mTabSignup').addEventListener('click', ()=>{ $('#mSignupForm').hidden=false; $('#mLoginForm').hidden=true; });
  $('#mTabLogin').addEventListener('click', ()=>{ $('#mSignupForm').hidden=true; $('#mLoginForm').hidden=false; });
  $('#mSignupForm').addEventListener('submit', async e=>{ e.preventDefault();
    const name=$('#mSuName').value.trim(), email=$('#mSuEmail').value.trim(), pw=$('#mSuPass').value;
    if(sb){
      const { data, error } = await sb.auth.signUp({ email, password: pw, options:{ data:{ full_name:name, role:'driver' } } });
      if(error){ $('#mSuMsg').textContent='Error: ' + error.message; return; }
      if(data.user){ try{ await sb.from('profiles').insert({id:data.user.id, full_name:name, email, role:'driver'}); }catch(err){}
        if($('#mSuPlate').value){ try{ await sb.from('vehicles').insert({user_email:email, plate:$('#mSuPlate').value.trim()}); }catch(err){} } }
      if(data.session){ user={id:data.user.id, name, email, role:'driver'}; save(); render(); closeAuth(); alert('Account ban gaya — welcome, ' + name + '!'); }
      else $('#mSuMsg').textContent='Account ban gaya — ab Login tab se login karo.';
    } else { user={name, email, role:'driver'}; save(); render(); closeAuth(); }
  });
  $('#mLoginForm').addEventListener('submit', async e=>{ e.preventDefault();
    const email=$('#mLiEmail').value.trim(), pw=$('#mLiPass').value;
    if(sb){
      const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
      if(error){ $('#mLiMsg').textContent='Login nahi hua: ' + error.message; return; }
      const u=data.user; user={id:u.id, email:u.email, name:u.user_metadata?.full_name||u.email, role:u.user_metadata?.role||'driver'}; save(); render(); closeAuth();
    } else { user={name:email, email, role:'driver'}; save(); render(); closeAuth(); }
  });
  const ub=$('#authOpenBtn'); if(ub && user) ub.textContent = user.name.split(' ')[0];
}
function openAuth(){ const m=$('#authModal'); if(m) m.hidden=false; }
function closeAuth(){ const m=$('#authModal'); if(m) m.hidden=true; }
document.addEventListener('DOMContentLoaded', buildAuth);
if(document.readyState!=='loading') buildAuth();
