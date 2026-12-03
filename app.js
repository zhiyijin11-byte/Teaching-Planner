const $ = (selector) => document.querySelector(selector);
const board = $('#board');
const agenda = $('#agenda');
const editor = $('#editor');
const form = $('#eventform');
const field = (name) => form.elements.namedItem(name);
const types = {class:'Class', plan:'Prep', meeting:'Meeting', other:'Other'};
const dateFormatter = new Intl.DateTimeFormat('en-US', {timeZone:'Asia/Shanghai', year:'numeric',month:'2-digit',day:'2-digit'});
const dateParts = Object.fromEntries(dateFormatter.formatToParts(new Date()).map(({type,value}) => [type,value]));
const today = [dateParts.year,dateParts.month,dateParts.day].join('-');
const key = 'keshu-events-v1';
const dateOf = (value) => new Date(value + 'T12:00:00');
const pad = (value) => String(value).padStart(2,'0');
const iso = (date) => [date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('-');
function shift(value, days) {
  const date = dateOf(value);
  date.setDate(date.getDate()+days);
  return iso(date);
}
const minutes = (value) => Number(value.slice(0,2))*60 + Number(value.slice(3));
const clock = (value) => pad(Math.floor(value/60)) + ':' + pad(value%60);
const originalExamples = [
  [0,'08:30','09:15','class','Grade 8 Math · Linear Functions','Grade 8 · Class 2','Introduce linear functions with a real-world pricing problem and guided practice.'],
  [0,'10:00','10:45','plan','Linear Functions · Practice Design','','Prepare core and extension questions with sample graphs.'],
  [0,'14:00','14:45','meeting','Math Department Meeting','Staff Room','Discuss next week’s teaching schedule.'],
  [1,'09:00','09:45','class','Grade 8 Math · Graphing Functions','Grade 8 · Class 1',''],
  [1,'13:30','14:15','other','Mark In-Class Practice','',''],
  [-1,'10:30','11:15','class','Grade 8 Math · Introduction to Functions','',''],
  [-2,'14:00','14:50','plan','Organize This Week’s Materials','','Collect worked examples and practice exercises.'],
  [4,'10:00','10:45','class','Grade 8 Math · In-Class Practice','',''],
  [6,'15:00','15:40','meeting','Curriculum Progress Discussion','',''],
  [8,'13:00','13:45','plan','Prepare Unit Review','','Collect common errors and draft a review outline.'],
  [12,'09:00','09:45','class','Grade 8 Math · Unit Review','',''],
  [15,'14:00','14:45','other','Organize Assignment Feedback','','']
];
const [offset,start,end,type,title,place,notes] = originalExamples[0];
const lessonExample = {id:'demo-0',date:shift(today,offset),start,end,type,title,place,notes,done:false};
let events = [lessonExample];
try {
  const stored = JSON.parse(localStorage.getItem(key));
  if (Array.isArray(stored)) {
    const originalDate = stored.find(event => event.id === lessonExample.id)?.date;
    events = stored.filter(event => {
      const match = /^demo-(\d+)$/.exec(event.id);
      const index = match ? Number(match[1]) : 0;
      const example = originalExamples[index];
      if (index === 0 || !example) return true;
      const [dayOffset, start, end, type, title, place, notes] = example;
      const sameContent = !event.done && event.start === start && event.end === end &&
        event.type === type && event.title === title && event.place === place && event.notes === notes;
      const sameDate = !originalDate || event.date === shift(originalDate,dayOffset);
      return !(sameContent && sameDate);
    });
    if (events.length !== stored.length) localStorage.setItem(key, JSON.stringify(events));
  }
} catch {}
let selected = today;
let month = today.slice(0,7);
let view = 'month';
let editing = null;
let dragged = null;
let toastTimer;
const escape = (value='') => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const dateLabel = (value) => dateOf(value).toLocaleDateString('en-US',{month:'long',day:'numeric',weekday:'long'});
const onDate = (value) => events.filter(event => event.date === value).sort((a,b) => a.start.localeCompare(b.start));
function message(value) {
  $('#toast').textContent = value;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 3000);
}
function save(next, text) {
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    message('Could not save. Check your browser storage settings.');
    return false;
  }
  events = next;
  render();
  message(text);
  return true;
}
const controls = '<div class="controls"><button data-step="-1" aria-label="Previous">‹</button><button data-today>Today</button><button data-step="1" aria-label="Next">›</button></div>';
function monthView() {
  const first = month + '-01';
  const date = dateOf(first);
  const offset = (date.getDay()+6)%7;
  const nextMonth = new Date(date.getFullYear(),date.getMonth()+1,0).getDate();
  const count = Math.ceil((offset+nextMonth)/7)*7;
  let cells = '';
  for (let index=0; index<count; index++) {
    const day = shift(first,index-offset);
    const entries = onDate(day);
    cells += '<div class="cell '+(day.startsWith(month)?'':'out ') +(day===selected?'selected ':'')+(day===today?'today':'')+'" data-date="'+day+'"><button class="daynum" aria-label="'+dateLabel(day)+'" aria-pressed="'+(day===selected)+'">'+dateOf(day).getDate()+'</button>'+entries.slice(0,2).map(event => '<button draggable="true" data-id="'+event.id+'" class="chip '+event.type+'" title="'+escape(event.start+' '+event.title)+'">'+escape(event.title)+'</button>').join('')+(entries.length>2?'<span class="more">+'+(entries.length-2)+' more</span>':'')+'</div>';
  }
  return '<div class="toolbar"><h2>'+date.toLocaleDateString('en-US',{month:'long',year:'numeric'})+'</h2>'+controls+'</div><div class="week">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="calendar">'+cells+'</div><p class="hint">Drag an event to reschedule it, or select it to edit.</p>';
}
function timelineView() {
  const entries = onDate(selected);
  const start = Math.min(8,...entries.map(event => Math.floor(minutes(event.start)/60)));
  const end = Math.max(18,...entries.map(event => Math.ceil(minutes(event.end)/60)));
  const lanes = [];
  const cards = entries.map(event => {
    let lane = lanes.findIndex(value => value <= minutes(event.start));
    if (lane < 0) lane = lanes.length;
    lanes[lane] = minutes(event.end);
    return {event,lane};
  });
  return '<div class="toolbar"><h2>'+dateLabel(selected)+'</h2>'+controls+'</div><p class="hint">Drag an event to adjust its time, or select an open time slot to add one.</p><div class="timeline" data-start="'+start+'" data-end="'+end+'">'+Array.from({length:end-start},(_,index)=>'<div class="hour">'+pad(start+index)+':00</div>').join('')+'<div class="timelayer">'+cards.map(({event,lane}) => '<button draggable="true" data-id="'+event.id+'" class="timecard '+event.type+'" title="'+escape(event.start+'–'+event.end+' '+event.title)+'" style="top:'+((minutes(event.start)-start*60)*56/60)+'px;height:'+Math.max(12,(minutes(event.end)-minutes(event.start))*56/60)+'px;width:calc('+100/lanes.length+'% - 4px);left:'+lane*100/lanes.length+'%">'+event.start+'–'+event.end+' · '+escape(event.title)+'</button>').join('')+'</div></div>';
}
function lessonView() {
  const entries = events.filter(event => ['class','plan'].includes(event.type)).sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start));
  return '<div class="toolbar"><h2>Classes & Prep</h2></div><div class="plans">'+(entries.map(event => '<button class="entry '+event.type+'" data-id="'+event.id+'"><strong>'+escape(event.title)+'</strong><small>'+event.date+' · '+event.start+' · '+types[event.type]+' · '+(event.done?'Ready':'To prepare')+'</small>'+(event.notes?'<p>'+escape(event.notes)+'</p>':'')+'</button>').join('') || '<p class="empty">No classes or prep events yet.</p>')+'</div>';
}
function render() {
  const title = {month:['My Schedule','Plan lessons, prep time, and school commitments.'],day:['Daily Timeline','See the day at a glance and adjust event times.'],plans:['Lesson Planning','Organize lesson goals, materials, and preparation.'],learning:['Learning & Feedback','Track what you teach and what learners need next.']}[view];
  $('#heading').textContent = title[0];
  $('#subtitle').textContent = title[1];
  $('#add').textContent = view==='learning'?'＋ New Record':view==='plans'?'＋ New Prep Event':'＋ New Event';
  document.querySelectorAll('[data-view]').forEach(button => {
    button.classList.toggle('active',button.dataset.view===view);
    button.setAttribute('aria-pressed',String(button.dataset.view===view));
  });
  board.parentElement.classList.toggle('learning-workspace',view==='learning');
  agenda.hidden = view==='learning';
  if (view==='learning') { renderLearning(); return; }
  board.innerHTML = {month:monthView,day:timelineView,plans:lessonView}[view]();
  const entries = onDate(selected);
  agenda.innerHTML = '<div class="asidehead"><h2>'+dateLabel(selected)+'</h2><p>'+entries.length+' scheduled</p></div><div class="agenda-list">'+(entries.map(event => '<button draggable="true" data-id="'+event.id+'" class="entry '+event.type+'"><strong>'+escape(event.title)+'</strong><small>'+event.start+'–'+event.end+' · '+types[event.type]+(event.place?' · '+escape(event.place):'')+'</small></button>').join('') || '<p class="empty">Nothing scheduled for this day.</p>')+'</div><button class="aside-add" data-add>＋ Add Event</button>';
}
function openEvent(event, start='09:00', type='class') {
  editing = event?.id ?? null;
  const values = event ?? {title:'',type,date:selected,start,end:clock(Math.min(1439,minutes(start)+45)),place:'',notes:'',done:false};
  for (const name of ['title','type','date','start','end','place','notes']) field(name).value = values[name];
  field('done').checked = values.done;
  field('end').setCustomValidity('');
  $('#formtitle').textContent = editing ? 'Edit Event' : 'New Event';
  $('#remove').hidden = !editing;
  editor.showModal();
}
function select(value) {
  selected = value;
  month = value.slice(0,7);
  render();
}
document.addEventListener('click', (interaction) => {
  const target = interaction.target;
  const nav = target.closest('[data-view]');
  if (nav) { view = nav.dataset.view; render(); return; }
  const item = target.closest('[data-id]');
  if (item) { openEvent(events.find(event => event.id === item.dataset.id)); return; }
  if (target.closest('[data-today]')) { select(today); return; }
  const step = target.closest('[data-step]');
  if (step) {
    const amount = Number(step.dataset.step);
    if (view==='day') { select(shift(selected,amount)); return; }
    const date = dateOf(month+'-01');
    date.setMonth(date.getMonth()+amount);
    const limit = new Date(date.getFullYear(),date.getMonth()+1,0).getDate();
    date.setDate(Math.min(dateOf(selected).getDate(),limit));
    select(iso(date));
    return;
  }
  const cell = target.closest('[data-date]');
  if (cell) { select(cell.dataset.date); return; }
  const timeline = target.closest('.timeline');
  if (timeline) { openEvent(null,clock(slot(timeline,interaction.clientY,0,45))); return; }
  if (view==='learning' && target.closest('#add')) { openLearning(); return; }
  if (target.closest('#add,[data-add]')) openEvent(null,'09:00',view==='plans' && target.closest('#add')?'plan':'class');
});
$('#close').onclick = () => editor.close();
field('start').oninput = field('end').oninput = () => field('end').setCustomValidity('');
form.onsubmit = (interaction) => {
  interaction.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  values.title = values.title.trim();
  if (!values.title) { message('Enter an event title.'); return; }
  if (values.end <= values.start) {
    field('end').setCustomValidity('End time must be after start time.');
    field('end').reportValidity();
    return;
  }
  const event = {...values,done:field('done').checked,id:editing ?? (globalThis.crypto?.randomUUID?.() || String(Date.now()))};
  const next = editing ? events.map(item => item.id === editing ? event : item) : [...events,event];
  if (save(next,'Event saved')) { editor.close(); select(event.date); }
};
$('#remove').onclick = () => {
  if (confirm('Delete this event?') && save(events.filter(event => event.id !== editing),'Event deleted')) editor.close();
};
function slot(timeline, y, offset, duration) {
  const begin = Number(timeline.dataset.start)*60;
  const end = Number(timeline.dataset.end)*60;
  const minute = begin+(y-timeline.getBoundingClientRect().top-offset)*60/56;
  return Math.max(begin,Math.min(Math.floor(Math.min(end-duration,1439-duration)/15)*15,Math.round(minute/15)*15));
}
function clearTargets() {
  document.querySelectorAll('.target').forEach(target => target.classList.remove('target'));
}
document.addEventListener('dragstart', (interaction) => {
  const item = interaction.target.closest('[data-id][draggable]');
  if (!item) return;
  dragged = {id:item.dataset.id,offset:item.matches('.timecard') ? interaction.clientY-item.getBoundingClientRect().top : 0};
  interaction.dataTransfer.setData('text/plain',dragged.id);
  interaction.dataTransfer.effectAllowed = 'move';
});
document.addEventListener('dragover', (interaction) => {
  if (!dragged) return;
  const target = interaction.target.closest('[data-date],.timeline');
  clearTargets();
  if (!target) return;
  interaction.preventDefault();
  interaction.dataTransfer.dropEffect = 'move';
  target.classList.add('target');
});
document.addEventListener('drop', (interaction) => {
  const target = interaction.target.closest('[data-date],.timeline');
  if (!target || !dragged) return;
  interaction.preventDefault();
  const event = events.find(item => item.id===dragged.id);
  const updated = {...event,date:target.dataset.date ?? selected};
  if (target.matches('.timeline')) {
    const duration = minutes(event.end)-minutes(event.start);
    const start = slot(target,interaction.clientY,dragged.offset,duration);
    updated.start = clock(start);
    updated.end = clock(start+duration);
  }
  dragged = null;
  clearTargets();
  if (save(events.map(item => item.id===event.id ? updated : item),'Event moved')) select(updated.date);
});
document.addEventListener('dragend', () => { dragged = null; clearTargets(); });
render();
