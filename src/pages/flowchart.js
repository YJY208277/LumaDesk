import { store } from '../store.js';
import { icon } from '../icons.js';
import { escapeHTML, formatDateCN, nowISO, uid } from '../utils.js';
import { confirmDialog, showToast } from '../ui.js';

let selectedNodeId = null;
let selectedEdgeId = null;
let connectFromId = null;
let zoom = 1;
const CENTER = { x: 500, y: 380 };
const NODE_TYPES = [
  { id: 'start', label: '开始 / 结束', short: '起止' },
  { id: 'process', label: '处理步骤', short: '处理' },
  { id: 'decision', label: '条件判断', short: '判断' },
  { id: 'end', label: '结束', short: '结束' }
];
const TYPE_LABELS = { start: '开始', end: '结束', process: '处理', decision: '判断' };

function viewBox() {
  const width = 1000 / zoom;
  const height = 760 / zoom;
  return `${CENTER.x - width / 2} ${CENTER.y - height / 2} ${width} ${height}`;
}

function nodeSize(node) {
  if (node.type === 'start' || node.type === 'end') return { width: 142, height: 44 };
  if (node.type === 'decision') return { width: 158, height: 66 };
  return { width: 180, height: 48 };
}

function fitLabel(text, maxUnits) {
  const chars = Array.from(String(text || ''));
  let units = 0;
  let result = '';
  for (const char of chars) {
    const weight = /[\u2e80-\uffff]/.test(char) ? 2 : 1;
    if (units + weight > maxUnits) return `${result.trim()}…`;
    result += char;
    units += weight;
  }
  return result;
}

function nodeAt(node) {
  const box = nodeSize(node);
  return { ...box, x: CENTER.x + node.x, y: CENTER.y + node.y };
}

function edgeGeometry(fromNode, toNode) {
  const from = nodeAt(fromNode);
  const to = nodeAt(toNode);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy) || 1;
  const ux = dx / distance;
  const uy = dy / distance;
  const fromScale = Math.min(
    Math.abs(ux) > 0.001 ? from.width / 2 / Math.abs(ux) : Infinity,
    Math.abs(uy) > 0.001 ? from.height / 2 / Math.abs(uy) : Infinity
  );
  const toScale = Math.min(
    Math.abs(ux) > 0.001 ? to.width / 2 / Math.abs(ux) : Infinity,
    Math.abs(uy) > 0.001 ? to.height / 2 / Math.abs(uy) : Infinity
  );
  const start = { x: from.x + ux * fromScale, y: from.y + uy * fromScale };
  const end = { x: to.x - ux * toScale, y: to.y - uy * toScale };
  return {
    start,
    end,
    d: `M ${start.x} ${start.y} C ${start.x + dx * 0.28} ${start.y + dy * 0.1}, ${end.x - dx * 0.28} ${end.y - dy * 0.1}, ${end.x} ${end.y}`,
    labelX: (start.x + end.x) / 2,
    labelY: (start.y + end.y) / 2
  };
}

function edgesMarkup(flow, selectedId) {
  const byId = new Map(flow.nodes.map((node) => [node.id, node]));
  return (flow.edges || []).map((edge) => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) return '';
    const geometry = edgeGeometry(from, to);
    const active = selectedId === edge.id;
    return `<g class="flow-edge-group">
      <title>${escapeHTML(from.text || '未命名')} → ${escapeHTML(to.text || '未命名')}</title>
      <path class="flow-edge-hit" d="${geometry.d}" data-flow-edge="${escapeHTML(edge.id)}"></path>
      <path class="flow-edge${active ? ' is-selected' : ''}" d="${geometry.d}" marker-end="url(#flow-arrow)"></path>
      ${edge.label ? `<text class="flow-edge-label" x="${geometry.labelX}" y="${geometry.labelY - 7}" text-anchor="middle">${escapeHTML(edge.label)}</text>` : ''}
    </g>`;
  }).join('');
}

function nodeMarkup(node, selected, connecting) {
  const { width, height } = nodeSize(node);
  const isSelected = selected === node.id;
  const isStart = node.type === 'start';
  const isEnd = node.type === 'end';
  const isDecision = node.type === 'decision';
  const maxUnits = isStart || isEnd ? 19 : isDecision ? 22 : 25;
  const label = fitLabel(node.text || '未命名步骤', maxUnits);
  const x = CENTER.x + node.x;
  const y = CENTER.y + node.y;
  const shape = isDecision
    ? `<polygon class="flow-node-bg" points="0,${-height / 2} ${width / 2},0 0,${height / 2} ${-width / 2},0" fill="#fbf2e2" stroke="#c0955e" stroke-width="1.7" filter="url(#flow-node-shadow)"></polygon>`
    : `<rect class="flow-node-bg" x="${-width / 2}" y="${-height / 2}" width="${width}" height="${height}" rx="${isStart || isEnd ? height / 2 : 13}" fill="${isStart ? '#3f6654' : isEnd ? '#b6735f' : '#fffdf8'}" stroke="${isStart ? 'rgba(255,255,255,.22)' : isEnd ? 'rgba(255,255,255,.22)' : isDecision ? '#c0955e' : '#6f8d77'}" stroke-width="1.6" filter="url(#flow-node-shadow)"></rect>`;
  return `<g class="flow-node flow-node-${node.type}${isSelected ? ' is-selected' : ''}${connecting ? ' is-connectable' : ''}" data-flow-node="${escapeHTML(node.id)}" transform="translate(${x} ${y})">
    ${shape}
    <text id="flow-node-text-${escapeHTML(node.id)}" class="flow-node-text" y="1" text-anchor="middle" dominant-baseline="central" fill="${isStart || isEnd ? '#fffdf7' : '#24352c'}" font-size="${isStart || isEnd ? 13 : 13.5}" font-weight="600">${escapeHTML(label)}</text>
  </g>`;
}

function optionMarkup(list, current) {
  return list.map((item) => `<option value="${item.id}"${item.id === current ? ' selected' : ''}>${item.label}</option>`).join('');
}

function createFlow(ctx) {
  const state = store.state;
  const newNode = {
    id: uid('flow'),
    title: '未命名流程图',
    updatedAt: nowISO(),
    nodes: [
      { id: 'f-start', type: 'start', text: '开始', x: 0, y: -170 },
      { id: 'f-step', type: 'process', text: '新步骤', x: 0, y: -60 },
      { id: 'f-end', type: 'end', text: '结束', x: 0, y: 160 }
    ],
    edges: [
      { id: 'e-start-step', from: 'f-start', to: 'f-step' },
      { id: 'e-step-end', from: 'f-step', to: 'f-end' }
    ]
  };
  state.flows.unshift(newNode);
  state.ui.selectedFlowId = newNode.id;
  selectedNodeId = 'f-start';
  selectedEdgeId = null;
  connectFromId = null;
  zoom = 1;
  store.save();
  showToast('新建了一张流程图');
  ctx.navigate('flowchart');
}

export default {
  render() {
    const state = store.state;
    const flows = state.flows || [];
    const flow = flows.find((item) => item.id === state.ui.selectedFlowId) || flows[0] || null;
    if (!flow) {
      return `<div class="page flow-page"><div class="page-head"><div class="page-head-main"><div class="page-kicker">${icon('flowchart', '', 14)} Flowchart</div><h1 class="page-title">让每一步，都有清晰的去向</h1><p class="page-sub">把过程画出来，思路就不会堵在半路。</p></div></div>
        <div class="card empty-state flow-empty-page"><div class="empty-icon">${icon('flowchart', '', 28)}</div><div class="empty-title">还没有流程图</div><div class="empty-text">新建一张流程图，从第一个步骤开始。</div><button type="button" class="btn primary" data-flow-new>${icon('plus', '', 15)} 新建流程图</button></div>
      </div>`;
    }
    const node = flow.nodes.find((item) => item.id === selectedNodeId) || null;
    const edge = (flow.edges || []).find((item) => item.id === selectedEdgeId) || null;
    if (!node && !edge && flow.nodes.length) selectedNodeId = flow.nodes[0].id;
    const activeNode = flow.nodes.find((item) => item.id === selectedNodeId) || null;
    const activeEdge = (flow.edges || []).find((item) => item.id === selectedEdgeId) || null;
    const connecting = leadById(flow, connectFromId);

    return `
      <div class="page flow-page">
        <div class="page-head">
          <div class="page-head-main">
            <div class="page-kicker">${icon('flowchart', '', 14)} Flowchart studio</div>
            <h1 class="page-title">让每一步，都有清晰的去向</h1>
            <p class="page-sub">拖拽节点调整位置，选中节点后可连线。把复杂的流程摊开，再一步一步解决。</p>
          </div>
          <div class="page-head-actions">
            <button type="button" class="btn primary" data-flow-new>${icon('plus', '', 15)} 新建流程图</button>
          </div>
        </div>

        <div class="flow-workspace">
          <aside class="card flow-side">
            <div class="flow-side-head">
              <div class="notes-panel-title">${icon('flowchart', '', 16)} 我的流程图</div>
              <span class="count-pill">${flows.length}</span>
            </div>
            <div class="flow-list">
              ${flows.map((item) => `<button type="button" class="flow-list-item${item.id === flow.id ? ' is-active' : ''}" data-flow-id="${escapeHTML(item.id)}">
                <span class="flow-list-icon">${icon('flowchart', '', 15)}</span>
                <span class="flow-list-copy"><strong>${escapeHTML(item.title || '未命名流程图')}</strong><span>${item.nodes?.length || 0} 步 · ${escapeHTML(formatDateCN(item.updatedAt, { short: true }))}</span></span>
                ${item.id === flow.id ? icon('chevronRight', '', 14) : ''}
              </button>`).join('')}
            </div>
            <div class="flow-palette">
              <div class="inspector-title">${icon('plus', '', 15)} 添加节点</div>
              <div class="flow-palette-grid">
                ${NODE_TYPES.filter((type) => type.id !== 'end').map((type) => `<button type="button" class="flow-palette-btn" data-flow-add="${type.id}">
                  <span class="flow-palette-shape shape-${type.id}"></span>${type.short}
                </button>`).join('')}
              </div>
            </div>
            <div class="flow-inspector">
              ${activeEdge
                ? `<div class="inspector-title">${icon('link', '', 15)} 连线设置</div>
                    <div class="inspector-readonly">${escapeHTML(findNodeText(flow, activeEdge.from))} → ${escapeHTML(findNodeText(flow, activeEdge.to))}</div>
                    <label class="inspector-label" for="flow-edge-label">连线标签</label>
                    <input class="input" id="flow-edge-label" type="text" maxlength="12" value="${escapeHTML(activeEdge.label || '')}" placeholder="例如：是 / 否 / 下一步">
                    <div class="inspector-actions"><button type="button" class="btn sm danger" data-flow-delete-edge>${icon('trash', '', 14)} 删除连线</button></div>`
                : activeNode
                  ? `<div class="inspector-title">${icon('edit', '', 15)} 节点设置</div>
                      <label class="inspector-label" for="flow-node-text">节点文字</label>
                      <input class="input" id="flow-node-text" type="text" maxlength="32" value="${escapeHTML(activeNode.text || '')}" placeholder="这个步骤要做什么？">
                      <label class="inspector-label" for="flow-node-type">节点类型</label>
                      <select class="select" id="flow-node-type">${optionMarkup(NODE_TYPES, activeNode.type)}</select>
                      <div class="inspector-actions">
                        <button type="button" class="btn sm primary" data-flow-connect-start${connectFromId ? ' disabled' : ''}>${icon('flowchart', '', 14)} 从这里连线</button>
                        <button type="button" class="btn sm danger" data-flow-delete-node>${icon('trash', '', 14)} 删除节点</button>
                      </div>`
                  : `<div class="inspector-empty">${icon('flowchart', '', 19)}<span>点选画布里的节点或连线，在这里编辑。</span></div>`}
            </div>
          </aside>

          <section class="card flow-canvas-card">
            <div class="flow-toolbar">
              <div class="map-title-field">
                <label for="flow-title-input" class="sr-only">流程图标题</label>
                <input class="map-title-input" id="flow-title-input" type="text" maxlength="40" value="${escapeHTML(flow.title || '未命名流程图')}" placeholder="给流程图起个标题…">
                <span class="map-title-edit-hint">${icon('edit', '', 12)} 点击标题可编辑</span>
              </div>
              <div class="map-toolbar-right">
                <span class="map-node-count">${flow.nodes.length} 个节点 · ${flow.edges?.length || 0} 条连线</span>
                <div class="map-zoom-group">
                  <button type="button" class="icon-btn sm" data-flow-zoom="out" title="缩小" aria-label="缩小">${icon('zoomOut', '', 15)}</button>
                  <button type="button" class="map-zoom-label" id="flow-zoom-label" data-flow-zoom="reset" title="适应画布">${Math.round(zoom * 100)}%</button>
                  <button type="button" class="icon-btn sm" data-flow-zoom="in" title="放大" aria-label="放大">${icon('zoomIn', '', 15)}</button>
                </div>
                <button type="button" class="icon-btn sm" data-flow-delete title="删除当前流程图" aria-label="删除当前流程图">${icon('trash', '', 15)}</button>
              </div>
            </div>
            <div class="flow-canvas" id="flow-canvas">
              <svg id="flow-svg" viewBox="${viewBox()}" role="img" aria-label="${escapeHTML(flow.title || '流程图')}">
                <defs>
                  <filter id="flow-node-shadow" x="-30%" y="-40%" width="160%" height="200%">
                    <feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#263a2e" flood-opacity=".12"/>
                  </filter>
                  <marker id="flow-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M 0 1 L 9 5 L 0 9 z" fill="#8b9b91"></path>
                  </marker>
                </defs>
                <g class="flow-edges">${edgesMarkup(flow, selectedEdgeId)}</g>
                ${flow.nodes.map((item) => nodeMarkup(item, selectedNodeId, Boolean(connectFromId) && item.id !== connectFromId)).join('')}
              </svg>
              ${connectFromId ? `<div class="flow-connect-hint">${icon('flowchart', '', 15)} <span>正在从「${escapeHTML(connecting?.text || '节点')}」连线，点击另一个节点完成</span><button type="button" class="btn xs" data-flow-connect-cancel>取消</button></div>` : ''}
              ${!flow.nodes.length ? `<div class="map-start-hint">${icon('plus', '', 16)} 从左侧「添加节点」开始画第一张流程图</div>` : ''}
            </div>
            <div class="flow-foot">${icon('info', '', 14)} 拖拽节点可以移动位置，选择节点后点「从这里连线」</div>
          </section>
        </div>
      </div>
    `;
  },

  mount(root, ctx) {
    const state = store.state;
    const flow = state.flows.find((item) => item.id === state.ui.selectedFlowId) || state.flows[0];
    if (!flow) {
      root.addEventListener('click', (event) => {
        if (event.target.closest('[data-flow-new]')) createFlow(ctx);
      });
      return;
    }
    const svg = root.querySelector('#flow-svg');
    const titleInput = root.querySelector('#flow-title-input');
    const nodeTextInput = root.querySelector('#flow-node-text');
    const edgeLabelInput = root.querySelector('#flow-edge-label');
    const activeNode = flow.nodes.find((node) => node.id === selectedNodeId) || null;
    const activeEdge = (flow.edges || []).find((edge) => edge.id === selectedEdgeId) || null;
    const zoomLabel = root.querySelector('#flow-zoom-label');
    let persistTimer = null;
    let drag = null;
    let suppressClickUntil = 0;

    const persist = (immediate = false) => {
      flow.updatedAt = nowISO();
      if (immediate) {
        clearTimeout(persistTimer);
        persistTimer = null;
        store.save();
        return;
      }
      clearTimeout(persistTimer);
      persistTimer = setTimeout(() => {
        store.save();
        persistTimer = null;
      }, 320);
    };

    const setZoom = (value) => {
      zoom = Math.max(0.65, Math.min(1.9, Math.round(value * 100) / 100));
      svg?.setAttribute('viewBox', viewBox());
      if (zoomLabel) zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
    };

    titleInput?.addEventListener('input', () => {
      flow.title = titleInput.value;
      persist();
      const label = root.querySelector(`[data-flow-id="${CSS.escape(flow.id)}"] strong`);
      if (label) label.textContent = flow.title || '未命名流程图';
    });
    titleInput?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        titleInput.blur();
      }
    });

    nodeTextInput?.addEventListener('input', () => {
      if (!activeNode) return;
      activeNode.text = nodeTextInput.value;
      persist();
      const label = document.getElementById(`flow-node-text-${activeNode.id}`);
      if (label) {
        const maxUnits = activeNode.type === 'start' || activeNode.type === 'end' ? 19 : activeNode.type === 'decision' ? 22 : 25;
        label.textContent = fitLabel(activeNode.text || '未命名步骤', maxUnits);
      }
    });
    nodeTextInput?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        nodeTextInput.blur();
      }
    });

    edgeLabelInput?.addEventListener('input', () => {
      if (!activeEdge) return;
      activeEdge.label = edgeLabelInput.value;
      persist();
      const edgeGroup = root.querySelector(`[data-flow-edge="${CSS.escape(activeEdge.id)}"]`)?.parentElement;
      if (edgeGroup) {
        let label = edgeGroup.querySelector('.flow-edge-label');
        if (!label && activeEdge.label) {
          label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
          label.setAttribute('class', 'flow-edge-label');
          label.setAttribute('text-anchor', 'middle');
          edgeGroup.appendChild(label);
        }
        if (label) label.textContent = activeEdge.label;
      }
    });

    if (svg) {
      const toSvgPoint = (event) => {
        const point = svg.createSVGPoint();
        point.x = event.clientX;
        point.y = event.clientY;
        return point.matrixTransform(svg.getScreenCTM().inverse());
      };
      svg.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        const group = event.target.closest('[data-flow-node]');
        if (!group) return;
        const node = flow.nodes.find((item) => item.id === group.dataset.flowNode);
        if (!node) return;
        const point = toSvgPoint(event);
        drag = {
          node,
          group,
          startX: point.x,
          startY: point.y,
          originX: node.x || 0,
          originY: node.y || 0,
          moved: false
        };
        svg.setPointerCapture?.(event.pointerId);
      });
      svg.addEventListener('pointermove', (event) => {
        if (!drag) return;
        const point = toSvgPoint(event);
        const dx = point.x - drag.startX;
        const dy = point.y - drag.startY;
        if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
        drag.node.x = Math.round(drag.originX + dx);
        drag.node.y = Math.round(drag.originY + dy);
        drag.group.setAttribute('transform', `translate(${CENTER.x + drag.node.x} ${CENTER.y + drag.node.y})`);
      });
      const finishDrag = () => {
        if (!drag) return;
        const moved = drag.moved;
        drag = null;
        if (!moved) return;
        suppressClickUntil = Date.now() + 250;
        persist(true);
        ctx.navigate('flowchart');
      };
      svg.addEventListener('pointerup', finishDrag);
      svg.addEventListener('pointercancel', finishDrag);
    }

    root.addEventListener('click', async (event) => {
      if (Date.now() < suppressClickUntil) return;
      if (event.target.closest('[data-flow-new]')) {
        persist(true);
        createFlow(ctx);
        return;
      }
      const flowItem = event.target.closest('[data-flow-id]');
      if (flowItem) {
        persist(true);
        store.state.ui.selectedFlowId = flowItem.dataset.flowId;
        selectedNodeId = null;
        selectedEdgeId = null;
        connectFromId = null;
        zoom = 1;
        store.save();
        ctx.navigate('flowchart');
        return;
      }
      if (event.target.closest('[data-flow-connect-cancel]')) {
        connectFromId = null;
        ctx.navigate('flowchart');
        return;
      }
      const edgeHit = event.target.closest('[data-flow-edge]');
      if (edgeHit) {
        persist(true);
        selectedEdgeId = edgeHit.dataset.flowEdge;
        selectedNodeId = null;
        connectFromId = null;
        ctx.navigate('flowchart');
        return;
      }
      const nodeGroup = event.target.closest('[data-flow-node]');
      if (nodeGroup) {
        const targetId = nodeGroup.dataset.flowNode;
        if (connectFromId) {
          if (targetId === connectFromId) {
            showToast('不能连接到节点自身', { type: 'warn' });
            return;
          }
          if ((flow.edges || []).some((edge) => edge.from === connectFromId && edge.to === targetId)) {
            showToast('这两个节点已经连过线了', { type: 'warn' });
            connectFromId = null;
            ctx.navigate('flowchart');
            return;
          }
          const newEdge = { id: uid('edge'), from: connectFromId, to: targetId };
          flow.edges = [...(flow.edges || []), newEdge];
          connectFromId = null;
          selectedEdgeId = newEdge.id;
          selectedNodeId = null;
          persist(true);
          ctx.navigate('flowchart');
          return;
        }
        persist(true);
        selectedNodeId = targetId;
        selectedEdgeId = null;
        ctx.navigate('flowchart');
        return;
      }
      const addButton = event.target.closest('[data-flow-add]');
      if (addButton) {
        persist(true);
        const type = addButton.dataset.flowAdd;
        const base = activeNode || flow.nodes[flow.nodes.length - 1];
        const node = {
          id: uid('node'),
          type,
          text: type === 'decision' ? '判断条件' : type === 'start' ? '开始' : '新步骤',
          x: base ? (base.x || 0) + 90 : 0,
          y: base ? (base.y || 0) + 100 : -60
        };
        flow.nodes.push(node);
        selectedNodeId = node.id;
        selectedEdgeId = null;
        persist(true);
        ctx.navigate('flowchart');
        return;
      }
      if (event.target.closest('[data-flow-connect-start]')) {
        if (!activeNode) {
          showToast('先选择一个节点', { type: 'info' });
          return;
        }
        connectFromId = activeNode.id;
        ctx.navigate('flowchart');
        return;
      }
      if (event.target.closest('[data-flow-delete-node]')) {
        if (!activeNode) return;
        const ok = await confirmDialog({
          title: '删除这个节点？',
          message: '节点以及和它相连的连线都会一起删除。',
          confirmLabel: '删除节点',
          danger: true,
          iconName: 'trash'
        });
        if (!ok) return;
        flow.nodes = flow.nodes.filter((node) => node.id !== activeNode.id);
        flow.edges = (flow.edges || []).filter((edge) => edge.from !== activeNode.id && edge.to !== activeNode.id);
        selectedNodeId = flow.nodes[0]?.id || null;
        selectedEdgeId = null;
        persist(true);
        showToast('节点已删除', { type: 'info' });
        ctx.navigate('flowchart');
        return;
      }
      if (event.target.closest('[data-flow-delete-edge]')) {
        if (!activeEdge) return;
        flow.edges = (flow.edges || []).filter((edge) => edge.id !== activeEdge.id);
        selectedEdgeId = null;
        persist(true);
        showToast('连线已删除', { type: 'info' });
        ctx.navigate('flowchart');
        return;
      }
      if (event.target.closest('[data-flow-delete]')) {
        if (state.flows.length <= 1) {
          showToast('至少保留一张流程图', { type: 'warn' });
          return;
        }
        const ok = await confirmDialog({
          title: '删除这张流程图？',
          message: `「${flow.title || '未命名流程图'}」里的所有节点和连线都会一起删除。`,
          confirmLabel: '删除流程图',
          danger: true,
          iconName: 'trash'
        });
        if (!ok) return;
        persist(true);
        store.state.flows = state.flows.filter((item) => item.id !== flow.id);
        store.state.ui.selectedFlowId = store.state.flows[0]?.id || null;
        selectedNodeId = null;
        selectedEdgeId = null;
        connectFromId = null;
        store.save();
        ctx.navigate('flowchart');
        return;
      }
      const zoomButton = event.target.closest('[data-flow-zoom]');
      if (zoomButton) {
        const action = zoomButton.dataset.flowZoom;
        if (action === 'in') setZoom(zoom + 0.12);
        if (action === 'out') setZoom(zoom - 0.12);
        if (action === 'reset') setZoom(1);
      }
    });

    root.querySelector('#flow-node-type')?.addEventListener('change', (event) => {
      if (!activeNode) return;
      activeNode.type = event.target.value;
      persist(true);
      ctx.navigate('flowchart');
    });

    return () => {
      if (persistTimer) {
        clearTimeout(persistTimer);
        persistTimer = null;
        store.save();
      }
    };
  }
};

function leadById(flow, id) {
  return flow.nodes.find((node) => node.id === id) || null;
}

function findNodeText(flow, id) {
  return flow.nodes.find((node) => node.id === id)?.text || '节点';
}
