// Inicializa os ícones
lucide.createIcons();

document.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("main-canvas");
  const ctx = canvas.getContext("2d");

  let nodes = [];
  let supports = [];
  let pointLoads = [];
  let distLoads = [];
  let horizLoads = [];
  let inclinedLoads = [];
  let lastReactions = null;
  let activeTool = null;
  let selectedNodesForLoad = [];
  let hoveredNode = null;

  const SCALE = 50;
  let GRID_SIZE = 1.0;
  let Y_OFFSET = canvas.parentElement.clientHeight / 2;
  const gridInput = document.getElementById("grid-size-input");

  gridInput.addEventListener("input", () => {
    let val = parseFloat(gridInput.value);
    if (val > 0) {
      GRID_SIZE = val;
      draw();
    }
  });

  function toast(msg, type = "info") {
    const el = document.getElementById("toast");
    const icon = document.getElementById("toast-icon");
    document.getElementById("toast-msg").textContent = msg;
    el.className = `fixed top-6 left-1/2 transform -translate-x-1/2 glass px-6 py-3 rounded-full shadow-xl transition-all duration-300 flex items-center gap-3 z-[60] ${
      type === "error"
        ? "text-red-600"
        : type === "success"
        ? "text-green-600"
        : "text-slate-700"
    }`;
    el.classList.remove("opacity-0", "translate-y-[-20px]");
    icon.innerHTML =
      type === "error"
        ? '<i data-lucide="alert-circle" class="w-5 h-5"></i>'
        : type === "success"
        ? '<i data-lucide="check-circle" class="w-5 h-5"></i>'
        : '<i data-lucide="info" class="w-5 h-5"></i>';
    lucide.createIcons();
    setTimeout(
      () => el.classList.add("opacity-0", "translate-y-[-20px]"),
      3000
    );
  }

  function setActiveTool(tool) {
    selectedNodesForLoad = [];
    document.querySelectorAll(".tool-btn").forEach((btn) => {
      if (btn.dataset.tool === tool) {
        activeTool = tool;
        btn.classList.add("bg-brand-600", "text-white");
        btn.classList.remove("text-slate-400");
      } else {
        btn.classList.remove("bg-brand-600", "text-white");
        btn.classList.add("text-slate-400");
      }
    });
    if (!tool) activeTool = null;
    updatePropertiesPanel(tool);
  }

  function updatePropertiesPanel(tool) {
    const panel = document.getElementById("properties-panel");
    const content = document.getElementById("prop-content");
    if (
      !tool ||
      ["node", "pin-support", "roller-support", "fixed-support"].includes(tool)
    ) {
      panel.classList.add("hidden");
      return;
    }
    panel.classList.remove("hidden");
    let html = "";
    if (tool === "point-load")
      html = `<div><label class="block text-xs font-bold text-slate-500 mb-1">FORÇA VERTICAL (kN)</label><input type="number" id="input-val" value="-10" class="w-full border rounded p-2 text-sm"></div>`;
    else if (tool === "dist-load")
      html = `<div><label class="block text-xs font-bold text-slate-500 mb-1">CARGA (kN/m)</label><input type="number" id="input-val" value="-5" class="w-full border rounded p-2 text-sm"></div>`;
    else if (tool === "horiz-load")
      html = `<div><label class="block text-xs font-bold text-slate-500 mb-1">FORÇA HORIZ. (kN)</label><input type="number" id="input-val" value="10" class="w-full border rounded p-2 text-sm"></div>`;

    if (tool === "inclined-load") {
      html = `
            <div>
                <label class="block text-xs font-bold text-slate-500 mb-1 uppercase">Força Total (kN)</label>
                <input type="number" id="input-val" value="10" class="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-sm font-medium focus:ring-2 focus:ring-brand-500 outline-none transition text-slate-700">
            </div>
            <div class="mt-3">
                <label class="block text-xs font-bold text-slate-500 mb-1 uppercase">Ângulo (Graus)</label>
                <input type="number" id="input-angle" value="45" class="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-sm font-medium focus:ring-2 focus:ring-brand-500 outline-none transition text-slate-700">
            </div>
            <p class="text-[10px] text-slate-400 mt-2 font-medium">0°=Dir, 90°=Cima, 180°=Esq, 270°=Baixo</p>
        `;
    }
    content.innerHTML = html;
  }
  window.closeProperties = () => {
    document.getElementById("properties-panel").classList.add("hidden");
    setActiveTool(null);
  };

  function resizeCanvas() {
    canvas.width = canvas.parentElement.clientWidth;
    canvas.height = canvas.parentElement.clientHeight;
    Y_OFFSET = canvas.height / 2;
    draw();
  }
  function snapToGrid(x) {
    const m = x / SCALE;
    const r = Math.round(m / GRID_SIZE) * GRID_SIZE;
    return Math.abs(m - r) < GRID_SIZE * 0.4 ? r * SCALE : x;
  }
  function getMousePos(evt) {
    const r = canvas.getBoundingClientRect();
    return { x: evt.clientX - r.left, y: evt.clientY - r.top };
  }
  function findNodeAt(x, y) {
    return nodes.find((n) => Math.hypot(x - n.x * SCALE, y - Y_OFFSET) < 15);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Grid
    const step = GRID_SIZE * SCALE;
    const startY = Y_OFFSET % step;
    for (let x = 0; x < canvas.width; x += step) {
      for (let y = startY; y < canvas.height; y += step) {
        ctx.beginPath();
        ctx.fillStyle = Math.abs(y - Y_OFFSET) < 1 ? "#94a3b8" : "#cbd5e1";
        ctx.arc(x, y, 1.5, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    // Axis & Beam
    ctx.beginPath();
    ctx.strokeStyle = "rgba(99, 102, 241, 0.15)";
    ctx.moveTo(0, Y_OFFSET);
    ctx.lineTo(canvas.width, Y_OFFSET);
    ctx.stroke();
    if (nodes.length > 1) {
      const s = [...nodes].sort((a, b) => a.x - b.x);
      ctx.beginPath();
      ctx.moveTo(s[0].x * SCALE, Y_OFFSET);
      ctx.lineTo(s[s.length - 1].x * SCALE, Y_OFFSET);
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s[0].x * SCALE, Y_OFFSET);
      ctx.lineTo(s[s.length - 1].x * SCALE, Y_OFFSET);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // Supports
    supports.forEach((sup) => {
      const n = nodes.find((n) => n.id === sup.nodeId);
      if (!n) return;
      const x = n.x * SCALE;
      ctx.fillStyle = "#4f46e5";
      ctx.strokeStyle = "#312e81";
      ctx.lineWidth = 2;
      if (sup.type === "pin" || sup.type === "roller") {
        ctx.beginPath();
        ctx.moveTo(x, Y_OFFSET + 4);
        ctx.lineTo(x - 12, Y_OFFSET + 24);
        ctx.lineTo(x + 12, Y_OFFSET + 24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (sup.type === "roller") {
          ctx.beginPath();
          ctx.moveTo(x - 15, Y_OFFSET + 28);
          ctx.lineTo(x + 15, Y_OFFSET + 28);
          ctx.strokeStyle = "#4f46e5";
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(x - 8, Y_OFFSET + 28, 3, 0, 2 * Math.PI);
          ctx.fillStyle = "#fff";
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(x + 8, Y_OFFSET + 28, 3, 0, 2 * Math.PI);
          ctx.fillStyle = "#fff";
          ctx.fill();
          ctx.stroke();
        }
      } else if (sup.type === "fixed") {
        ctx.fillStyle = "#334155";
        ctx.fillRect(x - 4, Y_OFFSET - 25, 8, 50);
        ctx.strokeStyle = "#64748b";
        ctx.strokeRect(x - 4, Y_OFFSET - 25, 8, 50);
      }
    });
    // Nodes
    nodes.forEach((n) => {
      ctx.beginPath();
      const h = hoveredNode && hoveredNode.id === n.id;
      const s = selectedNodesForLoad.includes(n.id);
      ctx.arc(n.x * SCALE, Y_OFFSET, h || s ? 7 : 4, 0, 2 * Math.PI);
      ctx.fillStyle = s ? "#ef4444" : h ? "#6366f1" : "#fff";
      ctx.fill();
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#64748b";
      ctx.font = "10px Inter";
      ctx.textAlign = "center";
      ctx.fillText(`${n.x.toFixed(1)}m`, n.x * SCALE, Y_OFFSET - 15);
    });
    // Loads
    drawLoads();
    // Reactions
    if (lastReactions) drawReactions();
  }

  function drawArrow(x, y, len, label, color) {
    const endY = y + len;
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.moveTo(x, y);
    ctx.lineTo(x, endY);
    ctx.stroke();
    ctx.beginPath();
    ctx.fillStyle = color;
    if (len > 0) {
      ctx.moveTo(x, endY);
      ctx.lineTo(x - 4, endY - 8);
      ctx.lineTo(x + 4, endY - 8);
    } else {
      ctx.moveTo(x, endY);
      ctx.lineTo(x - 4, endY + 8);
      ctx.lineTo(x + 4, endY + 8);
    }
    ctx.fill();
    if (label) {
      ctx.font = "bold 11px Inter";
      ctx.textAlign = "center";
      ctx.fillText(label, x, len > 0 ? y - 10 : y + 15);
    }
  }

  // --- LOGICA PRINCIPAL DE DESENHO DAS REAÇÕES ---
  function drawReactions() {
    ctx.save();
    Object.keys(lastReactions).forEach((key) => {
      const r = lastReactions[key];
      const node = nodes.find((n) => n.id === r.nodeId);
      if (!node) return;

      const x = node.x * SCALE;
      const val = r.value;
      if (Math.abs(val) < 0.001) return; // Ignora zeros

      // Cor para reações: Verde Esmeralda
      const color = "#10b981";
      const labelText = `${val.toFixed(2)} kN`;

      // Reações Verticais (Fy) - Podem vir com nomes diferentes dependendo do solver
      if (
        key.includes("force_y") ||
        key.includes("force_pin_y") ||
        key.includes("force_roller")
      ) {
        // Se val > 0 (para cima), seta começa embaixo e aponta para o apoio
        const isUp = val > 0;
        const arrowStart = Y_OFFSET + (isUp ? 60 : -60);
        const arrowEnd = Y_OFFSET + (isUp ? 25 : -25);

        // Desenha haste
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.moveTo(x, arrowStart);
        ctx.lineTo(x, arrowEnd);
        ctx.stroke();

        // Desenha ponta
        ctx.beginPath();
        ctx.fillStyle = color;
        if (isUp) {
          ctx.moveTo(x, arrowEnd);
          ctx.lineTo(x - 6, arrowEnd + 10);
          ctx.lineTo(x + 6, arrowEnd + 10);
        } else {
          ctx.moveTo(x, arrowEnd);
          ctx.lineTo(x - 6, arrowEnd - 10);
          ctx.lineTo(x + 6, arrowEnd - 10);
        }
        ctx.fill();

        // Desenha Tag de Valor
        drawTag(x, arrowStart + (isUp ? 15 : -15), labelText, color);
      }
      // Reações Horizontais (Fx)
      else if (key.includes("force_x") || key.includes("force_pin_x")) {
        const isRight = val > 0;
        const arrowStart = x + (isRight ? -60 : 60);
        const arrowEnd = x + (isRight ? -15 : 15);

        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.moveTo(arrowStart, Y_OFFSET);
        ctx.lineTo(arrowEnd, Y_OFFSET);
        ctx.stroke();

        ctx.beginPath();
        ctx.fillStyle = color;
        if (isRight) {
          ctx.moveTo(arrowEnd, Y_OFFSET);
          ctx.lineTo(arrowEnd - 10, Y_OFFSET - 6);
          ctx.lineTo(arrowEnd - 10, Y_OFFSET + 6);
        } else {
          ctx.moveTo(arrowEnd, Y_OFFSET);
          ctx.lineTo(arrowEnd + 10, Y_OFFSET - 6);
          ctx.lineTo(arrowEnd + 10, Y_OFFSET + 6);
        }
        ctx.fill();

        drawTag(arrowStart, Y_OFFSET + 20, labelText, color);
      }
      // Momento (M)
      else if (key.includes("moment")) {
        const radius = 35;
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        // Arco simples
        ctx.arc(x, Y_OFFSET, radius, Math.PI, 0);
        ctx.stroke();
        // Ponta indicadora (bola)
        ctx.beginPath();
        ctx.fillStyle = color;
        ctx.arc(x + radius, Y_OFFSET, 5, 0, 2 * Math.PI);
        ctx.fill();

        drawTag(x, Y_OFFSET - 45, `${val.toFixed(2)} kNm`, color);
      }
    });
    ctx.restore();
  }

  function drawTag(x, y, text, color) {
    ctx.font = "bold 11px Inter";
    const w = ctx.measureText(text).width + 12;
    const h = 22;
    ctx.fillStyle = "white";
    ctx.shadowColor = "rgba(0,0,0,0.1)";
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 4);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }

  function drawLoads() {
    pointLoads.forEach((l) => {
      const n = nodes.find((x) => x.id === l.nodeId);
      if (n)
        drawArrow(
          n.x * SCALE,
          Y_OFFSET - (l.value < 0 ? 40 : -40),
          l.value < 0 ? 40 : -40,
          `${Math.abs(l.value)}`,
          "#ef4444"
        );
    });
    horizLoads.forEach((l) => {
      const n = nodes.find((x) => x.id === l.nodeId);
      if (n) {
        const x = n.x * SCALE;
        const dir = l.value > 0 ? 1 : -1;
        ctx.beginPath();
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 2;
        ctx.moveTo(x, Y_OFFSET);
        ctx.lineTo(x + 40 * dir, Y_OFFSET);
        ctx.stroke();
        ctx.fillStyle = "#f97316";
        ctx.font = "bold 11px Inter";
        ctx.fillText(`${l.value}kN`, x + 20 * dir, Y_OFFSET - 10);
      }
    });
    distLoads.forEach((l) => {
      const n1 = nodes.find((x) => x.id === l.startNodeId);
      const n2 = nodes.find((x) => x.id === l.endNodeId);
      if (n1 && n2) {
        const x1 = n1.x * SCALE;
        const x2 = n2.x * SCALE;
        const h = l.value < 0 ? 30 : -30;
        ctx.fillStyle = "rgba(239,68,68,0.1)";
        ctx.fillRect(x1, Y_OFFSET - h, x2 - x1, h);
        ctx.strokeStyle = "#ef4444";
        ctx.strokeRect(x1, Y_OFFSET - h, x2 - x1, h);
        for (let ix = x1 + 10; ix < x2; ix += 20) {
          ctx.beginPath();
          ctx.moveTo(ix, Y_OFFSET - h);
          ctx.lineTo(ix, Y_OFFSET);
          ctx.stroke();
        }
        ctx.fillStyle = "#ef4444";
        ctx.textAlign = "center";
        ctx.font = "bold 11px Inter";
        ctx.fillText(
          `${Math.abs(l.value)}kN/m`,
          x1 + (x2 - x1) / 2,
          Y_OFFSET - h - 5
        );
      }
    });

    inclinedLoads.forEach((l) => {
      const n = nodes.find((x) => x.id === l.nodeId);
      if (n) {
        const x = n.x * SCALE;
        const y = Y_OFFSET;
        const rad = (l.angle * Math.PI) / 180; // Converte para radianos
        const len = 50; // Comprimento visual da seta

        // Calcula o ponto de início da seta (para a ponta tocar no nó)
        // Nota: Math.cos/sin usam o círculo trigonométrico padrão.
        // No Canvas Y cresce para baixo, então invertemos o Y no seno visualmente se necessário.
        // Vamos assumir a convenção padrão de engenharia para o desenho:
        // A seta aponta PARA o nó.

        // Ponto final da seta (no nó) = (x, y)
        // Ponto inicial da seta = (x - len*cos, y + len*sin) -> Inversão de sinal no Y do canvas

        const startX = x - len * Math.cos(rad);
        const startY = y + len * Math.sin(rad); // + porque Y é invertido no canvas

        ctx.beginPath();
        ctx.strokeStyle = "#8b5cf6"; // Roxo para diferenciar
        ctx.lineWidth = 2;
        ctx.moveTo(startX, startY);
        ctx.lineTo(x, y);
        ctx.stroke();

        // Cabeça da seta (rotacionada)
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-rad); // Rotaciona o contexto para desenhar a ponta reta
        ctx.beginPath();
        ctx.fillStyle = "#8b5cf6";
        ctx.moveTo(0, 0);
        ctx.lineTo(-10, -4);
        ctx.lineTo(-10, 4);
        ctx.fill();
        ctx.restore();

        // Label
        ctx.fillStyle = "#8b5cf6";
        ctx.font = "bold 11px Inter";
        ctx.fillText(`${l.value}kN ${l.angle}°`, startX, startY - 5);
      }
    });
  }

  canvas.addEventListener("mousemove", (e) => {
    const pos = getMousePos(e);
    hoveredNode = findNodeAt(pos.x, pos.y);
    if (activeTool === "node") {
      const sx = snapToGrid(pos.x);
      draw();
      ctx.beginPath();
      ctx.arc(sx, Y_OFFSET, 5, 0, 2 * Math.PI);
      ctx.strokeStyle = "rgba(99,102,241,0.5)";
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#4f46e5";
      ctx.font = "bold 10px Inter";
      ctx.fillText(`${(sx / SCALE).toFixed(2)}m`, sx, Y_OFFSET - 20);
    } else draw();
  });

  canvas.addEventListener("click", (e) => {
    const pos = getMousePos(e);
    const node = findNodeAt(pos.x, pos.y);
    lastReactions = null;
    document
      .getElementById("results-drawer")
      .classList.add("translate-y-[120%]");
    if (activeTool === "node") {
      const sx = snapToGrid(pos.x);
      const mx = parseFloat((sx / SCALE).toFixed(2));
      if (!nodes.some((n) => Math.abs(n.x - mx) < 0.01)) {
        nodes.push({ id: Date.now(), x: mx });
        nodes.sort((a, b) => a.x - b.x);
        toast("Nó adicionado");
      }
    } else if (
      ["pin-support", "roller-support", "fixed-support"].includes(activeTool)
    ) {
      if (node) {
        supports = supports.filter((s) => s.nodeId !== node.id);
        supports.push({
          nodeId: node.id,
          type: activeTool.replace("-support", ""),
        });
        toast("Apoio ok");
      }
    } else if (activeTool === "point-load" && node) {
      pointLoads.push({
        nodeId: node.id,
        value: parseFloat(document.getElementById("input-val").value),
      });
      toast("Carga ok");
    } else if (activeTool === "horiz-load" && node) {
      horizLoads.push({
        nodeId: node.id,
        value: parseFloat(document.getElementById("input-val").value),
      });
      toast("Carga H ok");
    } else if (activeTool === "inclined-load" && node) {
      const val = parseFloat(document.getElementById("input-val").value);
      const ang = parseFloat(document.getElementById("input-angle").value);
      inclinedLoads.push({ nodeId: node.id, value: val, angle: ang });
      toast("Carga inclinada ok");
    } else if (activeTool === "dist-load" && node) {
      if (!selectedNodesForLoad.includes(node.id)) {
        selectedNodesForLoad.push(node.id);
        if (selectedNodesForLoad.length === 2) {
          const n1 = nodes.find((n) => n.id === selectedNodesForLoad[0]);
          const n2 = nodes.find((n) => n.id === selectedNodesForLoad[1]);
          distLoads.push({
            startNodeId: n1.x < n2.x ? n1.id : n2.id,
            endNodeId: n1.x > n2.x ? n1.id : n2.id,
            value: parseFloat(document.getElementById("input-val").value),
          });
          selectedNodesForLoad = [];
          toast("Distribuída ok");
          setActiveTool(null);
        } else toast("Selecione o fim");
      }
    }
    draw();
  });

  document
    .querySelectorAll(".tool-btn")
    .forEach((btn) =>
      btn.addEventListener("click", () => setActiveTool(btn.dataset.tool))
    );
  document.getElementById("reset-btn").addEventListener("click", () => {
    nodes = [];
    supports = [];
    pointLoads = [];
    distLoads = [];
    horizLoads = [];
    inclinedLoads = [];
    lastReactions = null;
    draw();
    toast("Limpo");
  });

  // --- ENGINE ---
  function solveIsostaticBeam() {
    const f = supports.find((s) => s.type === "fixed");
    if (f && supports.length === 1) return solveFixed(f);
    const p = supports.find((s) => s.type === "pin");
    const r = supports.find((s) => s.type === "roller");
    if (p && r && supports.length === 2) return solvePinRoller(p, r);
    toast("Estrutura inválida", "error");
    return null;
  }
  function solveFixed(fixed) {
    const fn = nodes.find((n) => n.id === fixed.nodeId);
    let ry = 0,
      m = 0,
      rx = 0;
    pointLoads.forEach((l) => {
      ry -= l.value;
      m -= l.value * (nodes.find((n) => n.id === l.nodeId).x - fn.x);
    });
    distLoads.forEach((l) => {
      const n1 = nodes.find((n) => n.id === l.startNodeId);
      const n2 = nodes.find((n) => n.id === l.endNodeId);
      const len = Math.abs(n2.x - n1.x);
      const tf = l.value * len;
      ry -= tf;
      m -= tf * ((n1.x + n2.x) / 2 - fn.x);
    });
    inclinedLoads.forEach((l) => {
      const n = nodes.find((node) => node.id === l.nodeId);
      const rad = (l.angle * Math.PI) / 180;
      const Fx = l.value * Math.cos(rad);
      const Fy = l.value * Math.sin(rad);

      rx -= Fx; // Equilibrio X
      ry -= Fy; // Equilibrio Y
      m -= Fy * (n.x - fn.x); // Momento gerado pela componente vertical
      // Nota: Componente horizontal não gera momento em viga alinhada ao eixo
    });
    horizLoads.forEach((l) => (rx -= l.value));
    return {
      reaction_force_y: { nodeId: fn.id, value: ry },
      reaction_force_x: { nodeId: fn.id, value: rx },
      reaction_moment: { nodeId: fn.id, value: m },
    };
  }
  function solvePinRoller(pin, roller) {
    const pn = nodes.find((n) => n.id === pin.nodeId);
    const rn = nodes.find((n) => n.id === roller.nodeId);
    let mPin = 0,
      fy = 0,
      fx = 0;
    pointLoads.forEach((l) => {
      const n = nodes.find((n) => n.id === l.nodeId);
      mPin += l.value * (n.x - pn.x);
      fy += l.value;
    });
    distLoads.forEach((l) => {
      const n1 = nodes.find((n) => n.id === l.startNodeId);
      const n2 = nodes.find((n) => n.id === l.endNodeId);
      const len = Math.abs(n2.x - n1.x);
      const tf = l.value * len;
      mPin += tf * ((n1.x + n2.x) / 2 - pn.x);
      fy += tf;
    });
    horizLoads.forEach((l) => (fx += l.value));

    inclinedLoads.forEach((l) => {
      const n = nodes.find((node) => node.id === l.nodeId);
      const rad = (l.angle * Math.PI) / 180;
      const Fx = l.value * Math.cos(rad);
      const Fy = l.value * Math.sin(rad);

      mPin += Fy * (n.x - pn.x);
      fy += Fy;
      fx += Fx;
    });

    const dist = rn.x - pn.x;
    if (Math.abs(dist) < 1e-6) return null;
    const rRy = -mPin / dist;
    const pRy = -fy - rRy;
    const pRx = -fx;
    return {
      reaction_force_pin_y: { nodeId: pn.id, value: pRy },
      reaction_force_pin_x: { nodeId: pn.id, value: pRx },
      reaction_force_roller: { nodeId: rn.id, value: rRy },
    };
  }
  function calcDiagrams(reac) {
    if (!reac) return null;
    const sNodes = [...nodes].sort((a, b) => a.x - b.x);
    const end = sNodes[sNodes.length - 1].x;
    const data = [];
    for (let x = sNodes[0].x; x <= end; x += 0.05) {
      let v = 0,
        n = 0,
        m = 0;
      // Reactions
      const pin = supports.find((s) => s.type === "pin");
      const roller = supports.find((s) => s.type === "roller");
      const fixed = supports.find((s) => s.type === "fixed");
      if (pin) {
        const pn = nodes.find((no) => no.id === pin.nodeId);
        if (x >= pn.x) {
          v += reac.reaction_force_pin_y?.value || 0;
          n += reac.reaction_force_pin_x?.value || 0;
        }
        m += (reac.reaction_force_pin_y?.value || 0) * Math.max(0, x - pn.x);
      }
      if (roller) {
        const rn = nodes.find((no) => no.id === roller.nodeId);
        if (x >= rn.x) v += reac.reaction_force_roller?.value || 0;
        m += (reac.reaction_force_roller?.value || 0) * Math.max(0, x - rn.x);
      }
      if (fixed) {
        const fn = nodes.find((no) => no.id === fixed.nodeId);
        if (x >= fn.x) {
          v += reac.reaction_force_y?.value || 0;
          n += reac.reaction_force_x?.value || 0;
        }
        m += (reac.reaction_force_y?.value || 0) * Math.max(0, x - fn.x);
        m += reac.reaction_moment?.value || 0;
      }
      // Loads
      pointLoads.forEach((l) => {
        const no = nodes.find((n) => n.id === l.nodeId);
        if (x >= no.x) {
          v += l.value;
          m += l.value * (x - no.x);
        }
      });
      horizLoads.forEach((l) => {
        const no = nodes.find((n) => n.id === l.nodeId);
        if (x >= no.x) n += l.value;
      });
      distLoads.forEach((l) => {
        const n1 = nodes.find((n) => n.id === l.startNodeId);
        const n2 = nodes.find((n) => n.id === l.endNodeId);
        if (x >= n1.x) {
          const eff = Math.min(x, n2.x) - n1.x;
          if (eff > 0) {
            v += l.value * eff;
            m += l.value * eff * (x - (n1.x + eff / 2));
          }
        }
      });

      inclinedLoads.forEach((l) => {
        const no = nodes.find((node) => node.id === l.nodeId);
        const rad = (l.angle * Math.PI) / 180;
        const Fx = l.value * Math.cos(rad);
        const Fy = l.value * Math.sin(rad);

        if (x >= no.x) {
          v += Fy; // Cortante soma componente vertical
          n += Fx; // Axial soma componente horizontal
          m += Fy * (x - no.x); // Momento soma componente vertical * braço
        }
      });

      data.push({ x, V: v, N: n, M: m });
    }
    return data;
  }

  let charts = {};
  function updateChart(id, labels, data, label, color) {
    const ctx = document.getElementById(id).getContext("2d");
    if (charts[id]) charts[id].destroy();
    const grad = ctx.createLinearGradient(0, 0, 0, 300);
    grad.addColorStop(0, color);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    charts[id] = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label,
            data,
            borderColor: color,
            backgroundColor: grad,
            fill: true,
            pointRadius: 0,
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { mode: "index", intersect: false },
        },
        scales: {
          x: { display: true, grid: { display: false } },
          y: {
            grid: { borderDash: [5, 5] },
            reverse: id === "moment-chart",
          },
        },
        interaction: { mode: "nearest", axis: "x", intersect: false },
      },
    });
  }

  document.getElementById("calculate-btn").addEventListener("click", () => {
    const r = solveIsostaticBeam();
    if (r) {
      lastReactions = r;
      draw();
      const d = calcDiagrams(r);
      document
        .getElementById("results-drawer")
        .classList.remove("translate-y-[120%]");
      const lbls = d.map((i) => i.x.toFixed(2));
      updateChart(
        "shear-chart",
        lbls,
        d.map((i) => i.V),
        "V (kN)",
        "#06b6d4"
      );
      updateChart(
        "moment-chart",
        lbls,
        d.map((i) => i.M),
        "M (kNm)",
        "#ec4899"
      );
      updateChart(
        "axial-chart",
        lbls,
        d.map((i) => i.N),
        "N (kN)",
        "#8b5cf6"
      );
      document.getElementById("gemini-explain-btn").classList.remove("hidden");
      toast("Calculado!", "success");
    }
  });
  document
    .getElementById("close-drawer")
    .addEventListener("click", () =>
      document
        .getElementById("results-drawer")
        .classList.add("translate-y-[120%]")
    );

  // --- GEMINI INTEGRATION ---
  const geminiModal = document.getElementById("gemini-modal");
  const geminiBtn = document.getElementById("gemini-explain-btn");
  const geminiClose = document.getElementById("gemini-modal-close");
  const geminiContent = document.getElementById("gemini-modal-content");
  const geminiLoading = document.getElementById("gemini-loading");

  geminiBtn.addEventListener("click", () => {
    geminiModal.classList.remove("hidden");
    setTimeout(() => {
      geminiModal.classList.remove("opacity-0");
      document
        .getElementById("gemini-modal-panel")
        .classList.remove("scale-95");
      document.getElementById("gemini-modal-panel").classList.add("scale-100");
    }, 10);
    geminiLoading.classList.remove("hidden");
    geminiContent.innerHTML = "";
    callGeminiAPI();
  });

  function closeGemini() {
    geminiModal.classList.add("opacity-0");
    document.getElementById("gemini-modal-panel").classList.remove("scale-100");
    document.getElementById("gemini-modal-panel").classList.add("scale-95");
    setTimeout(() => geminiModal.classList.add("hidden"), 300);
  }
  geminiClose.addEventListener("click", closeGemini);

  // Lógica de Exportação para PDF (Melhorada)
  document.getElementById("export-btn").addEventListener("click", () => {
    const element = document.getElementById("gemini-modal-content");

    // Muda o ícone para 'carregando'
    const btn = document.getElementById("export-btn");
    const originalContent = btn.innerHTML;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Gerando...`;
    lucide.createIcons();

    const opt = {
      margin: [15, 15, 15, 15], // Margens maiores para ficar elegante
      filename: `Relatorio_EngiFrame_${
        new Date().toISOString().split("T")[0]
      }.pdf`,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, letterRendering: true },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
    };

    html2pdf()
      .set(opt)
      .from(element)
      .save()
      .then(() => {
        btn.innerHTML = originalContent;
        lucide.createIcons();
        toast("Relatório salvo com sucesso!", "success");
      })
      .catch((err) => {
        console.error(err);
        btn.innerHTML = originalContent;
        lucide.createIcons();
        toast("Erro ao salvar PDF", "error");
      });
  });

  async function callGeminiAPI() {
    const apiKey = GEMINI_API_KEY;

    if (!apiKey) {
      geminiLoading.classList.add("hidden");
      geminiContent.innerHTML = `<div class="text-center py-10"><h3 class="text-lg font-bold text-slate-800">API Key Necessária</h3><p class="text-slate-600 mb-4">Insira sua chave do Gemini no código.</p></div>`;
      lucide.createIcons();
      return;
    }

    const modelName = "gemini-2.5-flash";
    const apiUrl = `https://generativelanguage.googleapis.com/v1/models/${modelName}:generateContent?key=${apiKey}`;

    const systemInstructionText =
      "Você é um tutor de engenharia civil. Explique os resultados de forma didática. Use notação LaTeX para fórmulas (entre $$).";

    const sortedNodes = [...nodes].sort((a, b) => a.x - b.x);
    let userQuery = `Analise a viga:\nComprimento: ${
      sortedNodes[sortedNodes.length - 1].x - sortedNodes[0].x
    }m\n`;
    // ... (restante da construção da string userQuery igual ao anterior) ...
    supports.forEach((s) => {
      const n = nodes.find((x) => x.id === s.nodeId);
      userQuery += `- Apoio ${s.type} em x=${n.x}m\n`;
    });
    pointLoads.forEach((l) => {
      const n = nodes.find((x) => x.id === l.nodeId);
      userQuery += `- Pontual ${l.value}kN em x=${n.x}m\n`;
    });
    distLoads.forEach((l) => {
      const n1 = nodes.find((x) => x.id === l.startNodeId);
      const n2 = nodes.find((x) => x.id === l.endNodeId);
      userQuery += `- Distribuída ${l.value}kN/m de ${n1.x}m a ${n2.x}m\n`;
    });

    inclinedLoads.forEach((l) => {
      const n = nodes.find((x) => x.id === l.nodeId);
      userQuery += `- Carga Inclinada ${l.value}kN a ${l.angle}° em x=${n.x}m\n`;
    });
    Object.keys(lastReactions).forEach(
      (k) => (userQuery += `- ${k}: ${lastReactions[k].value.toFixed(2)}\n`)
    );

    const finalQuery = `${systemInstructionText}\n\n--- DADOS DA ESTRUTURA ---\n${userQuery}`;

    try {
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: finalQuery }] }] }),
      });

      const result = await response.json();
      geminiLoading.classList.add("hidden");

      if (result.error) throw new Error(result.error.message);

      const rawText = result.candidates[0].content.parts[0].text;

      // --- CRIAÇÃO DO CABEÇALHO DO RELATÓRIO ---
      const date = new Date();
      const dateStr = date.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      });
      const timeStr = date.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      });

      const reportHeader = `
        <div class="mb-8 pb-6 border-b-2 border-slate-100 flex justify-between items-start bg-slate-50 p-6 rounded-xl">
            <div class="flex gap-4">
                <div class="h-12 w-12 bg-brand-600 rounded-lg flex items-center justify-center text-white shadow-lg shadow-brand-500/30">
                    <i data-lucide="activity" class="w-7 h-7"></i>
                </div>
                <div>
                    <h1 class="text-2xl font-bold text-slate-800 tracking-tight">Relatório de Análise</h1>
                    <p class="text-sm text-brand-600 font-medium">EngiFrame Pro AI</p>
                </div>
            </div>
            <div class="text-right">
                <div class="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Gerado em</div>
                <p class="text-sm font-semibold text-slate-700">${dateStr}</p>
                <p class="text-xs text-slate-500">${timeStr}</p>
            </div>
        </div>
      `;

      // Combina o cabeçalho com o texto da IA
      geminiContent.innerHTML =
        reportHeader +
        `<div class="px-2 text-justify leading-relaxed text-slate-700">${marked.parse(
          rawText
        )}</div>`;

      // Renderiza ícones e matemática
      lucide.createIcons();
      renderMathInElement(geminiContent, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
          { left: "\\(", right: "\\)", display: false },
          { left: "\\[", right: "\\]", display: true },
        ],
        throwOnError: false,
      });
    } catch (err) {
      geminiLoading.classList.add("hidden");
      geminiContent.innerHTML = `<p class="text-red-500">Erro na IA: ${err.message}</p>`;
    }
  }
  // --- EXPORT TO PDF LOGIC (CORRIGIDO PARA EVITAR DOWNLOAD DUPLO) ---
  const exportBtn = document.getElementById("export-btn");

  // Usamos .onclick em vez de addEventListener para garantir que só exista UM comando
  exportBtn.onclick = () => {
    const element = document.getElementById("gemini-modal-content");

    // Salva o conteúdo original para restaurar depois
    const originalContent = `<i data-lucide="download" class="w-4 h-4"></i> PDF`;

    // 1. Estado de Carregamento (Evita múltiplos cliques)
    if (exportBtn.disabled) return; // Trava de segurança extra
    exportBtn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Gerando...`;
    exportBtn.disabled = true;
    lucide.createIcons();

    const opt = {
      margin: [15, 15, 15, 15],
      filename: `Relatorio_EngiFrame_${
        new Date().toISOString().split("T")[0]
      }.pdf`,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        logging: false,
        letterRendering: true,
        scrollY: 0,
      },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
    };

    // Pequeno delay para a UI atualizar antes de travar o processamento
    setTimeout(() => {
      html2pdf()
        .set(opt)
        .from(element)
        .save()
        .then(() => {
          toast("Relatório salvo com sucesso!", "success");
        })
        .catch((err) => {
          console.error("Erro PDF:", err);
          toast("Erro ao gerar PDF", "error");
        })
        .finally(() => {
          // Restaura o botão
          exportBtn.innerHTML = originalContent;
          exportBtn.disabled = false;
          lucide.createIcons();
        });
    }, 100);
  };

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
});
