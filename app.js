/**
 * app.js
 * Image Converter — main application logic.
 * Depends on: window._lic (license.js), heic2any, UTIF, GIF (CDN libs)
 */

// ── Render license badge ───────────────────────────────────────────────────
(function () {
  var lic = window._lic;
  if (!lic) return;
  var slot = document.getElementById('lic-badge-slot');
  var expStr = lic.expiry.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  var dotCls = lic.daysLeft < 90 ? 'lic-dot warn' : 'lic-dot';
  var daysTxt = lic.isExpired ? 'Expired' : lic.daysLeft + '\u202fdays left';
  slot.innerHTML =
    '<div class="lic-badge">'
    + '<span class="' + dotCls + '"></span>'
    + '<span class="lic-text">' + lic.type + ' &middot; <strong>' + daysTxt + '</strong> &middot; Exp\u00a0' + expStr + '</span>'
    + '</div>';
})();

// ── Init ───────────────────────────────────────────────────────────────────
document.getElementById('copy-year').textContent = new Date().getFullYear();

const dropZone   = document.getElementById('drop-zone');
const fileInput  = document.getElementById('file-input');
const fileListEl = document.getElementById('file-list');
const actionsEl  = document.getElementById('actions');
const controlsEl = document.getElementById('controls');
const convBtn    = document.getElementById('conv-btn');
const summaryEl  = document.getElementById('summary');
const qualityGrp = document.getElementById('quality-group');
const outFmtSel  = document.getElementById('out-format');

let files = [], results = {};

const lossyFmts = ['image/jpeg', 'image/webp', 'image/gif'];
outFmtSel.addEventListener('change', () => {
  qualityGrp.style.opacity = lossyFmts.includes(outFmtSel.value) ? '1' : '0.35';
});

// ── Drag & drop ────────────────────────────────────────────────────────────
dropZone.addEventListener('dragover',  e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragleave', ()  => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  addFiles([...e.dataTransfer.files]);
});
fileInput.addEventListener('change', () => addFiles([...fileInput.files]));

// ── File management ────────────────────────────────────────────────────────
function addFiles(newFiles) {
  const valid = newFiles.filter(f =>
    f.type.startsWith('image/') || /\.(heic|heif|tif|tiff|bmp|ico|svg)$/i.test(f.name)
  );
  if (!valid.length) { alert('No supported image files found.'); return; }
  valid.forEach(f => {
    if (!files.find(x => x.name === f.name && x.size === f.size)) {
      files.push(f);
      renderItem(f);
    }
  });
  controlsEl.style.display = 'flex';
  actionsEl.style.display  = 'flex';
  updateSummary();
}

const extMap = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'image/bmp': 'bmp', 'image/svg+xml': 'svg', 'image/x-icon': 'ico', 'image/gif': 'gif'
};
function getExt(mime)   { return extMap[mime] || 'jpg'; }
function stripExt(name) { return name.replace(/\.[^.]+$/, ''); }

function renderItem(file) {
  const id  = 'f' + Math.random().toString(36).slice(2);
  file._id  = id;
  const ext = (file.name.split('.').pop() || '?').toUpperCase();
  const div = document.createElement('div');
  div.className = 'file-item'; div.id = id;
  div.innerHTML =
    `<div class="file-thumb" id="th-${id}">${ext}</div>`
    + `<div class="file-info">`
    + `<div class="file-name">${file.name}</div>`
    + `<div class="file-meta">${(file.size / 1024).toFixed(0)} KB</div>`
    + `<div class="prog-wrap" id="pw-${id}"><div class="prog-bar" id="pb-${id}"></div></div>`
    + `</div>`
    + `<span class="status s-pending" id="st-${id}">PENDING</span>`;
  fileListEl.appendChild(div);
}

// ── Conversion helpers ─────────────────────────────────────────────────────
async function fileToCanvas(file, outFmt) {
  const name = file.name.toLowerCase();
  if (/\.(heic|heif)$/i.test(name) || file.type === 'image/heic' || file.type === 'image/heif') {
    const blob = await heic2any({ blob: file, toType: 'image/png' });
    return imgToCanvas(URL.createObjectURL(blob), outFmt);
  }
  if (/\.(tif|tiff)$/i.test(name) || file.type === 'image/tiff') {
    const buf  = await file.arrayBuffer();
    const ifds = UTIF.decode(buf);
    UTIF.decodeImage(buf, ifds[0]);
    const { width, height } = ifds[0];
    const rgba   = UTIF.toRGBA8(ifds[0]);
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const idata  = canvas.getContext('2d').createImageData(width, height);
    idata.data.set(rgba);
    canvas.getContext('2d').putImageData(idata, 0, 0);
    return canvas;
  }
  return imgToCanvas(URL.createObjectURL(file), outFmt);
}

function imgToCanvas(src, outFmt) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const c   = document.createElement('canvas');
      c.width   = img.naturalWidth;
      c.height  = img.naturalHeight;
      const ctx = c.getContext('2d');
      if (outFmt === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
      ctx.drawImage(img, 0, 0);
      res(c);
    };
    img.onerror = rej;
    img.src = src;
  });
}

async function canvasToSVG(canvas) {
  const dataUrl = canvas.toDataURL('image/png');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}">\n`
    + `  <image href="${dataUrl}" width="${canvas.width}" height="${canvas.height}"/>\n`
    + `</svg>`;
  return new Blob([svg], { type: 'image/svg+xml' });
}

async function canvasToICO(canvas) {
  const size    = 256;
  const resized = document.createElement('canvas');
  resized.width = resized.height = size;
  resized.getContext('2d').drawImage(canvas, 0, 0, size, size);

  const pngBlob = await new Promise(r => resized.toBlob(r, 'image/png'));
  const pngBuf  = await pngBlob.arrayBuffer();
  const pngArr  = new Uint8Array(pngBuf);

  const dataOffset = 22; // 6-byte header + 16-byte dir entry
  const ico = new Uint8Array(dataOffset + pngArr.length);
  const dv  = new DataView(ico.buffer);

  dv.setUint16(0, 0, true);              // reserved
  dv.setUint16(2, 1, true);              // type: ICO
  dv.setUint16(4, 1, true);              // image count: 1
  ico[6] = 0; ico[7] = 0; ico[8] = 0; ico[9] = 0; // width=256, height=256, palette, reserved
  dv.setUint16(10, 1,  true);            // colour planes
  dv.setUint16(12, 32, true);            // bits per pixel
  dv.setUint32(14, pngArr.length, true); // image data size
  dv.setUint32(18, dataOffset,    true); // image data offset
  ico.set(pngArr, dataOffset);
  return new Blob([ico], { type: 'image/x-icon' });
}

let gifWorkerUrl = null;
async function ensureGifWorker() {
  if (gifWorkerUrl) return;
  const resp = await fetch('https://cdn.jsdelivr.net/npm/gif.js@0.2.0/dist/gif.worker.js');
  const text = await resp.text();
  gifWorkerUrl = URL.createObjectURL(new Blob([text], { type: 'application/javascript' }));
}

function canvasToGIF(canvas, quality) {
  return new Promise(async (res, rej) => {
    await ensureGifWorker();
    const g = new GIF({
      workers: 1,
      quality: Math.round((1 - quality) * 20 + 1),
      workerScript: gifWorkerUrl
    });
    g.addFrame(canvas, { delay: 0 });
    g.on('finished', blob => res(blob));
    g.on('error',    err  => rej(err));
    g.render();
  });
}

async function convertFile(file) {
  const outFmt  = outFmtSel.value;
  const quality = parseFloat(document.getElementById('quality').value);
  const canvas  = await fileToCanvas(file, outFmt);
  if (outFmt === 'image/svg+xml') return canvasToSVG(canvas);
  if (outFmt === 'image/x-icon')  return canvasToICO(canvas);
  if (outFmt === 'image/gif')     return canvasToGIF(canvas, quality);
  return new Promise((res, rej) => {
    canvas.toBlob(
      blob => blob ? res(blob) : rej(new Error('toBlob failed')),
      outFmt, quality
    );
  });
}

// ── Convert all ────────────────────────────────────────────────────────────
async function convertAll() {
  convBtn.disabled = true;
  convBtn.innerHTML = '<span class="spin">&#9881;</span>&ensp;Converting&hellip;';

  for (const file of files) {
    const id = file._id;
    if (results[id]) continue;

    const item = document.getElementById(id);
    const st   = document.getElementById('st-' + id);
    const pw   = document.getElementById('pw-' + id);
    const pb   = document.getElementById('pb-' + id);

    item.className   = 'file-item converting';
    st.className     = 'status s-converting';
    st.textContent   = 'CONVERTING';
    pw.style.display = 'block';

    let p = 0;
    const pi = setInterval(() => {
      p = Math.min(p + Math.random() * 16, 82);
      pb.style.width = p + '%';
    }, 120);

    try {
      const blob = await convertFile(file);
      clearInterval(pi);
      pb.style.width = '100%';
      results[id] = blob;

      const url = URL.createObjectURL(blob);
      document.getElementById('th-' + id).innerHTML = `<img src="${url}">`;

      const outName = stripExt(file.name) + '.' + getExt(outFmtSel.value);
      const dl = document.createElement('button');
      dl.className  = 'dl-btn';
      dl.textContent = '\u2193 Save';
      dl.onclick = () => {
        const a = document.createElement('a');
        a.href = url; a.download = outName; a.click();
      };

      item.className = 'file-item done';
      const stEl = document.getElementById('st-' + id);
      if (stEl) stEl.replaceWith(dl);

    } catch (e) {
      clearInterval(pi);
      pw.style.display = 'none';
      item.className   = 'file-item error';
      st.className     = 'status s-error';
      st.textContent   = 'FAILED';
      console.error(e);
    }
  }

  const total = files.length;
  const done  = Object.keys(results).length;
  convBtn.disabled = false;
  summaryEl.textContent = `${done}/${total} converted${done < total ? ` \u00b7 ${total - done} failed` : ' \u2713'}`;

  if (done > 1) {
    convBtn.textContent = '\u2193 Download All';
    convBtn.onclick = downloadAll;
  } else {
    convBtn.textContent = 'Convert All';
  }
}

async function downloadAll() {
  for (const file of files) {
    if (!results[file._id]) continue;
    const a    = document.createElement('a');
    a.href     = URL.createObjectURL(results[file._id]);
    a.download = stripExt(file.name) + '.' + getExt(outFmtSel.value);
    a.click();
    await new Promise(r => setTimeout(r, 250));
  }
}

function clearAll() {
  files = []; results = {};
  fileListEl.innerHTML     = '';
  actionsEl.style.display  = 'none';
  controlsEl.style.display = 'none';
  summaryEl.textContent    = '';
  convBtn.textContent      = 'Convert All';
  convBtn.onclick          = convertAll;
  convBtn.disabled         = false;
  fileInput.value          = '';
}

function updateSummary() {
  summaryEl.textContent = files.length
    ? `${files.length} file${files.length > 1 ? 's' : ''} queued`
    : '';
}
