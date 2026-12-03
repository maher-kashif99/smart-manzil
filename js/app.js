// SMART MANZIL app v2 — multi-page: index / login / admin / security. Supabase when configured, demo fallback otherwise.
const cfg = window.SMART_MANZIL_CONFIG || {};
const hasSb = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
const sb = hasSb ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
const $ = s => document.querySelector(s);
const on = (s,ev,fn)=>{ const el=$(s); if(el) el.addEventListener(ev,fn); };
const store = { get(k,d){ try{return JSON.parse(localStorage.getItem('sm_'+k)) ?? d}catch(e){return d} }, set(k,v){ localStorage.setItem('sm_'+k, JSON.stringify(v)) } };

let user = store.get('user', null);
let adminAuthed = store.get('adminAuthed', false), secAuthed = store.get('secAuthed', false);
let zones = store.get('zones', [
  {name:'Zone A', location:'Main Gate — COMSATS Sahiwal', hourly_rate:50},
  {name:'Zone B', location:'Library Block', hourly_rate:40},
  {name:'Zone C', location:'Hostel & Sports Complex', hourly_rate:30}]);
let slots = store.get('slots', null);
if(!slots){ slots=[]; zones.forEach(z=>{ for(let i=1;i<=12;i++){ slots.push({code:`${z.name}-${String(i).padStart(2,'0')}`, zone_name:z.name, status: (i===3||i===7)?'reserved':(i===5?'occupied':'available')}); }}); store.set('slots',slots); }
let bookings = store.get('bookings', []), notifs = store.get('notifs', []), gateLogs = store.get('gate_logs', []), complaints = store.get('complaints', []), users = store.get('users', []);
function save(){ store.set('slots',slots); store.set('bookings',bookings); store.set('notifs',notifs); store.set('gate_logs',gateLogs); store.set('complaints',complaints); store.set('users',users); store.set('zones',zones); store.set('user',user); store.set('adminAuthed',adminAuthed); store.set('secAuthed',secAuthed); }
function notify(msg){ notifs.unshift({message:msg, at:new Date().toLocaleString()}); if(sb){ try{ sb.from('notifications').insert({user_email:user?.email||null, message:msg}); }catch(e){} } save(); render(); }

async function loadFromSupabase(){
  if(!sb) return;
  try{
    const [z,s,b] = await Promise.all([ sb.from('zones').select('*').order('name'), sb.from('slots').select('*, zones(name)').order('code'), sb.from('bookings').select('*').order('created_at',{ascending:false}).limit(50) ]);
    if(z.data?.length) zones = z.data;
    if(s.data?.length) slots = s.data.map(x=>({code:x.code, zone_name:x.zones?.name||x.zone_name||'', status:x.status}));
    if(b.data) bookings = b.data;
    save();
  }catch(e){ console.warn('Supabase load failed, using local data', e); }
}

function render(){
  const badge=$('#dbBadge'); if(badge) badge.textContent = sb ? 'Supabase: Connected' : 'Demo Mode';
  const foot=$('#footDb'); if(foot) foot.textContent = sb ? 'Data: Supabase (live)' : 'Data: Demo (local)';
  const ub=$('#userBtn'); if(ub) ub.textContent = user ? `${user.name} (${user.role})` : 'Guest';
  const avail = slots.filter(s=>s.status==='available').length;
  if($('#statAvail')) $('#statAvail').textContent = avail;
  if($('#statTotal')) $('#statTotal').textContent = slots.length;
  const zf=$('#zoneFilter');
  if(zf && zf.options.length<=1){ zones.forEach(z=>{ const o=document.createElement('option'); o.value=z.name; o.textContent=z.name; zf.appendChild(o); }); }
  if($('#zoneCards')) $('#zoneCards').innerHTML = zones.map(z=>{ const zs=slots.filter(s=>s.zone_name===z.name); return `<div class="card"><h3>${z.name}</h3><p>${z.location||''}</p><p>Rs ${z.hourly_rate}/hour · ${zs.filter(s=>s.status==='available').length}/${zs.length} free</p></div>` }).join('');
  if($('#slotGrid')){ const q=($('#slotSearch')?.value||'').toLowerCase(), zone=zf?.value||'';
    $('#slotGrid').innerHTML = slots.filter(s=>(!zone||s.zone_name===zone)&&(!q||s.code.toLowerCase().includes(q))).map(s=>`<div class="slot ${s.status}">${s.code}<small>${s.status}</small></div>`).join('') || '<p>No slots match.</p>'; }
  if($('#bSlot')) $('#bSlot').innerHTML = slots.filter(s=>s.status==='available').map(s=>`<option>${s.code}</option>`).join('');
  if($('#myBookings')){ const mine = user ? bookings.filter(b=>b.user_email===user.email) : bookings;
    $('#myBookings').innerHTML = mine.length ? mine.map(b=>`<div class="card"><h3>${b.slot_code} — ${b.status}</h3><p>${b.date} · ${b.start_time} · ${b.hours}h · ${b.vehicle_plate}</p><p>Rs ${b.amount} · ${b.payment_method} · ${b.payment_status}</p>${b.status==='active'?`<button class="btn small" onclick="cancelBooking(${b.id})">Cancel Booking</button>`:''}</div>`).join('') : '<p>No bookings yet — login karke slot reserve karo.</p>'; }
  if($('#notifs')) $('#notifs').innerHTML = notifs.slice(0,8).map(n=>`<div>${n.message}<br><small>${n.at||''}</small></div>`).join('') || '<div>No notifications yet.</div>';
  if($('#gateLogs')) $('#gateLogs').innerHTML = gateLogs.slice(0,8).map(g=>`<div>${g.action.toUpperCase()} — ${g.vehicle_plate} · ${g.result} · ${g.at}</div>`).join('') || '<div>No gate activity yet.</div>';
  if($('#complaintList')) $('#complaintList').innerHTML = complaints.map(c=>`<div><strong>${c.subject}</strong> — ${c.status}<br>${c.message}</div>`).join('') || '<div>No complaints yet.</div>';
  if($('#userList')) $('#userList').innerHTML = users.length ? users.map(u=>`<div>${u.name} — ${u.email} (${u.role})</div>`).join('') : 'No registered users yet (demo).';
  if($('#allBookings')) $('#allBookings').innerHTML = bookings.length ? bookings.slice(0,10).map(b=>`<div>${b.slot_code} — ${b.user_email} · ${b.status} · Rs ${b.amount}</div>`).join('') : 'No bookings yet.';
  const ap=$('#adminPanel'); if(ap) ap.hidden = !adminAuthed;
  const gp=$('#gatePanel'); if(gp) gp.hidden = !secAuthed;
}
window.cancelBooking = async id => {
  const b = bookings.find(x=>x.id===id); if(!b) return;
  b.status='cancelled'; const s=slots.find(x=>x.code===b.slot_code); if(s) s.status='available';
  if(sb){ try{ await sb.from('bookings').update({status:'cancelled'}).eq('id',id); await sb.from('slots').update({status:'available'}).eq('code',b.slot_code); }catch(e){} }
  notify(`Booking cancelled: ${b.slot_code} is available again.`); save(); render();
};

// USER LOGIN PAGE
on('#authForm','submit', async e=>{ e.preventDefault();
  user={name:$('#fName').value.trim(), email:$('#fEmail').value.trim(), role:'driver'};
  if(!users.find(u=>u.email===user.email)) users.push(user);
  if($('#fPlate').value && sb){ try{ await sb.from('vehicles').insert({user_email:user.email, plate:$('#fPlate').value.trim(), model:$('#fModel').value.trim()}); }catch(err){} }
  save(); $('#authMsg').textContent = `Welcome, ${user.name}! Redirecting to booking…`;
  notify(`Welcome to Smart Manzil, ${user.name}.`); setTimeout(()=>location.href='index.html#book', 700);
});
// ADMIN LOGIN PAGE — demo credentials (documented on the page)
on('#adminLoginForm','submit', e=>{ e.preventDefault();
  const em=$('#aEmail').value.trim(), pw=$('#aPass').value;
  if((em==='admin@smartmanzil.pk' && pw==='admin123') || (users.find(u=>u.email===em && u.role==='admin'))){ adminAuthed=true; user={name:'Admin', email:em, role:'admin'}; save(); render(); $('#adminLoginMsg').textContent='Admin login successful — panel open hai.'; }
  else $('#adminLoginMsg').textContent='Galat admin credentials — demo: admin@smartmanzil.pk / admin123';
});
on('#adminLogout','click', ()=>{ adminAuthed=false; save(); render(); });
// SECURITY LOGIN PAGE — demo credentials (documented on the page)
on('#secLoginForm','submit', e=>{ e.preventDefault();
  const em=$('#sEmail').value.trim(), pw=$('#sPass').value;
  if((em==='security@smartmanzil.pk' && pw==='guard123') || (users.find(u=>u.email===em && u.role==='security'))){ secAuthed=true; user={name:'Security', email:em, role:'security'}; save(); render(); $('#secLoginMsg').textContent='Security login successful — gate open hai.'; }
  else $('#secLoginMsg').textContent='Galat security credentials — demo: security@smartmanzil.pk / guard123';
});
on('#secLogout','click', ()=>{ secAuthed=false; save(); render(); });

// BOOKING (index)
on('#bookForm','submit', async e=>{ e.preventDefault();
  if(!user){ $('#bookMsg').innerHTML='Pehle <a href="login.html" style="color:var(--amber)">Login page</a> se login karo, phir booking hogi.'; return; }
  const code=$('#bSlot').value, slot=slots.find(s=>s.code===code); if(!slot){ $('#bookMsg').textContent='No available slot selected.'; return; }
  const zone=zones.find(z=>z.name===slot.zone_name); const hours=+$('#bHours').value; const amount=(zone?.hourly_rate||50)*hours;
  const b={id:Date.now(), user_email:user.email, vehicle_plate:$('#bPlate').value.trim().toUpperCase(), slot_code:code, zone_name:slot.zone_name, date:$('#bDate').value, start_time:$('#bTime').value, hours, amount, payment_method:$('#bPay').value, payment_status:'paid', status:'active'};
  bookings.unshift(b); slot.status='reserved';
  if(sb){ try{ const r=await sb.from('bookings').insert({user_email:b.user_email, vehicle_plate:b.vehicle_plate, slot_code:code, zone_name:b.zone_name, date:b.date, start_time:b.start_time, hours, amount, payment_method:b.payment_method}).select().single(); if(r.data) b.id=r.data.id; await sb.from('slots').update({status:'reserved'}).eq('code',code); }catch(err){} }
  $('#bookMsg').textContent=`Booked! ${code} for Rs ${amount} (${b.payment_method}). Confirmation sent.`;
  notify(`Booking confirmed: ${code} on ${b.date} at ${b.start_time} — Rs ${amount} paid via ${b.payment_method}.`); save(); render();
});
// GATE (security page)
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
// ADMIN ZONE MGMT
on('#zoneForm','submit', async e=>{ e.preventDefault();
  if(!adminAuthed){ $('#zoneMsg').textContent='Pehle admin login karo.'; return; }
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
(async()=>{ await loadFromSupabase(); render(); })();
