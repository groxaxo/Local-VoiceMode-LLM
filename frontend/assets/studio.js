import { preview, release } from './player.js';

const el = id => document.getElementById(id);
const ui = { mode: 'speak', busy: false, recording: false };
const demo = { url: '/assets/sample.wav', name: 'voicemode-sample.wav', label: 'Audio preview' };
let speech = demo, input = null;
const samples = [
  el('script').value,
  'The rain has stopped. Can you hear the birds outside?',
  'Turn left at the library, then follow the river to the old stone bridge.',
  'A tiny robot took a deep breath and told its very first joke.',
];
let sampleIndex = 0;
const languages = 'en es ar bg cs da de el et fi fr hi hr hu id it ja ko lt lv nl pl pt ro ru sk sl sv tr uk vi'.split(' ');
const names = new Intl.DisplayNames('en', { type: 'language' });
el('language').replaceChildren(...languages.map(code => new Option(names.of(code), code)));
if (!/Mac|iPhone|iPad/.test(navigator.platform)) document.querySelector('kbd').textContent = 'Ctrl ↵';

async function request(path, options = {}) {
  const res = await fetch('/api/' + path, options);
  if (!res.ok) {
    const problem = await res.json().catch(() => ({}));
    const detail = typeof problem.detail === 'string' ? problem.detail : problem.detail?.[0]?.msg;
    throw new Error(detail || 'Request failed (' + res.status + ').');
  }
  return res;
}
function send(path, data) {
  return request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
}
function message(text = '', error = false, target = 'feedback') {
  el(target).textContent = text;
  el(target).classList.toggle('error', error);
}
async function refreshStatus() {
  let status;
  try { status = await (await request('status')).json(); } catch { status = {}; }
  for (const key of ['supertonic', 'parakeet']) {
    const node = el(key);
    const state = status[key] ? 'online' : 'offline';
    node.dataset.state = state;
    node.title = node.textContent + ' is ' + state;
    node.setAttribute('aria-label', node.title);
  }
  setTimeout(refreshStatus, 15000);
}
async function loadVoices() {
  try {
    const { voices } = await (await request('voices')).json();
    const selected = el('voice').value;
    el('voice').replaceChildren(...voices.map(id => {
      const label = /^[FM]\d+$/.test(id) ? id + (id[0] === 'F' ? ' · Female' : ' · Male') : id;
      return new Option(label, id, false, id === selected);
    }));
  } catch { message('Voice list unavailable. Using F4.', true); }
}
function updateControls() {
  const locked = ui.busy || ui.recording;
  for (const id of ['speak', 'listen', 'file', 'reuse', 'sample', 'settings']) el(id).disabled = locked;
  el('record').disabled = ui.busy;
  el('play').disabled = ui.recording || (ui.mode === 'listen' && !input);
  el('generate').disabled = locked || !el('script').value.trim();
  el('transcribe').disabled = locked || !input;
  el('copy').disabled = !el('transcript').value;
  el('count').textContent = el('script').value.length.toLocaleString() + ' characters';
}
function mode(id) {
  ui.mode = id;
  for (const key of ['speak', 'listen']) el(key).setAttribute('aria-pressed', id === key);
  el('synthesis').hidden = id !== 'speak';
  el('transcription').hidden = id !== 'listen';
  preview(id === 'speak' ? speech : input);
  message();
  updateControls();
}
el('speak').onclick = () => mode('speak');
el('listen').onclick = () => mode('listen');
el('script').oninput = updateControls;
el('sample').onclick = () => {
  sampleIndex = (sampleIndex + 1) % samples.length;
  el('script').value = samples[sampleIndex];
  updateControls();
};
const labels = {
  speed: value => value.toFixed(2) + '×',
  steps: value => value + (value === 1 ? ' step' : ' steps'),
  vad_threshold: value => value.toFixed(2),
  vad_max_duration_s: value => value + ' s',
};
for (const slider of document.querySelectorAll('input[type=range]:not(#seek)')) {
  slider.oninput = () => {
    const n = Number(slider.value);
    const label = labels[slider.id]?.(n) ?? n + ' ms';
    document.querySelector('output[for="' + slider.id + '"]').value = label;
    slider.setAttribute('aria-valuetext', label);
    slider.style.setProperty('--fill', (100 * (n - slider.min) / (slider.max - slider.min)) + '%');
  };
  slider.oninput();
}
for (const preset of document.querySelectorAll('[data-steps]')) {
  preset.onclick = () => { el('steps').value = preset.dataset.steps; el('steps').oninput(); };
}

async function work(button, loading, task) {
  if (ui.busy || ui.recording) return;
  ui.busy = true;
  const caption = el(button).querySelector('span');
  const original = caption.textContent;
  caption.textContent = loading;
  message();
  updateControls();
  try { await task(); }
  catch (err) { message(err.message, true); }
  finally { ui.busy = false; caption.textContent = original; updateControls(); }
}
el('generate').onclick = () => work('generate', 'Generating…', async () => {
  const res = await send('tts', {
    input: el('script').value.trim(), voice: el('voice').value, lang_code: el('language').value,
    total_steps: Number(el('steps').value), speed: Number(el('speed').value),
    response_format: 'wav', stream: false,
  });
  const blob = await res.blob();
  if (!blob.size) throw new Error('Supertonic returned empty audio.');
  release(speech);
  speech = { blob, url: URL.createObjectURL(blob), name: 'voicemode.wav', label: 'Generated speech' };
  preview(speech);
  message('Speech ready. Play it above or download the WAV.');
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey) || dialog.open) return;
  event.preventDefault();
  el(ui.mode === 'speak' ? 'generate' : 'transcribe').click();
});

function choose(blob, name) {
  if (!blob?.size) return message('Choose a non-empty audio file.', true);
  if (!blob.type.startsWith('audio/') && !/\.(wav|mp3|mp4|m4a|ogg|opus|flac|webm|aac)$/i.test(name)) {
    return message('Choose an audio file.', true);
  }
  release(input);
  input = { blob, url: URL.createObjectURL(blob), name, label: name };
  el('transcript').value = '';
  el('words').textContent = '';
  preview(input);
  message();
  updateControls();
}
el('reuse').onclick = async () => {
  try {
    const clip = speech;
    const blob = clip.blob || await fetch(clip.url).then(res => {
      if (!res.ok) throw new Error('Preview unavailable');
      return res.blob();
    });
    if (ui.mode === 'listen' && !ui.recording && !ui.busy) choose(blob, clip.name);
  } catch { message('Could not load the preview.', true); }
};
el('file').onchange = event => {
  const file = event.target.files[0];
  if (file) choose(file, file.name);
  event.target.value = '';
};
el('drop').ondragover = event => { event.preventDefault(); el('drop').classList.add('over'); };
el('drop').ondragleave = () => el('drop').classList.remove('over');
el('drop').ondrop = event => {
  event.preventDefault();
  el('drop').classList.remove('over');
  const file = event.dataTransfer.files[0];
  if (file && !ui.busy && !ui.recording) choose(file, file.name);
};

let recorder, timer;
el('record').onclick = async () => {
  if (ui.recording) {
    if (recorder.state === 'recording') recorder.stop();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    return message('Recording requires a supported browser on HTTPS or localhost. You can still choose a file.', true);
  }
  message();
  document.querySelector('audio').pause();
  ui.busy = true;
  updateControls();
  let stream;
  const button = el('record');
  const finish = () => {
    clearInterval(timer);
    stream?.getTracks().forEach(track => track.stop());
    button.classList.remove('active');
    button.querySelector('span').textContent = 'Record audio';
    ui.busy = ui.recording = false;
    updateControls();
  };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = new MediaRecorder(stream);
    const chunks = [];
    recorder.ondataavailable = event => chunks.push(event.data);
    recorder.onerror = () => { recorder.onstop = null; finish(); message('Recording failed. Try another input.', true); };
    recorder.onstop = () => {
      const type = recorder.mimeType || chunks[0]?.type || 'audio/webm';
      const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
      finish();
      choose(new Blob(chunks, { type }), 'recording.' + ext);
    };
    recorder.start();
    ui.recording = true;
    ui.busy = false;
    button.classList.add('active');
    const start = Date.now();
    const tick = () => { button.querySelector('span').textContent = 'Stop recording · ' + Math.floor((Date.now() - start) / 1000) + ' s'; };
    tick();
    timer = setInterval(tick, 500);
    updateControls();
  } catch (err) { finish(); message('Microphone unavailable. ' + err.message, true); }
};
window.addEventListener('pagehide', () => {
  if (recorder?.state === 'recording') recorder.stop();
});
el('transcribe').onclick = () => work('transcribe', 'Transcribing…', async () => {
  const data = new FormData();
  data.append('file', input.blob, input.name);
  const response = await request('stt', { method: 'POST', body: data });
  const { text } = await response.json();
  el('transcript').value = text?.trim() || '';
  const words = el('transcript').value.split(/\s+/).filter(Boolean).length;
  el('words').textContent = words + (words === 1 ? ' word' : ' words');
  if (!words) message('No speech detected. Try a different recording.');
});
el('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(el('transcript').value); message('Transcript copied.'); }
  catch { el('transcript').select(); message('Text selected. Use your keyboard to copy it.'); }
};

const dialog = document.querySelector('dialog');
let config = {};
function changed() {
  el('restart').disabled = !Array.from(el('backend').querySelectorAll('input')).some(node => node.checked !== config[node.id]);
}
el('settings').onclick = async () => {
  dialog.showModal();
  el('vad').disabled = el('backend').disabled = true;
  message('', false, 'vad-message');
  message('', false, 'backend-message');
  try {
    config = await (await request('config')).json();
    for (const node of dialog.querySelectorAll('input')) {
      if (node.type === 'checkbox') {
        node.checked = config[node.id];
        node.disabled = !config.managed_services.includes(node.dataset.unit);
        node.onchange = changed;
      }
      else { node.value = config[node.id]; node.oninput(); }
    }
    el('vad').disabled = false;
    el('backend').disabled = !config.can_restart;
    if (!config.can_restart) el('backend-note').textContent = 'GPU switching is available on Linux hosts with the systemd user services installed.';
    changed();
  } catch (error) { message(error.message, true, 'vad-message'); }
};
el('close').onclick = () => dialog.close();
async function saveSettings(section) {
  const fields = el(section);
  const payload = {};
  for (const node of fields.querySelectorAll('input')) {
    if (node.disabled) continue;
    payload[node.id] = node.type === 'checkbox' ? node.checked : Number(node.value);
  }
  fields.disabled = true;
  try {
    const { errors } = await (await send('config', payload)).json();
    if (errors?.length) throw new Error(errors.join('. '));
    Object.assign(config, payload);
    message(section === 'vad' ? 'Preferences saved.' : 'Services restarted.', false, section + '-message');
    changed();
  } catch (err) { message(err.message, true, section + '-message'); }
  finally { fields.disabled = false; }
}
el('save-vad').onclick = () => saveSettings('vad');
el('restart').onclick = () => saveSettings('backend');
mode('speak');
loadVoices();
refreshStatus();
