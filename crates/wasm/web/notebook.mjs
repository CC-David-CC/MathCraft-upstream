const worker = new Worker(new URL('./worker.js', import.meta.url), {type:'module'});
const pending = new Map();
const cells = document.getElementById('cells');
const status = document.getElementById('status');
const format = 'mathcraft2-notebook';
let nextId = 1;
let identity = 0;
let revision = 0;
let savedRevision = 0;
let ready = false;
let request;
let failure;
let work = Promise.resolve();
const runHistory = [];
let workerHistory = [];

function serialize(action) {
  const task = work.then(action);
  work = task.catch(() => {});
  return task;
}

function invalidateRuns(start, showMessage) {
  const affected = new Set();
  for (const run of runHistory.splice(start)) {
    run.invalid = true;
    affected.add(run.output);
  }
  for (const out of affected) {
    out.className = 'out';
    out.textContent = showMessage ? 'Inputs changed. Run again to update this result.' : '';
    out.hidden = !showMessage;
  }
}

function resetVariables() {
  invalidateRuns(0, false);
  for (const out of cells.querySelectorAll('.out')) out.hidden = true;
  return serialize(async () => {
    await ask({reset:true});
    workerHistory = [];
  });
}

// The worker keeps variables in execution order, which can differ from cell order.
// Preserve the unchanged prefix and never reuse variables from an invalidated run.
async function runCurrent(ticket) {
  if (ticket.invalid) return null;
  const before = runHistory.slice(0, runHistory.indexOf(ticket));
  if (before.length !== workerHistory.length || before.some((run, i) => run !== workerHistory[i])) {
    await ask({reset:true});
    workerHistory = [];
    for (const earlier of before) {
      if (ticket.invalid) return null;
      await ask({code:earlier.code});
      workerHistory.push(earlier);
    }
  }
  if (ticket.invalid) return null;
  const result = await ask({code:ticket.code});
  workerHistory.push(ticket);
  return ticket.invalid ? null : result;
}

worker.onmessage = ({data}) => {
  const call = pending.get(data.id);
  if (!call) return;
  pending.delete(data.id);
  call.resolve(data);
};
worker.onerror = () => {
  failure = Error('The MathCraft2 computation worker stopped.');
  ready = false;
  status.dataset.startError = '';
  status.textContent = failure.message;
  for (const call of pending.values()) call.reject(failure);
  pending.clear();
};

function ask(message) {
  if (failure) return Promise.reject(failure);
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, {resolve, reject});
    worker.postMessage({id, ...message});
  });
}

function addCell(code = '') {
  const cell = document.createElement('div');
  cell.className = 'cell';
  const input = document.createElement('textarea');
  input.value = code;
  input.spellcheck = false;
  input.rows = Math.max(2, code.split('\n').length);
  input.setAttribute('aria-label', 'Code cell ' + (cells.childElementCount + 1));
  const out = document.createElement('div');
  out.hidden = true;
  out.setAttribute('role', 'status');
  input.addEventListener('input', () => {
    revision++;
    const first = runHistory.findIndex(run => run.output === out);
    if (first >= 0) invalidateRuns(first, true);
  });
  const run = document.createElement('button');
  run.className = 'run';
  run.textContent = 'Run';
  run.type = 'button';
  cell.append(input, run, out);
  cells.append(cell);

  async function evaluate() {
    if (run.disabled) return;
    run.disabled = true;
    const ticket = {output:out, code:input.value, invalid:false};
    runHistory.push(ticket);
    out.hidden = false;
    out.className = 'out';
    out.textContent = 'Running…';
    try {
      const result = await serialize(() => runCurrent(ticket));
      if (!result) return;
      out.className = result.error ? 'out error' : 'out';
      out.textContent = result.error ?? ((result.stdout ?? '') + (result.value ?? '')).trimEnd();
      if (result.latex && !result.error && result.latex !== result.value) {
        const latex = document.createElement('div');
        latex.className = 'latex';
        latex.textContent = result.latex;
        out.append(latex);
      }
      out.hidden = !out.textContent;
    } catch (error) {
      if (!ticket.invalid) {
        out.className = 'out error';
        out.textContent = error.message;
      }
    } finally {
      run.disabled = false;
    }
  }
  run.onclick = evaluate;
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !(event.shiftKey || event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    evaluate();
  });
  return input;
}

async function openProject(_name, bytes) {
  let document;
  try {
    document = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes));
  } catch {
    throw Error('This file is not a valid MathCraft2 notebook.');
  }
  if (document?.format !== format || document.version !== 1 || !Array.isArray(document.cells) ||
      !document.cells.length || document.cells.some(code => typeof code !== 'string')) {
    throw Error('This MathCraft2 notebook format is unsupported.');
  }
  await resetVariables();
  cells.replaceChildren();
  for (const code of document.cells) addCell(code);
  identity++;
  revision++;
  savedRevision = revision;
  return true;
}

function projectSnapshot() {
  const content = {
    format, version:1,
    cells:[...cells.querySelectorAll('textarea')].map(input => input.value),
  };
  return {bytes:new TextEncoder().encode(JSON.stringify(content)), revision:String(revision)};
}

document.getElementById('add').onclick = () => {
  addCell().focus();
  revision++;
};
document.getElementById('reset').onclick = () => {
  resetVariables().catch(error => {status.textContent = error.message;});
};

const embedded = new URLSearchParams(location.search).has('webos');
window.wasmBindings = {
  workspace_ready:() => ready,
  project_identity:() => String(identity),
  project_dirty:() => revision !== savedRevision,
  open_project:openProject,
  project_snapshot:projectSnapshot,
  project_saved:token => {
    if (token !== String(revision)) return false;
    savedRevision = revision;
    return true;
  },
  take_file_request:() => {
    const chosen = request;
    request = undefined;
    return chosen;
  },
};

if (embedded) {
  document.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey)) return;
    if (event.key.toLowerCase() === 's') request = event.shiftKey ? 'save-as' : 'save';
    else if (event.key.toLowerCase() === 'o') request = 'open';
    else return;
    event.preventDefault();
  });
}

addCell('f = sin(x) * exp(-x / 5)\ndiff(f, x)');
addCell('solve(x**2 - 2, x)');
ask({reset:true}).then(() => {
  ready = true;
  status.textContent = '';
}).catch(error => {status.textContent = error.message;});
