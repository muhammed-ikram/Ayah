/* Personal progress is stored as one JavaScript object in this browser's localStorage. */
const STORAGE_KEY = 'ayah.personal.progress.v1';
const LEGACY_MEMBERS_KEY = 'ayah.learning.members.v1';
const LEGACY_SESSION_KEY = 'ayah.learning.session.v1';

function validLog(log) {
  return log && /^\d{4}-\d{2}-\d{2}$/.test(log.date) && Number.isInteger(Number(log.minutes)) && Number(log.minutes) > 0;
}
function cleanLogs(logs) {
  const byDate = new Map();
  (Array.isArray(logs) ? logs : []).filter(validLog).forEach(log => {
    const old = byDate.get(log.date);
    byDate.set(log.date, {
      date: log.date,
      minutes: (old?.minutes || 0) + Number(log.minutes),
      note: typeof log.note === 'string' && log.note.trim() ? log.note.trim().slice(0,100) : old?.note || ''
    });
  });
  return [...byDate.values()].sort((a,b) => a.date.localeCompare(b.date));
}
function migrateOldProgress() {
  try {
    const members = JSON.parse(localStorage.getItem(LEGACY_MEMBERS_KEY) || '[]');
    const session = JSON.parse(localStorage.getItem(LEGACY_SESSION_KEY) || 'null');
    if (!Array.isArray(members)) return {name:'',logs:[]};
    let member = session && session.expiresAt > Date.now()
      ? members.find(user => user.username === session.username)
      : null;
    if (!member && members.length === 1) member = members[0];
    return {
      name: typeof member?.name === 'string' ? member.name.trim().slice(0,32) : '',
      logs: cleanLogs(member?.logs)
    };
  } catch { return {name:'',logs:[]}; }
}
function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      const previous=saved.previous && typeof saved.previous==='object'
        ? {name:typeof saved.previous.name==='string'?saved.previous.name.trim().slice(0,32):'',logs:cleanLogs(saved.previous.logs)}
        : null;
      return {name:typeof saved.name === 'string' ? saved.name.trim().slice(0,32) : '', logs:cleanLogs(saved.logs), previous};
    }
  } catch { /* Recover below from the previous app version or start fresh. */ }
  const migrated = migrateOldProgress();
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated)); } catch { /* Saving errors are shown when the user makes a change. */ }
  return migrated;
}
let data = loadData();

function snapshotCurrent() { return {name:data.name,logs:cleanLogs(data.logs)}; }
function persistData(previous=data.previous) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({name:data.name,logs:data.logs,previous}));
  data.previous=previous;
}
function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
function escapeText(value) {
  return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function yearLogs(year) { return data.logs.filter(log => log.date.startsWith(`${year}-`)); }
function totalsFor(year) {
  const totals = {};
  yearLogs(year).forEach(log => { totals[log.date] = (totals[log.date] || 0) + Number(log.minutes); });
  return totals;
}
function getStreak() {
  const allDays = Object.fromEntries(data.logs.map(log => [log.date, log.minutes]));
  const cursor = new Date(); cursor.setHours(12,0,0,0);
  if (!allDays[localDate(cursor)]) cursor.setDate(cursor.getDate()-1);
  let count = 0;
  while (allDays[localDate(cursor)]) { count++; cursor.setDate(cursor.getDate()-1); }
  return count;
}
function renderHeatmap(daily, year) {
  const map = document.getElementById('heatmap');
  const monthLabels = document.getElementById('monthLabels');
  map.innerHTML = ''; monthLabels.innerHTML = '';
  const janFirst = new Date(year,0,1,12);
  const mondayOffset = (janFirst.getDay()+6)%7;
  const dayCount = Math.round((new Date(year,11,31,12)-janFirst)/86400000)+1;
  const weeks = Math.ceil((mondayOffset+dayCount)/7);
  monthLabels.style.width = `${weeks*16-4}px`;
  for (let month=0; month<12; month++) {
    const date = new Date(year,month,1,12);
    const week = Math.floor((mondayOffset+Math.round((date-janFirst)/86400000))/7);
    const label = document.createElement('span');
    label.className='month-label'; label.style.left=`${week*16}px`;
    label.textContent=date.toLocaleDateString('en-US',{month:'short'});
    monthLabels.appendChild(label);
  }
  const today = localDate();
  for (let slot=0; slot<weeks*7; slot++) {
    const index=slot-mondayOffset;
    const cell=document.createElement('div');
    if (index<0 || index>=dayCount) { cell.className='heat-day empty-day'; cell.style.visibility='hidden'; map.appendChild(cell); continue; }
    const date=new Date(year,0,index+1,12);
    const key=localDate(date);
    const minutes=daily[key]||0;
    const level=!minutes?0:minutes<15?1:minutes<30?2:minutes<60?3:4;
    cell.className=`heat-day level-${level}${key===today?' today':''}`;
    cell.dataset.level=level;
    cell.dataset.tip=`${date.toLocaleDateString('en-US',{month:'short',day:'numeric'})}: ${minutes} min`;
    cell.title=cell.dataset.tip; cell.tabIndex=0; cell.setAttribute('aria-label',cell.dataset.tip);
    map.appendChild(cell);
  }
  const active=Object.keys(daily).filter(date=>daily[date]>0).length;
  document.getElementById('heatSummary').textContent=active
    ? `${active} ${active===1?'day':'days'} of learning in ${year}.`
    : 'Your year is waiting for its first page.';
}
function populateYearSelect(preferredYear) {
  const currentYear=new Date().getFullYear();
  const loggedYears=data.logs.map(log=>Number(log.date.slice(0,4))).filter(year=>Number.isInteger(year)&&year<=currentYear);
  const firstYear=loggedYears.length?Math.min(...loggedYears):currentYear;
  const years=Array.from({length:currentYear-firstYear+1},(_,index)=>currentYear-index);
  const select=document.getElementById('yearSelect');
  select.innerHTML=years.map(year=>`<option value="${year}">${year}</option>`).join('');
  const selected=years.includes(Number(preferredYear))?Number(preferredYear):currentYear;
  select.value=String(selected);
  return selected;
}
function renderNotes() {
  const notes=data.logs.filter(log=>typeof log.note==='string'&&log.note.trim()).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8);
  const list=document.getElementById('notesList');
  if (!notes.length) { list.innerHTML='<p class="notes-empty">Your notes will appear here after you save a session.</p>'; return; }
  list.innerHTML=notes.map(log=>{
    const date=new Date(`${log.date}T12:00:00`).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
    return `<article class="note-entry"><span class="note-date">${escapeText(date)} <i>·</i> ${Number(log.minutes)||0} min</span><p>${escapeText(log.note)}</p></article>`;
  }).join('');
}
function renderDashboard(preferredYear) {
  const year=populateYearSelect(preferredYear ?? Number(document.getElementById('yearSelect').value) ?? new Date().getFullYear());
  const daily=totalsFor(year);
  const total=Object.values(daily).reduce((sum,minutes)=>sum+minutes,0);
  const activeDays=Object.keys(daily).filter(date=>daily[date]>0).length;
  document.getElementById('welcomeName').textContent=data.name ? data.name.split(/\s+/)[0] : 'friend';
  document.getElementById('profileName').value=data.name;
  document.getElementById('sideName').textContent=data.name || 'Your learning';
  document.getElementById('sideAvatar').textContent=data.name ? data.name.charAt(0).toUpperCase() : 'ا';
  document.getElementById('previousExportButton').disabled=!data.previous;
  document.getElementById('totalMinutes').textContent=total.toLocaleString();
  document.getElementById('activeDays').textContent=activeDays;
  document.getElementById('totalYearLabel').textContent=`TOTAL IN ${year}`;
  document.getElementById('activeYearLabel').textContent=`ACTIVE DAYS IN ${year}`;
  document.getElementById('streakDays').textContent=getStreak();
  document.getElementById('yearStamp').textContent=year;
  document.getElementById('topDate').textContent=new Date().toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'}).toUpperCase();
  renderHeatmap(daily,year);
  renderNotes();
}

document.getElementById('focusNav').addEventListener('click',()=>{
  document.getElementById('logPanel').scrollIntoView({behavior:'smooth',block:'center'});
  document.getElementById('minutesInput').focus({preventScroll:true});
});
document.getElementById('yearSelect').addEventListener('change',event=>renderDashboard(Number(event.target.value)));
document.getElementById('profileForm').addEventListener('submit',event=>{
  event.preventDefault();
  const message=document.getElementById('profileMessage');
  const name=document.getElementById('profileName').value.trim().slice(0,32);
  if (!name) { message.textContent='Enter a name to display.'; return; }
  const oldData=data;
  const prior=snapshotCurrent();
  data={...data,name};
  try { persistData(prior); renderDashboard(); message.textContent='Name saved on this device.'; }
  catch { data=oldData; message.textContent='Could not save right now. Check this browser’s storage settings.'; }
});
document.getElementById('logForm').addEventListener('submit',event=>{
  event.preventDefault();
  const minutes=Number(document.getElementById('minutesInput').value);
  const message=document.getElementById('logMessage'); message.textContent='';
  if (!Number.isInteger(minutes)||minutes<1||minutes>1440) { message.textContent='Enter a whole number of minutes between 1 and 1,440.'; return; }
  const date=localDate();
  const note=document.getElementById('noteInput').value.trim().slice(0,100);
  const oldData=data;
  const prior=snapshotCurrent();
  const logs=data.logs.map(log=>({...log}));
  const existing=logs.find(log=>log.date===date);
  if (existing) { existing.minutes=Number(existing.minutes)+minutes; if(note) existing.note=note; }
  else logs.push({date,minutes,note});
  data={...data,logs};
  try {
    persistData(prior);
    const savedMessage=existing?'Added to today’s learning. Keep going.':'Saved for today. Every little bit counts.';
    document.getElementById('minutesInput').value=''; document.getElementById('noteInput').value='';
    renderDashboard(); document.getElementById('logMessage').textContent=savedMessage;
  } catch { data=oldData; message.textContent='Could not save right now. Check browser storage settings.'; }
});

function downloadBackup(snapshot,filename) {
  const backup={app:'ayah-personal',version:1,exportedAt:new Date().toISOString(),name:snapshot.name,logs:snapshot.logs};
  const file=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(file);
  const link=document.createElement('a'); link.href=url; link.download=filename; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.getElementById('exportButton').addEventListener('click',()=>{
  downloadBackup(snapshotCurrent(),`ayah-learning-current-${localDate()}.json`);
});
document.getElementById('previousExportButton').addEventListener('click',()=>{
  if (data.previous) downloadBackup(data.previous,`ayah-learning-previous-${localDate()}.json`);
});
function restoreBackup(backup) {
  if (!backup || backup.app!=='ayah-personal' || !Array.isArray(backup.logs)) {
    throw new Error('This is not a valid Ayah JSON backup.');
  }
  if (backup.version!==1) throw new Error('This backup version is not supported.');
  if (!window.confirm('Restore this backup? It will replace the progress currently saved in this browser.')) return false;
  const oldData=data;
  const prior=snapshotCurrent();
  data={name:typeof backup.name==='string'?backup.name.trim().slice(0,32):'',logs:cleanLogs(backup.logs),previous:data.previous};
  try { persistData(prior); }
  catch { data=oldData; throw new Error('Could not save the backup in this browser.'); }
  renderDashboard();
  return true;
}
function showRestoreError(message,error) {
  message.textContent=['This is not a valid Ayah JSON backup.','This backup version is not supported.','Could not save the backup in this browser.'].includes(error.message)
    ? error.message
    : 'Could not read that backup. Check that the full JSON text was copied.';
}
document.getElementById('importButton').addEventListener('click',()=>document.getElementById('importFile').click());
document.getElementById('importFile').addEventListener('change',async event=>{
  const file=event.target.files?.[0];
  const message=document.getElementById('profileMessage'); message.textContent='';
  if (!file) return;
  try {
    const backup=JSON.parse(await file.text());
    if (restoreBackup(backup)) message.textContent='Backup restored. Your heatmap and streak are up to date.';
  } catch(error) { showRestoreError(message,error); }
  finally { event.target.value=''; }
});
document.getElementById('restoreTextButton').addEventListener('click',()=>{
  const message=document.getElementById('profileMessage');
  const raw=document.getElementById('backupText').value.trim();
  message.textContent='';
  if (!raw) { message.textContent='Paste the full contents of your .json backup first.'; return; }
  try {
    const backup=JSON.parse(raw);
    if (restoreBackup(backup)) {
      document.getElementById('backupText').value='';
      message.textContent='Backup restored. Your heatmap and streak are up to date.';
    }
  } catch(error) { showRestoreError(message,error); }
});

document.getElementById('yearStamp').textContent=new Date().getFullYear();
document.getElementById('topDate').textContent=new Date().toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'}).toUpperCase();
renderDashboard();
