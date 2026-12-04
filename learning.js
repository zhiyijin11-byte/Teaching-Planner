const learningKey = 'keshu-learning-v1';
const learningDialog = $('#learning-editor');
const learningForm = $('#learning-form');
const learningField = (name) => learningForm.elements.namedItem(name);
const progressLabels = {planned:'Planned',covered:'Covered',review:'Needs review'};
const scopeLabels = {class:'Whole Class',individual:'Individual'};
let learningRecords = [];
try {
  const stored = JSON.parse(localStorage.getItem(learningKey));
  if (Array.isArray(stored)) {
    learningRecords = stored.filter(record => record.id !== 'demo-feedback');
    if (learningRecords.length !== stored.length) localStorage.setItem(learningKey, JSON.stringify(learningRecords));
  }
} catch {}
let learningFilter = 'all';
let activeRecord = null;

function renderLearning() {
  const records = learningRecords.filter(record => learningFilter === 'all' || record.scope === learningFilter)
    .sort((a,b) => b.date.localeCompare(a.date));
  board.innerHTML = '<div class="toolbar learning-toolbar"><h2>Learning Records</h2><div class="controls" role="group" aria-label="Filter feedback">'+
    Object.entries({all:'All Records',...scopeLabels}).map(([value,label]) =>
      '<button data-learning-filter="'+value+'" aria-pressed="'+(value === learningFilter)+'">'+label+'</button>').join('')+
    '</div></div><div class="learning-grid">'+(records.length ? records.map(record => {
      const lesson = events.find(event => event.id === record.lesson);
      return '<article class="learning-card"><div class="record-meta"><span>'+scopeLabels[record.scope]+' · '+escape(dateLabel(record.date))+'</span><span class="progress '+record.progress+'">'+progressLabels[record.progress]+'</span></div>'+
        '<h3>'+escape(record.topic)+'</h3><p>'+escape(record.group)+'</p>'+
        (lesson ? '<p class="linked-lesson">Lesson: '+escape(lesson.title)+'</p>' : '')+
        (record.feedback ? '<div class="record-note"><strong>Feedback</strong><p>'+escape(record.feedback)+'</p></div>' : '')+
        (record.next ? '<div class="record-note"><strong>Next step</strong><p>'+escape(record.next)+'</p></div>' : '')+
        '<button data-learning-edit="'+escape(record.id)+'" aria-label="Edit '+escape(record.topic)+'">Edit Record</button></article>';
    }).join('') : '<div class="learning-empty"><h3>No '+(learningFilter === 'all'?'learning':scopeLabels[learningFilter].toLowerCase()+' feedback')+' records yet</h3><p>Add a topic, record how it went, and decide what to follow up on.</p><button class="primary" data-learning-new>＋ New Record</button></div>')+'</div>';
}

function setGroupLabel() {
  const individual = learningField('scope').value === 'individual';
  $('#learning-group-label').firstChild.textContent = individual ? 'Learner reference' : 'Class or group';
  learningField('group').placeholder = individual ? 'e.g. Learner A' : 'e.g. Grade 8 · Class 2';
}

function openLearning(record) {
  activeRecord = record?.id ?? null;
  const values = record ?? {topic:'', scope:learningFilter === 'individual' ? 'individual' : 'class', date:selected, group:'', progress:'planned', lesson:'', feedback:'', next:''};
  const lessons = events.filter(event => event.type === 'class').sort((a,b) => b.date.localeCompare(a.date));
  const lessonField = learningField('lesson');
  lessonField.replaceChildren(new Option('No linked lesson',''));
  for (const lesson of lessons) lessonField.add(new Option(lesson.date+' · '+lesson.title,lesson.id));
  for (const name of Object.keys(values)) {
    const input = learningField(name);
    if (input) input.value = values[name];
  }
  setGroupLabel();
  $('#learning-form-title').textContent = activeRecord ? 'Edit Learning Record' : 'New Learning Record';
  $('[data-learning-delete]').hidden = !activeRecord;
  learningDialog.showModal();
}

function saveLearning(updated, notification) {
  try {
    localStorage.setItem(learningKey, JSON.stringify(updated));
  } catch {
    message('Could not save. Check your browser storage settings.');
    return;
  }
  learningRecords = updated;
  learningDialog.close();
  renderLearning();
  message(notification);
}

learningField('scope').addEventListener('change',setGroupLabel);
$('[data-learning-close]').onclick = () => learningDialog.close();
$('[data-learning-delete]').onclick = () => {
  if (confirm('Delete this learning record?')) saveLearning(learningRecords.filter(item => item.id !== activeRecord),'Record deleted');
};
learningForm.onsubmit = (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(learningForm));
  for (const name of ['topic','group','feedback','next']) values[name] = values[name].trim();
  if (!values.topic || !values.group) {
    message('Enter a learning topic and who the feedback is for.');
    return;
  }
  const record = {...values,id:activeRecord ?? (globalThis.crypto?.randomUUID?.() || String(Date.now()))};
  const updated = activeRecord ? learningRecords.map(item => item.id === activeRecord ? record : item) : [...learningRecords, record];
  if (learningFilter !== 'all' && learningFilter !== record.scope) learningFilter = record.scope;
  saveLearning(updated,'Record saved');
};
board.addEventListener('click', event => {
  const filter = event.target.closest('[data-learning-filter]');
  const edit = event.target.closest('[data-learning-edit]');
  if (filter) {
    learningFilter = filter.dataset.learningFilter;
    renderLearning();
    board.querySelector('[data-learning-filter="'+learningFilter+'"]').focus();
  } else if (edit) {
    openLearning(learningRecords.find(record => record.id === edit.dataset.learningEdit));
  } else if (event.target.closest('[data-learning-new]')) {
    openLearning();
  }
});

$('#clear-local').onclick = () => {
  if (!events.length && !learningRecords.length && !hasPersonalData()) {
    message('This planner is already empty.');
    return;
  }
  if (!confirm('Clear all events, feedback, tasks, and notes from this browser? This cannot be undone.')) return;
  try {
    localStorage.removeItem(key);
    localStorage.removeItem(learningKey);
    clearPersonalData();
  } catch {
    message('Could not clear the planner. Check your browser storage settings.');
    return;
  }
  events = [];
  learningRecords = [];
  render();
  message('Planner cleared on this browser.');
};
