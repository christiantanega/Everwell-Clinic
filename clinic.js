const $ = s => document.querySelector(s);
const panel = $('#panel'), content = $('#content');
const shared = document.documentElement.hasAttribute('data-shared');
const types = [...document.querySelectorAll('[data-type]')].map(b => b.dataset.type);
const times = ['09:00','10:00','11:00','13:00','14:00','15:00','16:00'];
const statuses = ['Pending','Confirmed','Declined','Cancelled'];
const escapeHTML = v => String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const options = (values,selected) => values.map(v=>`<option ${v===selected?'selected':''}>${v}</option>`).join('');
const day = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const tomorrow = () => {const d=new Date();d.setDate(d.getDate()+1);return day(d)};
const schedule = (date='',time='09:00') => `<div class="row"><label>Preferred date<input required type="date" name="date" min="${tomorrow()}" value="${escapeHTML(date)}"></label><label>Time (clinic local)<select name="time">${options(times,time)}</select></label></div>`;
let token='';
function show(title,html){content.innerHTML=`<h2 id="heading" tabindex="-1">${title}</h2>${html}`;$('#error').textContent='';if(!panel.open)panel.showModal();$('#heading').focus()}
$('#close').onclick=()=>panel.close();
panel.onclose=()=>{token='';content.replaceChildren()};
async function api(action,data={}){
  if(shared){
    const r=await fetch(`/api/${action}`,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(data)});
    const result=await r.json();if(!r.ok)throw Error(result.error);return result;
  }
  // shortcut: static hosting shares requests only within this browser; run server.py for a shared queue.
  const key='everwell.requests.v1', rows=JSON.parse(localStorage.getItem(key)||'[]');
  if(action==='list')return rows;
  if(action==='create'){const row={...data,id:crypto.randomUUID(),status:'Pending'};rows.unshift(row);localStorage.setItem(key,JSON.stringify(rows));return row}
  const row=rows.find(r=>r.id===data.id);if(!row)throw Error('Reference not found. Check the full reference and try again.');
  if(action==='update'){
    if(data.status==='Confirmed'&&rows.some(r=>r.id!==row.id&&r.status==='Confirmed'&&r.date===data.date&&r.time===data.time))throw Error('That appointment time is already confirmed. Choose another.');
    Object.assign(row,data);localStorage.setItem(key,JSON.stringify(rows));
  }
  return row;
}
function booking(type){show('Request a visit',`<p>Tell us when you’d like to come in. Staff will review your request before confirming.</p><form data-action="create"><label>Visit type<select name="type">${options(types,type)}</select></label><label>Patient name<input required maxlength="80" name="name" placeholder="e.g. Morgan Lee"></label>${schedule()}<span class="muted">Weekdays only. Portfolio demo: use a fictional name.</span><button class="primary">Send request →</button></form>`)}
$('#request').onclick=()=>booking(types[0]);
document.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>booking(b.dataset.type));
$('#lookup').onclick=()=>show('Check request status','<p>Enter the reference you saved after requesting a visit.</p><form data-action="lookup"><label>Request reference<input required name="id" maxlength="36"></label><button class="primary">Check status</button></form>');
async function staff(){
  const rows=await api('list');
  show('Appointment desk',`<p>${rows.length} request${rows.length===1?'':'s'} · ${rows.filter(r=>r.status==='Pending').length} pending review</p>${rows.length?'':'<p>No requests yet. Submit a patient request to see it here.</p>'}${rows.map(r=>`<article class="entry"><strong>${escapeHTML(r.name)}</strong><p>${escapeHTML(r.type)} · ${escapeHTML(r.status)}</p><form data-action="update"><input type="hidden" name="id" value="${escapeHTML(r.id)}">${schedule(r.date,r.time)}<label>Status<select name="status">${options(statuses,r.status)}</select></label><button>Save appointment</button></form></article>`).join('')}`);
}
$('#staff').onclick=async()=>{if(shared)show('Staff sign-in','<p>Enter the staff key for this clinic workspace.</p><form data-action="login"><label>Staff key<input type="password" required name="key"></label><button class="primary">Open appointment desk</button></form>');else try{await staff()}catch{show('Appointment desk','<p>Browser storage is unavailable. Allow local storage to use the demo.</p>')}};
content.addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,a=f.dataset.action,d=Object.fromEntries(new FormData(f)),btn=f.querySelector('button');btn.disabled=true;
  try{
    if(d.name&&!d.name.trim())throw Error('Enter a patient name.');
    if(d.date&&[0,6].includes(new Date(d.date+'T12:00').getDay()))throw Error('Choose a weekday when the clinic is open.');
    if(a==='login'){token=d.key;await staff();return}
    const r=await api(a,d);
    if(a==='update'){await staff();$('#error').textContent='Appointment saved.';return}
    show(a==='create'?'Request received':'Your appointment',`<p><strong>${escapeHTML(r.status)}</strong> · ${escapeHTML(r.type)}</p><p>${escapeHTML(r.date)} at ${escapeHTML(r.time)} (clinic local)</p><p>Save this reference to check your status:</p>
      <div class="reference">
        <code>${escapeHTML(r.id)}</code>
        <button type="button" id="copy" aria-label="Copy reference" title="Copy reference">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2"/></svg>
        </button>
      </div>
      <div id="copy-status" role="status"></div>`);
    const feedback = $('#copy-status');
    $('#copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(r.id);
        feedback.textContent = 'Copied!';
      } catch {
        feedback.textContent = 'Select the reference and copy it manually.';
      }
    };
  }catch(err){$('#error').textContent=err.message}finally{btn.disabled=false}
});
