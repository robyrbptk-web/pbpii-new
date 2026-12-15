/**
 * E-KTA Studio — Editor visual kartu anggota digital CR80
 * Format: CR80 (85.60mm × 53.98mm) = 3.370" × 2.125"
 * 300 DPI = 1011 × 638 px
 * 72 DPI = 243 × 153 px (untuk preview web)
 */

(function () {
  'use strict';

  const API = () => (window.PBPII_CONFIG && window.PBPII_CONFIG.apiEndpoint) || '/api/pii';

  // CR80 dimensions
  const CR80 = {
    mm: { w: 85.60, h: 53.98 },
    inch: { w: 3.370, h: 2.125 },
    px300: { w: 1011, h: 638 },
    px72: { w: 243, h: 153 },
    ratio: 85.60 / 53.98 // ~1.586
  };

  // Default template
  const DEFAULT_TEMPLATE = {
    id: 'default',
    nama: 'Standar PB PII',
    versi: 1,
    elemen: [
      // Background
      { tipe: 'bg', id: 'bg', x: 0, y: 0, w: 100, h: 100, fill: '#0d47a1', z: 0 },
      // Logo PII
      { tipe: 'image', id: 'logo', x: 5, y: 5, w: 18, h: 18, src: '/assets/logo-pii.webp', z: 10 },
      // Nama organisasi
      { tipe: 'text', id: 'org', x: 5, y: 25, w: 90, h: 10, teks: 'PELAJAR ISLAM INDONESIA', fontSize: 11, color: '#fff', weight: 'bold', align: 'left', z: 10 },
      // Divider
      { tipe: 'line', id: 'div1', x: 5, y: 37, w: 90, h: 1, stroke: 'rgba(255,255,255,0.3)', z: 10 },
      // Foto kader
      { tipe: 'photo', id: 'foto', x: 5, y: 40, w: 35, h: 50, radius: 2, z: 10 },
      // Nama kader
      { tipe: 'text', id: 'nama', x: 43, y: 42, w: 52, h: 10, teks: '{{nama}}', fontSize: 9, color: '#fff', weight: 'bold', align: 'left', z: 10 },
      // Username
      { tipe: 'text', id: 'username', x: 43, y: 53, w: 52, h: 6, teks: '@{{username}}', fontSize: 6, color: 'rgba(255,255,255,0.8)', align: 'left', z: 10 },
      // Jenjang
      { tipe: 'text', id: 'jenjang', x: 43, y: 61, w: 52, h: 6, teks: '{{jenjang}}', fontSize: 6, color: '#bbdefb', align: 'left', z: 10 },
      // Lembaga
      { tipe: 'text', id: 'lembaga', x: 43, y: 69, w: 52, h: 10, teks: '{{lembaga}}', fontSize: 5.5, color: 'rgba(255,255,255,0.7)', align: 'left', z: 10 },
      // QR Code
      { tipe: 'qr', id: 'qr', x: 60, y: 80, w: 18, h: 18, z: 10 },
      // Bergabung
      { tipe: 'text', id: 'bergabung', x: 5, y: 92, w: 40, h: 5, teks: 'Anggota sejak {{bergabung}}', fontSize: 5, color: 'rgba(255,255,255,0.6)', align: 'left', z: 10 },
      // ID kartu
      { tipe: 'text', id: 'kartuId', x: 55, y: 92, w: 40, h: 5, teks: 'ID: {{id}}', fontSize: 5, color: 'rgba(255,255,255,0.6)', align: 'right', z: 10 }
    ]
  };

  // State
  let state = {
    template: null,
    templates: [],
    selectedElement: null,
    history: [],
    historyIndex: -1,
    isDirty: false,
    previewMode: false
  };

  // Initialize
  function init() {
    setupCanvas();
    setupTools();
    setupProperties();
    setupHistory();
    loadTemplates();
    setupKeyboard();
    setupCanvasInteraction();
  }

  // Canvas setup
  function setupCanvas() {
    const canvas = document.getElementById('ektaCanvas');
    const ctx = canvas.getContext('2d');

    // Set canvas size for 300 DPI export
    canvas.width = CR80.px300.w;
    canvas.height = CR80.px300.h;

    // Scale for display
    const container = document.getElementById('canvasContainer');
    const scale = Math.min(
      (container.clientWidth - 32) / CR80.px72.w,
      (container.clientHeight - 32) / CR80.px72.h
    );
    canvas.style.width = (CR80.px72.w * scale) + 'px';
    canvas.style.height = (CR80.px72.h * scale) + 'px';

    window.ektaCanvas = canvas;
    window.ektaCtx = ctx;
  }

  // Render template to canvas
  function render(data) {
    const ctx = window.ektaCtx;
    const canvas = window.ektaCanvas;
    const tpl = state.template;

    if (!tpl) return;

    // Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Scale factor for 300 DPI
    const scale = canvas.width / 100; // template uses 0-100 coordinate system

    // Sort by z-index
    const sorted = [...tpl.elemen].sort((a, b) => (a.z || 0) - (b.z || 0));

    sorted.forEach(el => {
      const x = el.x * scale;
      const y = el.y * scale;
      const w = el.w * scale;
      const h = el.h * scale;

      ctx.save();

      if (state.selectedElement === el) {
        ctx.strokeStyle = '#ffd600';
        ctx.lineWidth = 2;
        ctx.strokeRect(x - 1, y - 1, w + 2, h + 2);
      }

      switch (el.tipe) {
        case 'bg':
          ctx.fillStyle = el.fill || '#0d47a1';
          ctx.fillRect(x, y, w, h);
          break;

        case 'image':
          if (el.src && window.ektaImages?.[el.src]) {
            ctx.drawImage(window.ektaImages[el.src], x, y, w, h);
          }
          break;

        case 'text':
          const teks = interpolate(el.teks, data);
          ctx.font = `${el.weight || 'normal'} ${el.fontSize * scale}px 'Inter', system-ui`;
          ctx.fillStyle = el.color || '#000';
          ctx.textAlign = el.align || 'left';
          ctx.textBaseline = 'top';

          if (el.align === 'center') {
            ctx.fillText(teks, x + w / 2, y);
          } else if (el.align === 'right') {
            ctx.fillText(teks, x + w, y);
          } else {
            ctx.fillText(teks, x, y);
          }
          break;

        case 'line':
          ctx.strokeStyle = el.stroke || '#000';
          ctx.lineWidth = (el.h || 1) * scale;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + w, y);
          ctx.stroke();
          break;

        case 'photo':
          // Placeholder for kader photo
          ctx.fillStyle = '#1e3a5f';
          const r = (el.radius || 0) * scale;
          roundRect(ctx, x, y, w, h, r);
          ctx.fill();

          // Photo border
          ctx.strokeStyle = 'rgba(255,255,255,0.3)';
          ctx.lineWidth = 1;
          roundRect(ctx, x, y, w, h, r);
          ctx.stroke();

          // Camera icon placeholder
          if (!data?.avatar) {
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            ctx.font = `${14 * scale}px system-ui`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('📷', x + w / 2, y + h / 2);
          }
          break;

        case 'qr':
          if (data?.qrData) {
            drawQR(ctx, data.qrData, x, y, w);
          } else {
            // Placeholder
            ctx.fillStyle = '#fff';
            ctx.fillRect(x, y, w, h);
            ctx.fillStyle = '#000';
            ctx.font = `${10 * scale}px monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('QR CODE', x + w / 2, y + h / 2);
          }
          break;
      }

      ctx.restore();
    });
  }

  // Interpolate template variables
  function interpolate(teks, data) {
    if (!teks || !data) return teks;
    return teks.replace(/\{\{(\w+)\}\}/g, (_, key) => data[key] || '');
  }

  // Draw real QR code using QRCode library
  async function drawQR(ctx, data, x, y, size) {
    // Load QRCode library dynamically
    if (!window.QRCode) {
      await loadQRCodeLibrary();
    }

    // Create offscreen canvas for QR
    const qrCanvas = document.createElement('canvas');
    const qrSize = 256; // High resolution for QR
    qrCanvas.width = qrSize;
    qrCanvas.height = qrSize;
    const qrCtx = qrCanvas.getContext('2d');

    // Generate QR code
    try {
      window.QRCode.toCanvas(qrCanvas, data, {
        width: qrSize,
        margin: 1,
        color: {
          dark: '#000000',
          light: '#ffffff'
        },
        errorCorrectionLevel: 'M'
      });
      // Draw to main canvas
      ctx.drawImage(qrCanvas, x, y, size, size);
    } catch (e) {
      console.error('QR generation failed:', e);
      // Fallback placeholder
      ctx.fillStyle = '#fff';
      ctx.fillRect(x, y, size, size);
      ctx.fillStyle = '#000';
      ctx.font = `${10 * (size/180)}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('QR CODE', x + size / 2, y + size / 2);
    }
  }

  function loadQRCodeLibrary() {
    return new Promise((resolve, reject) => {
      if (window.QRCode) return resolve();
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/qrcode@1.5.3/build/qrcode.min.js';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load QRCode library'));
      document.head.appendChild(script);
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // Tool setup
  function setupTools() {
    // Tool buttons
    document.querySelectorAll('[data-tool]').forEach(btn => {
      btn.addEventListener('click', () => setTool(btn.dataset.tool));
    });

    // Element type buttons
    document.querySelectorAll('[data-add]').forEach(btn => {
      btn.addEventListener('click', () => addElement(btn.dataset.add));
    });

    // Action buttons
    const saveBtn = document.getElementById('ektaSave');
    const previewBtn = document.getElementById('ektaPreview');
    const exportBtn = document.getElementById('ektaExport');
    const approveBtn = document.getElementById('ektaApprove');
    const undoBtn = document.getElementById('ektaUndo');
    const redoBtn = document.getElementById('ektaRedo');
    const batchExportBtn = document.getElementById('ektaBatchExport');

    if (saveBtn) saveBtn.addEventListener('click', saveTemplate);
    if (previewBtn) previewBtn.addEventListener('click', togglePreview);
    if (exportBtn) exportBtn.addEventListener('click', exportPDF);
    if (approveBtn) approveBtn.addEventListener('click', approveTemplate);
    if (undoBtn) undoBtn.addEventListener('click', undo);
    if (redoBtn) redoBtn.addEventListener('click', redo);
    if (batchExportBtn) batchExportBtn.addEventListener('click', batchExport);
  }

  function setTool(tool) {
    document.querySelectorAll('[data-tool]').forEach(b => b.classList.remove('active'));
    const btn = document.querySelector(`[data-tool="${tool}"]`);
    if (btn) btn.classList.add('active');
    state.currentTool = tool;
  }

  function addElement(tipe) {
    const el = {
      id: tipe + '_' + Date.now(),
      tipe,
      x: 10, y: 10, w: 20, h: 10,
      z: 100
    };

    // Defaults by type
    switch (tipe) {
      case 'text':
        el.teks = 'Teks baru';
        el.fontSize = 8;
        el.color = '#000';
        el.weight = 'normal';
        el.align = 'left';
        break;
      case 'image':
        el.src = '';
        break;
      case 'line':
        el.stroke = '#000';
        break;
      case 'rect':
        el.fill = 'rgba(0,0,0,0.1)';
        el.stroke = '#000';
        break;
      case 'circle':
        el.fill = 'rgba(0,0,0,0.1)';
        el.stroke = '#000';
        break;
      case 'bg':
        el.fill = '#0d47a1';
        break;
    }

    pushHistory();
    state.template.elemen.push(el);
    state.selectedElement = el;
    state.isDirty = true;
    renderSampleData();
    updateProperties();
  }

  // Properties panel
  function setupProperties() {
    const panel = document.getElementById('ektaProperties');
    if (!panel) return;

    panel.addEventListener('input', e => {
      if (!state.selectedElement) return;
      const target = e.target;
      const prop = target.dataset.prop;
      if (!prop) return;

      pushHistory();
      const val = target.type === 'number' ? Number(target.value) : target.value;
      state.selectedElement[prop] = val;
      state.isDirty = true;
      renderSampleData();
    });
  }

  function updateProperties() {
    const panel = document.getElementById('ektaProperties');
    if (!panel || !state.selectedElement) {
      if (panel) panel.innerHTML = '<p class="muted">Pilih elemen untuk mengubah properti</p>';
      return;
    }

    const el = state.selectedElement;
    let html = `<h4>${el.tipe.toUpperCase()} — ${el.id}</h4>`;

    const props = {
      x: 'X (%)', y: 'Y (%)', w: 'Lebar (%)', h: 'Tinggi (%)',
      teks: 'Teks', fontSize: 'Ukuran Font', color: 'Warna',
      weight: 'Weight', align: 'Rata', src: 'Sumber Gambar',
      fill: 'Isi', stroke: 'Garis', radius: 'Radius'
    };

    Object.keys(props).forEach(key => {
      if (key in el) {
        const type = (key === 'color' || key === 'fill' || key === 'stroke') ? 'color' :
          (typeof el[key] === 'number' ? 'number' : 'text');
        html += `
          <label>${props[key]}
            <input type="${type}" data-prop="${key}" value="${el[key]}">
          </label>`;
      }
    });

    // Z-index control
    html += `
      <label>Z-Index
        <input type="number" data-prop="z" value="${el.z || 0}" min="0" max="1000">
      </label>
      <button class="btn danger" data-delete="${el.id}">Hapus Elemen</button>
    `;

    panel.innerHTML = html;

    panel.querySelector('[data-delete]')?.addEventListener('click', () => {
      pushHistory();
      state.template.elemen = state.template.elemen.filter(e => e !== el);
      state.selectedElement = null;
      state.isDirty = true;
      renderSampleData();
      updateProperties();
    });
  }

  // History
  function setupHistory() {
    state.history = [JSON.stringify(state.template)];
    state.historyIndex = 0;
  }

  function pushHistory() {
    if (!state.template) return;
    const snap = JSON.stringify(state.template);
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push(snap);
    state.historyIndex = state.history.length - 1;
    if (state.history.length > 50) {
      state.history.shift();
      state.historyIndex--;
    }
    updateHistoryButtons();
  }

  function undo() {
    if (state.historyIndex > 0) {
      state.historyIndex--;
      state.template = JSON.parse(state.history[state.historyIndex]);
      state.selectedElement = null;
      renderSampleData();
      updateProperties();
      updateHistoryButtons();
    }
  }

  function redo() {
    if (state.historyIndex < state.history.length - 1) {
      state.historyIndex++;
      state.template = JSON.parse(state.history[state.historyIndex]);
      state.selectedElement = null;
      renderSampleData();
      updateProperties();
      updateHistoryButtons();
    }
  }

  function updateHistoryButtons() {
    document.getElementById('ektaUndo')?.classList.toggle('disabled', state.historyIndex <= 0);
    document.getElementById('ektaRedo')?.classList.toggle('disabled', state.historyIndex >= state.history.length - 1);
  }

  // Canvas interaction
  function setupCanvasInteraction() {
    const canvas = document.getElementById('ektaCanvas');
    const container = document.getElementById('canvasContainer');

    let isDragging = false;
    let dragStart = { x: 0, y: 0 };
    let elementStart = { x: 0, y: 0 };

    canvas.addEventListener('mousedown', e => {
      const rect = canvas.getBoundingClientRect();
      const scale = canvas.width / rect.width;
      const x = (e.clientX - rect.left) * scale;
      const y = (e.clientY - rect.top) * scale;

      // Check if clicking on element
      const el = hitTest(x, y);
      if (el) {
        state.selectedElement = el;
        updateProperties();
        if (state.currentTool === 'select') {
          isDragging = true;
          dragStart = { x, y };
          elementStart = { x: el.x, y: el.y };
        }
      } else if (state.currentTool === 'select') {
        state.selectedElement = null;
        updateProperties();
      }
      renderSampleData();
    });

    canvas.addEventListener('mousemove', e => {
      if (!isDragging || !state.selectedElement) return;
      const rect = canvas.getBoundingClientRect();
      const scale = canvas.width / rect.width;
      const x = (e.clientX - rect.left) * scale;
      const y = (e.clientY - rect.top) * scale;

      state.selectedElement.x = Math.max(0, Math.min(100 - state.selectedElement.w, elementStart.x + (x - dragStart.x) / scale * 100));
      state.selectedElement.y = Math.max(0, Math.min(100 - state.selectedElement.h, elementStart.y + (y - dragStart.y) / scale * 100));
      state.isDirty = true;
      renderSampleData();
    });

    canvas.addEventListener('mouseup', () => {
      if (isDragging) pushHistory();
      isDragging = false;
    });
  }

  function hitTest(x, y) {
    // Coordinates are in template space (0-100)
    const scale = window.ektaCanvas.width / 100;
    const tx = x / scale;
    const ty = y / scale;

    // Check in reverse z-order (top first)
    const sorted = [...state.template.elemen].sort((a, b) => (b.z || 0) - (a.z || 0));
    for (const el of sorted) {
      if (tx >= el.x && tx <= el.x + el.w && ty >= el.y && ty <= el.y + el.h) {
        return el;
      }
    }
    return null;
  }

  // Sample data for preview
  function renderSampleData() {
    const sample = {
      nama: 'Ahmad Fauzi',
      username: 'ahmad.fauzi',
      jenjang: 'PW Jawa Barat',
      lembaga: 'Pengurus Wilayah Jawa Barat',
      bergabung: '2024-01-15',
      id: 'KDR-2024-001234',
      qrData: 'https://pbpii.or.id/kader/ahmad.fauzi',
      avatar: null
    };
    render(sample);
  }

  // Preview mode
  function togglePreview() {
    state.previewMode = !state.previewMode;
    const btn = document.getElementById('ektaPreview');
    if (btn) btn.textContent = state.previewMode ? 'Edit' : 'Pratinjau';
    document.getElementById('ektaTools')?.classList.toggle('hidden', state.previewMode);
    document.getElementById('ektaProperties')?.classList.toggle('hidden', state.previewMode);
    renderSampleData();
  }

  // Export PDF
  async function exportPDF() {
    if (!state.template) return;

    const { jsPDF } = window.jspdf || await import('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js');

    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: [CR80.mm.w, CR80.mm.h]
    });

    // Render at 300 DPI to offscreen canvas
    const offCanvas = document.createElement('canvas');
    offCanvas.width = CR80.px300.w;
    offCanvas.height = CR80.px300.h;
    const offCtx = offCanvas.getContext('2d');

    // Temporarily swap context
    const origCanvas = window.ektaCanvas;
    const origCtx = window.ektaCtx;
    window.ektaCanvas = offCanvas;
    window.ektaCtx = offCtx;

    // Preload images
    await preloadImages(state.template);
    renderSampleData();

    // Restore
    window.ektaCanvas = origCanvas;
    window.ektaCtx = origCtx;

    // Add to PDF
    const imgData = offCanvas.toDataURL('image/png', 1.0);
    pdf.addImage(imgData, 'PNG', 0, 0, CR80.mm.w, CR80.mm.h);

    pdf.save(`ekt_${state.template.id}_${Date.now()}.pdf`);
  }

  // Batch export - generate PDF for multiple kader
  async function batchExport() {
    if (!state.template || !state.template.approved) {
      showToast('Template harus disetujui sebelum batch export', 'warning');
      return;
    }

    try {
      showToast('Mengambil data kader...', 'ok');
      
      // Fetch approved kader list
      const res = await fetch(API(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ektaKaderList' }),
        credentials: 'include'
      });
      const data = await res.json();
      
      if (!data.ok || !data.kaders || data.kaders.length === 0) {
        showToast('Tidak ada data kader', 'error');
        return;
      }

      const kaders = data.kaders;
      showToast(`Menghasilkan ${kaders.length} kartu...`, 'ok');

      const { jsPDF } = window.jspdf || await import('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js');
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: [CR80.mm.w, CR80.mm.h]
      });

      const offCanvas = document.createElement('canvas');
      offCanvas.width = CR80.px300.w;
      offCanvas.height = CR80.px300.h;
      const offCtx = offCanvas.getContext('2d');

      for (let i = 0; i < kaders.length; i++) {
        const kader = kaders[i];
        const sample = {
          nama: kader.nama || 'Kader PII',
          username: kader.username || '',
          jenjang: kader.jenjang || '',
          lembaga: kader.lembaga || '',
          bergabung: kader.bergabung || '',
          id: kader.id || '',
          qrData: `https://pbpii.or.id/kader/${kader.username || kader.id}`,
          avatar: kader.avatar || null
        };

        // Render to offscreen canvas
        const origCanvas = window.ektaCanvas;
        const origCtx = window.ektaCtx;
        window.ektaCanvas = offCanvas;
        window.ektaCtx = offCtx;

        await preloadImages(state.template);
        render(sample);

        window.ektaCanvas = origCanvas;
        window.ektaCtx = origCtx;

        if (i > 0) pdf.addPage();
        const imgData = offCanvas.toDataURL('image/png', 1.0);
        pdf.addImage(imgData, 'PNG', 0, 0, CR80.mm.w, CR80.mm.h);
        
        // Update progress
        if (i % 10 === 0) {
          showToast(`Progress: ${i + 1}/${kaders.length}`, 'ok');
        }
      }

      pdf.save(`ekt_batch_${state.template.id}_${Date.now()}.pdf`);
      showToast(`Selesai: ${kaders.length} kartu diekspor`, 'ok');
    } catch (e) {
      console.error('Batch export failed:', e);
      showToast('Batch export gagal: ' + e.message, 'error');
    }
  }

  async function preloadImages(template) {
    window.ektaImages = {};
    const images = template.elemen.filter(e => e.tipe === 'image' && e.src);
    for (const el of images) {
      await new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => { window.ektaImages[el.src] = img; resolve(); };
        img.onerror = resolve;
        img.src = el.src;
      });
    }
  }

  // Template management
  async function loadTemplates() {
    try {
      const res = await fetch(API(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ektaTemplateList' }),
        credentials: 'include'
      });
      const data = await res.json();
      if (data.ok) {
        state.templates = data.templates || [];
        if (state.templates.length) {
          loadTemplate(state.templates[0].id);
        } else {
          newTemplate();
        }
        renderTemplateList();
      }
    } catch (e) {
      console.error('Load templates:', e);
      newTemplate();
    }
  }

  function newTemplate() {
    state.template = JSON.parse(JSON.stringify(DEFAULT_TEMPLATE));
    state.template.id = 'template_' + Date.now();
    state.template.nama = 'Template Baru';
    setupHistory();
    renderSampleData();
    updateProperties();
    state.isDirty = false;
  }

  async function loadTemplate(id) {
    try {
      const res = await fetch(API(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ektaTemplateGet', templateId: id }),
        credentials: 'include'
      });
      const data = await res.json();
      if (data.ok && data.template) {
        state.template = data.template;
        setupHistory();
        renderSampleData();
        updateProperties();
        state.isDirty = false;
        
        // Show approve button if template is not approved
        const approveBtn = document.getElementById('ektaApprove');
        if (approveBtn) {
          approveBtn.style.display = state.template.approved ? 'none' : 'flex';
        }
      }
    } catch (e) {
      console.error('Load template:', e);
    }
  }

  async function saveTemplate() {
    if (!state.template) return;

    try {
      const res = await fetch(API(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ektaTemplateSave',
          template: state.template
        }),
        credentials: 'include'
      });
      const data = await res.json();
      if (data.ok) {
        state.template.id = data.templateId;
        state.isDirty = false;
        loadTemplates();
        showToast('Template disimpan');
      }
    } catch (e) {
      console.error('Save template:', e);
      showToast('Gagal menyimpan', 'error');
    }
  }

  async function approveTemplate() {
    if (!state.template || !state.template.id) return;

    try {
      const res = await fetch(API(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ektaTemplateApprove',
          templateId: state.template.id
        }),
        credentials: 'include'
      });
      const data = await res.json();
      if (data.ok) {
        state.template.approved = true;
        state.template.approvedAt = new Date().toISOString();
        const approveBtn = document.getElementById('ektaApprove');
        if (approveBtn) approveBtn.style.display = 'none';
        loadTemplates();
        showToast('Template disetujui & siap pakai');
      }
    } catch (e) {
      console.error('Approve template:', e);
      showToast('Gagal menyetujui', 'error');
    }
  }

  function renderTemplateList() {
    const list = document.getElementById('ektaTemplateList');
    if (!list) return;

    list.innerHTML = state.templates.map(t => `
      <button class="ekta-tpl-item ${state.template?.id === t.id ? 'active' : ''}"
        data-id="${t.id}" ${t.approved ? 'data-approved' : ''}>
        ${t.nama} ${t.approved ? '✓' : ''}
      </button>
    `).join('');

    list.querySelectorAll('[data-id]').forEach(btn => {
      btn.addEventListener('click', () => loadTemplate(btn.dataset.id));
    });
  }

  // Keyboard shortcuts
  function setupKeyboard() {
    document.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
        if (e.key === 's') { e.preventDefault(); saveTemplate(); }
        if (e.key === 'p') { e.preventDefault(); togglePreview(); }
      }
      if (e.key === 'Delete' && state.selectedElement) {
        pushHistory();
        state.template.elemen = state.template.elemen.filter(el => el !== state.selectedElement);
        state.selectedElement = null;
        state.isDirty = true;
        renderSampleData();
        updateProperties();
      }
    });
  }

  // Toast
  function showToast(msg, type = 'ok') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  // Export for global access
  window.EKTAStudio = {
    init,
    render: renderSampleData,
    getTemplate: () => state.template,
    setTemplate: (tpl) => { state.template = tpl; setupHistory(); renderSampleData(); }
  };

  // Auto-init if container exists
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();