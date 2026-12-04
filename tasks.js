const personalKey = 'keshu-tasks-notes-v1';
const taskDialog = $('#task-editor');
const taskForm = $('#task-form');
const taskField = name => taskForm.elements.namedItem(name);
const priorities = {high:'High',normal:'Normal',low:'Low'};
let personal = {tasks:[],notes:''};
try {
  const saved = JSON.parse(localStorage.getItem(personalKey));
  if (Array.isArray(saved?.tasks) && typeof saved.notes === 'string') personal = saved;
} catch {}
let editingTask = null;
let draggedTask = null;
let dropTarget = null;

function hasPersonalData() {
  return personal.tasks.length > 0 || personal.notes !== '';
}

function clearPersonalData() {
  localStorage.removeItem(personalKey);
  personal = {tasks:[],notes:''};
}

function savePersonal(changes) {
  const updated = {...personal,...changes};
  try {
    localStorage.setItem(personalKey,JSON.stringify(updated));
    personal = updated;
    return true;
  } catch {
    message('Could not save. Check your browser storage settings.');
    return false;
  }
}

function taskRow(task, index, group) {
  const lesson = events.find(event => event.id === task.lesson);
  const id = escape(task.id);
  const title = escape(task.title);
  return `<li class="task-row${task.done ? ' task-complete' : ''}" data-task-row="${id}" ${task.done ? '' : 'draggable="true"'}>
    <input type="checkbox" data-task-done="${id}" aria-label="Complete ${title}" ${task.done ? 'checked' : ''}>
    <div class="task-description"><strong>${title}</strong>${lesson ? `<small>${escape(dateLabel(lesson.date))} · ${escape(lesson.title)}</small>` : ''}</div>
    <div class="task-controls">
      ${task.done ? '' : `<button data-task-move="-1" aria-label="Move ${title} earlier" ${index === 0 ? 'disabled' : ''}>↑</button><button data-task-move="1" aria-label="Move ${title} later" ${index === group.length - 1 ? 'disabled' : ''}>↓</button>`}
      <button data-task-edit="${id}" aria-label="Edit ${title}">Edit</button>
    </div>
  </li>`;
}

function renderTasks() {
  const tasks = personal.tasks;
  const pending = tasks.filter(task => !task.done);
  const completed = tasks.filter(task => task.done);
  const groups = Object.entries(priorities).map(([value,label]) => {
    const items = pending.filter(task => task.priority === value);
    if (!items.length) return '';
    return `<section class="task-group"><h3><span class="priority-mark ${value}"></span>${label} priority</h3><ol class="task-list">${items.map(taskRow).join('')}</ol></section>`;
  }).join('');
  board.innerHTML = `<div class="toolbar"><h2>Tasks</h2><p>${pending.length} open · ${completed.length} completed</p></div>
    <div class="personal-panel">${tasks.length ? '' : '<p class="learning-empty">No tasks yet. Select <strong>New Task</strong> to add one.</p>'}
    ${groups ? '<p class="task-hint">Drag tasks within a priority group or use the reorder buttons.</p>' + groups : ''}
    ${completed.length ? `<section class="task-group"><h3>Completed</h3><ul class="task-list">${completed.map(taskRow).join('')}</ul></section>` : ''}</div>`;
}

function renderLessonTasks(lessons) {
  const lessonIds = new Set(lessons.filter(event => event.type === 'class').map(event => event.id));
  const tasks = Object.keys(priorities).flatMap(priority => personal.tasks.filter(task => !task.done && task.priority === priority && lessonIds.has(task.lesson)));
  if (!tasks.length) return '';
  const rows = tasks.map(task => {
    const lesson = lessons.find(event => event.id === task.lesson);
    return `<li><button data-task-edit="${escape(task.id)}"><strong>${escape(task.title)}</strong><small>${priorities[task.priority]} priority · ${escape(lesson.title)}</small></button></li>`;
  });
  return `<section class="agenda-tasks"><h3>Prepare for class</h3><ul>${rows.join('')}</ul></section>`;
}

function renderNotepad() {
  board.innerHTML = `<div class="toolbar"><h2>Notes</h2><p id="note-status" role="status">Saved in this browser</p></div>
    <div class="personal-panel notepad">
      <label for="note-text" class="visually-hidden">Your notes</label>
      <textarea id="note-text" maxlength="30000" placeholder="Write a reminder or capture an idea…" aria-describedby="note-help"></textarea>
      <div class="notepad-actions">
        <p id="note-help">Select a line to turn it into a task.</p>
        <button id="note-to-task" type="button">Turn into Task</button>
      </div>
    </div>`;
  const note = $('#note-text');
  const convert = $('#note-to-task');
  note.value = personal.notes;
  convert.disabled = !note.value.trim();
  note.addEventListener('input', () => {
    const saved = savePersonal({notes:note.value});
    $('#note-status').textContent = saved ? 'Saved in this browser' : 'Could not save';
    convert.disabled = !note.value.trim();
  });
  convert.onclick = () => {
    const selection = note.value.slice(note.selectionStart,note.selectionEnd).trim();
    const lineStart = note.value.lastIndexOf('\n',note.selectionStart - 1) + 1;
    const currentLine = note.value.slice(lineStart).split('\n')[0].trim();
    const text = selection || currentLine || note.value.trim();
    openTask(null,text.split('\n')[0].slice(0,160));
  };
}

function openTask(task, title='') {
  editingTask = task?.id ?? null;
  taskField('title').value = task?.title ?? title;
  taskField('priority').value = task?.priority ?? 'normal';
  const lesson = taskField('lesson');
  lesson.replaceChildren(new Option('No linked lesson',''));
  for (const event of events.filter(event => event.type === 'class').sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start))) {
    lesson.add(new Option(event.date+' · '+event.title,event.id));
  }
  lesson.value = task?.lesson ?? '';
  if (lesson.selectedIndex < 0) lesson.value = '';
  $('#task-form-title').textContent = task ? 'Edit Task' : 'New Task';
  $('#task-delete').hidden = !task;
  taskDialog.showModal();
}

function saveTasks(tasks) {
  if (!savePersonal({tasks})) return false;
  if (view !== 'notes') render();
  return true;
}

function moveTask(id, destination, after=false) {
  if (id === destination) return false;
  const tasks = [...personal.tasks];
  const task = tasks.find(item => item.id === id);
  const target = tasks.find(item => item.id === destination);
  if (!task || !target || task.done || target.done || task.priority !== target.priority) return false;
  tasks.splice(tasks.indexOf(task),1);
  tasks.splice(tasks.indexOf(target) + Number(after),0,task);
  return saveTasks(tasks);
}

$('#task-close').onclick = () => taskDialog.close();
$('#task-delete').onclick = () => {
  if (!confirm('Delete this task?')) return;
  if (saveTasks(personal.tasks.filter(task => task.id !== editingTask))) taskDialog.close();
};
taskForm.onsubmit = event => {
  event.preventDefault();
  const title = taskField('title').value.trim();
  if (!title) { message('Enter a task title.'); return; }
  const existing = personal.tasks.find(task => task.id === editingTask);
  const task = {
    id:existing?.id ?? crypto.randomUUID(),
    title,
    priority:taskField('priority').value,
    lesson:taskField('lesson').value,
    done:existing?.done ?? false,
  };
  const tasks = existing ? personal.tasks.map(item => item.id === task.id ? task : item) : [...personal.tasks,task];
  if (saveTasks(tasks)) {
    taskDialog.close();
    message('Task saved');
  }
};

document.addEventListener('click', event => {
  const edit = event.target.closest('[data-task-edit]');
  if (edit) {
    openTask(personal.tasks.find(task => task.id === edit.dataset.taskEdit));
    return;
  }
  const button = event.target.closest('[data-task-move]');
  if (!button) return;
  const row = button.closest('[data-task-row]');
  const direction = Number(button.dataset.taskMove);
  const target = direction < 0 ? row.previousElementSibling : row.nextElementSibling;
  if (target && moveTask(row.dataset.taskRow,target.dataset.taskRow,direction > 0)) {
    const updated = Array.from(board.querySelectorAll('[data-task-row]')).find(item => item.dataset.taskRow === row.dataset.taskRow);
    updated?.querySelector('[data-task-move="'+direction+'"]:not(:disabled),[data-task-edit]')?.focus();
  }
});

board.addEventListener('change', event => {
  const input = event.target.closest('[data-task-done]');
  if (!input) return;
  const tasks = personal.tasks.map(task => task.id === input.dataset.taskDone ? {...task,done:input.checked} : task);
  if (!saveTasks(tasks)) {
    input.checked = !input.checked;
    return;
  }
  Array.from(board.querySelectorAll('[data-task-done]')).find(item => item.dataset.taskDone === input.dataset.taskDone)?.focus();
});

function clearTaskDrop() {
  dropTarget?.classList.remove('task-drop-before','task-drop-after');
  dropTarget = null;
}
board.addEventListener('dragstart', event => {
  const row = event.target.closest('[data-task-row][draggable]');
  if (!row) return;
  draggedTask = row;
  event.dataTransfer.setData('text/plain',row.dataset.taskRow);
  event.dataTransfer.effectAllowed = 'move';
});
board.addEventListener('dragover', event => {
  if (!draggedTask) return;
  clearTaskDrop();
  const row = event.target.closest('[data-task-row]');
  if (!row || row === draggedTask || row.parentElement !== draggedTask.parentElement) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  dropTarget = row;
  const box = row.getBoundingClientRect();
  row.classList.add(event.clientY > box.top + box.height / 2 ? 'task-drop-after' : 'task-drop-before');
});
board.addEventListener('drop', event => {
  const row = event.target.closest('[data-task-row]');
  if (!draggedTask || !row || row !== dropTarget) return;
  event.preventDefault();
  const after = row.classList.contains('task-drop-after');
  clearTaskDrop();
  moveTask(draggedTask.dataset.taskRow,row.dataset.taskRow,after);
  draggedTask = null;
});
document.addEventListener('dragend', () => {
  clearTaskDrop();
  draggedTask = null;
});
render();
