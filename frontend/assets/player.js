// The ribbons are a transport display. The playhead, clock and seek control
// all use the audio element's timeline, including for uploaded recordings.
const audio = document.querySelector('audio');
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const play = document.querySelector('#play');
const clock = document.querySelector('#clock');
const save = document.querySelector('#save');
const seek = document.querySelector('#seek');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let current, width, height, left, frame;
const seconds = n => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
const duration = () => Number.isFinite(audio.duration) ? audio.duration : current?.duration || 0;

// Background tabs may defer media metadata, and MediaRecorder WebM files
// often have no duration header. Bound decoding to short, local clips.
async function analyse(clip) {
  if (clip.duration || clip.blob?.size > 12 * 1024 * 1024) return;
  try {
    if (!clip.blob) {
      const res = await fetch(clip.url);
      if (!res.ok) return;
      clip.blob = await res.blob();
    }
    const decoder = new OfflineAudioContext(1, 1, 8000);
    const data = await decoder.decodeAudioData(await clip.blob.arrayBuffer());
    clip.duration = data.duration;
    const samples = data.getChannelData(0);
    const peaks = new Float32Array(128);
    for (let i = 0; i < samples.length; i++) {
      const bin = Math.floor(i * peaks.length / samples.length);
      peaks[bin] = Math.max(peaks[bin], Math.abs(samples[i]));
    }
    clip.peaks = peaks;
    if (clip === current) tick();
  } catch {
    // Native playback and seeking still work for browser-supported formats.
  }
}

function draw() {
  const progress = duration() ? audio.currentTime / duration() : 0;
  const phase = reduce.matches ? 0 : audio.currentTime * 1.6;
  const mid = height * .56;
  const span = width - left;
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = '#fff1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = left + 2; x < width; x += 40) {
    ctx.moveTo(x, 0); ctx.lineTo(x, height);
  }
  for (let y = mid % 32; y < height; y += 32) {
    ctx.moveTo(0, y); ctx.lineTo(width, y);
  }
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  const peak = current?.peaks?.[Math.floor(progress * 128)];
  const gain = audio.paused || reduce.matches || peak === undefined ? 1 : .58 + .55 * Math.min(1, peak * 2);
  // Offset fine lines with a wider, low-opacity light pass.
  const curves = [];
  for (let i = 0; i < 36; i++) {
    const a = i / 35;
    const line = new Path2D();
    for (let px = 0; px <= span + 3; px += 3) {
      const x = px / span;
      const t = x * (width > 650 ? 1 : .65);
      const envelope = Math.min(1, x * 7) * (.67 + .33 * Math.sin(6 * x - 1.5));
      const wave = .23 * Math.sin(29 * t - 1.6 + 3.5 * a + phase)
                 + .15 * Math.sin(14 * t + 4.8 - a * 3 + phase * .6)
                 + .14 * Math.sin(21 * t + a * 6.8 - phase * .8)
                 + .056 * Math.cos(42 * t + 3.1 * a + phase);
      const y = mid + height * Math.tanh(envelope * wave * 2.2) * .49 * gain;
      line.lineTo(left + px, y);
    }
    curves.push(line);
  }
  for (const [weight, color] of [[25, 'rgba(255,50,5,.012)'], [7, 'rgba(255,58,7,.023)'], [1, 'rgba(255,86,26,.65)']]) {
    ctx.lineWidth = weight;
    ctx.strokeStyle = color;
    for (const line of curves) ctx.stroke(line);
  }
  ctx.globalCompositeOperation = 'source-over';
  if (progress > 0 && progress < 1) {
    const x = left + span * progress;
    ctx.fillStyle = '#10101166';
    ctx.fillRect(left, 0, x - left, height);
    ctx.fillStyle = 'white';
    ctx.fillRect(x, height * .22, 2, height * .62);
  }
}

new ResizeObserver(() => {
  const ratio = Math.min(devicePixelRatio, 2);
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  left = seek.offsetLeft;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw();
}).observe(canvas);

function tick() {
  const time = audio.currentTime || 0;
  seek.max = duration() || 1;
  seek.value = time;
  seek.disabled = !duration();
  const label = seconds(time) + ' / ' + seconds(duration());
  clock.textContent = label;
  seek.setAttribute('aria-valuetext', label);
  draw();
}
function animate() {
  if (audio.paused || reduce.matches) return;
  draw();
  frame = requestAnimationFrame(animate);
}
function updatePlay() {
  const paused = audio.paused;
  if (!paused && current) document.querySelector('#track').textContent = current.label;
  play.querySelector('use').setAttribute('href', paused ? '#start' : '#pause');
  play.setAttribute('aria-label', paused ? 'Play audio' : 'Pause audio');
  cancelAnimationFrame(frame);
  animate();
}
audio.onplay = audio.onpause = updatePlay;
audio.onloadedmetadata = audio.ondurationchange = audio.ontimeupdate = tick;
audio.onerror = () => {
  if (!audio.hasAttribute('src')) return;
  document.querySelector('#track').textContent = 'Preview unavailable';
  play.disabled = true;
};
play.onclick = async () => {
  if (!audio.paused) return audio.pause();
  try { await audio.play(); }
  catch (error) {
    if (error.name === 'NotAllowedError') document.querySelector('#track').textContent = 'Click Play to start audio';
    else if (error.name !== 'AbortError') document.querySelector('#track').textContent = 'Playback unavailable';
  }
};
seek.oninput = () => { audio.currentTime = Number(seek.value); tick(); };

export function preview(clip) {
  audio.pause();
  current = clip;
  play.disabled = !clip;
  save.hidden = !clip;
  document.querySelector('#track').textContent = clip ? clip.label : 'No audio selected';
  if (clip) {
    audio.src = clip.url;
    analyse(clip);
    save.href = clip.url;
    save.download = clip.name;
    save.querySelector('span').textContent = clip.name.split('.').pop().slice(0, 5).toUpperCase();
  } else {
    audio.removeAttribute('src');
    audio.load();
  }
  tick();
  updatePlay();
}
export function release(clip) {
  if (current === clip) audio.pause();
  if (clip?.url.startsWith('blob:')) URL.revokeObjectURL(clip.url);
}
