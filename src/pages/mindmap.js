import { store } from '../store.js';
import { icon } from '../icons.js';
import { escapeHTML, formatDateCN, nowISO, truncate, uid } from '../utils.js';
import { confirmDialog, showToast } from '../ui.js';

let selectedNodeId = 'root';
let zoom = 1;
const PALETTE = ['#3f6654', '#6f8d77', '#b4875d', '#9a7189', '#6c8298', '#758b7f', '#b6735f'];
const CENTER = { x: 500, y: 350 };

function viewBox() {
  const width = 1000 / zoom;
  const height = 700 / zoom;
  return `${CENTER.x - width / 2} ${CENTER.y - height / 2} ${width} ${height}`;
}

function countNodes(node) {
  if (!node) return 0;
  return 1 + (node.children || []).reduce((total, child) => total + countNodes(child), 0);
}

function findNode(node, id, parent = null, type = 'root') {
  if (!node) return null;
  if (node.id === id) return { node, parent, type };
  for (const child of node.children || []) {
    const result = findNode(child, id, node, type === 'root' ? 'branch' : 'leaf');
    if (result) return result;
  }
  return null;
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

function layout(map) {
  const root = map.nodes;
  const branches = root.children || [];
  const branchCount = Math.max(1, branches.length);
  const branchRadius = 168;
  const leafRadius = 330;
  const leafStep = 0.56;
  const result = { root: { ...CENTER }, branches: [], leaves: [] };
  branches.forEach((branch, index) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / branchCount;
    const branchPoint = {
      x: CENTER.x + Math.cos(angle) * branchRadius,
      y: CENTER.y + Math.sin(angle) * branchRadius
    };
    result.branches.push({ node: branch, ...branchPoint, angle });
    const leaves = branch.children || [];
    leaves.forEach((leaf, leafIndex) => {
      const spread = leaves.length > 1 ? (leaves.length - 1) * leafStep : 0;
      const leafAngle = angle + (leaves.length > 1 ? (leafIndex / (leaves.length - 1) - 0.5) * spread : 0);
      result.leaves.push({
        node: leaf,
        parentId: branch.id,
        x: CENTER.x + Math.cos(leafAngle) * leafRadius,
        y: CENTER.y + Math.sin(leafAngle) * leafRadius,
        branchPoint
      });
    });
  });
  return result;
}

function edgePath(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const cx1 = from.x + dx * 0.45;
  const cy1 = from.y + dy * 0.08;
  const cx2 = from.x + dx * 0.55;
  const cy2 = from.y + dy * 0.92;
  return `M ${from.x} ${from.y} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${to.x} ${to.y}`;
}

function nodeMarkup({ node, x, y, type, width, height, fontSize, maxUnits, selected }) {
  const isRoot = type === 'root';
  const isSelected = selected === node.id;
  const fill = isRoot ? node.color || '#3f6654' : '#fffdf8';
  const stroke = isRoot ? 'rgba(255,255,255,.25)' : node.color || '#3f6654';
  const textFill = isRoot ? '#fffdf7' : '#24352c';
  const label = fitLabel(node.text || '未命名', maxUnits);
  return `<g class="mind-node mind-node-${type}${isSelected ? ' is-selected' : ''}" data-node-id="${escapeHTML(node.id)}" data-node-type="${type}" transform="translate(${x} ${y})">
    <rect class="mind-node-bg" x="${-width / 2}" y="${-height / 2}" width="${width}" height="${height}" rx="${isRoot ? 18 : 13}" fill="${fill}" stroke="${stroke}" stroke-width="${isRoot ? 2 : 1.5}" filter="url(#node-shadow)"></rect>
    <text id="mind-node-text-${escapeHTML(node.id)}" class="mind-node-text" y="1" text-anchor="middle" dominant-baseline="central" fill="${textFill}" font-size="${fontSize}" font-weight="${isRoot ? 700 : 600}">${escapeHTML(label)}</text>
  </g>`;
}

function paletteMarkup(selectedColor) {
  return PALETTE.map((color) => `<button type="button" class="map-color${selectedColor === color ? ' is-active' : ''}" data-node-color="${color}" style="--swatch:${color}" aria-label="选择颜色 ${color}" title="${color}"></button>`).join('');
}

export default {
  render() {
    const state = store.state;
    const maps = state.maps || [];
    const map = maps.find((item) => item.id === state.ui.selectedMapId) || maps[0] || null;
    if (!map) {
      return `<div class="page mindmap-page"><div class="page-head"><div class="page-head-main"><div class="page-kicker">${icon('mindmap', '', 14)} Mindmap</div><h1 class="page-title">把零散的想法，连成一张地图</h1><p class="page-sub">从一个中心主题出发，慢慢长出分支和叶片。</p></div></div>
        <div class="card empty-state map-empty-page"><div class="empty-icon">${icon('mindmap', '', 28)}</div><div class="empty-title">还没有思维导图</div><div class="empty-text">新建一张导图，给脑子里的想法一个可以生长的位置。</div><button type="button" class="btn primary" data-map-new>${icon('plus', '', 15)} 新建导图</button></div>
      </div>`;
    }
    const selection = findNode(map.nodes, selectedNodeId);
    const selected = selection?.node || map.nodes;
    const selectedType = selection?.type || 'root';
    if (!selection) selectedNodeId = map.nodes.id;
    const layoutData = layout(map);
    const addLabel = selectedType === 'root' ? '添加分支' : selectedType === 'branch' ? '添加子节点' : '添加同级节点';
    const nodeCounts = maps.map((item) => ({ id: item.id, count: countNodes(item.nodes) }));

    return `
      <div class="page mindmap-page">
        <div class="page-head">
          <div class="page-head-main">
            <div class="page-kicker">${icon('mindmap', '', 14)} Mindmap studio</div>
            <h1 class="page-title">把零散的想法，连成一张地图</h1>
            <p class="page-sub">点选一个节点，修改文字、颜色或继续添加分支。结构清楚了，思路也会轻一点。</p>
          </div>
          <div class="page-head-actions">
            <button type="button" class="btn primary" data-map-new>${icon('plus', '', 15)} 新建导图</button>
          </div>
        </div>

        <div class="mindmap-workspace">
          <aside class="card mindmap-side">
            <div class="mindmap-side-head">
              <div class="notes-panel-title">${icon('mindmap', '', 16)} 我的导图</div>
              <span class="count-pill">${maps.length}</span>
            </div>
            <div class="map-list">
              ${maps.map((item, index) => `<button type="button" class="map-list-item${item.id === map.id ? ' is-active' : ''}" data-map-id="${escapeHTML(item.id)}">
                <span class="map-list-dot" style="background:${item.nodes?.color || PALETTE[index % PALETTE.length]}"></span>
                <span class="map-list-copy">
                  <strong>${escapeHTML(item.title || '未命名导图')}</strong>
                  <span>${nodeCounts.find((count) => count.id === item.id)?.count || 0} 个节点 · ${escapeHTML(formatDateCN(item.updatedAt, { short: true }))}</span>
                </span>
                ${item.id === map.id ? icon('chevronRight', '', 14) : ''}
              </button>`).join('')}
            </div>
            <div class="map-side-tip">${icon('info', '', 14)}<span>点击画布中的节点即可编辑，修改会自动保存在本机。</span></div>

            <div class="map-inspector">
              <div class="inspector-title">${icon('edit', '', 15)} 节点编辑</div>
              <label class="inspector-label" for="map-node-text">节点文字</label>
              <input class="input" id="map-node-text" type="text" maxlength="26" value="${escapeHTML(selected.text || '')}" placeholder="写下一个关键词或想法">
              <div class="inspector-label">节点颜色</div>
              <div class="map-color-row">${paletteMarkup(selected.color || map.nodes.color)}</div>
              <div class="inspector-actions">
                <button type="button" class="btn sm primary" data-map-add-node>${icon('plus', '', 14)} ${addLabel}</button>
                <button type="button" class="btn sm danger" data-map-delete-node${selectedType === 'root' ? ' disabled' : ''}>${icon('trash', '', 14)} 删除节点</button>
              </div>
            </div>
          </aside>

          <section class="card mindmap-canvas-card">
            <div class="mindmap-toolbar">
              <div class="map-title-field">
                <label for="map-title-input" class="sr-only">导图标题</label>
                <input class="map-title-input" id="map-title-input" type="text" maxlength="40" value="${escapeHTML(map.title || '未命名导图')}" placeholder="给导图起个标题…">
                <span class="map-title-edit-hint">${icon('edit', '', 12)} 点击标题可编辑</span>
              </div>
              <div class="map-toolbar-right">
                <span class="map-node-count">${countNodes(map.nodes)} 个节点</span>
                <div class="map-zoom-group">
                  <button type="button" class="icon-btn sm" data-map-zoom="out" title="缩小" aria-label="缩小">${icon('zoomOut', '', 15)}</button>
                  <button type="button" class="map-zoom-label" id="map-zoom-label" data-map-zoom="reset" title="适应画布">${Math.round(zoom * 100)}%</button>
                  <button type="button" class="icon-btn sm" data-map-zoom="in" title="放大" aria-label="放大">${icon('zoomIn', '', 15)}</button>
                </div>
                <button type="button" class="icon-btn sm" data-map-delete title="删除当前导图" aria-label="删除当前导图">${icon('trash', '', 15)}</button>
              </div>
            </div>
            <div class="mindmap-canvas" id="mindmap-canvas">
              <svg id="mindmap-svg" viewBox="${viewBox()}" role="img" aria-label="${escapeHTML(map.title || '思维导图')}">
                <defs>
                  <filter id="node-shadow" x="-30%" y="-40%" width="160%" height="200%">
                    <feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#263a2e" flood-opacity=".12"/>
                  </filter>
                </defs>
                <g class="mind-edges">
                  ${layoutData.branches.map((branch) => `<path class="mind-edge branch" d="${edgePath(resultRoot(), branch)}" stroke="${branch.node.color || map.nodes.color}" fill="none" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>`).join('')}
                  ${layoutData.leaves.map((leaf) => `<path class="mind-edge leaf" d="${edgePath(leaf.branchPoint, leaf)}" stroke="${leaf.node.color || '#6f8d77'}" fill="none" stroke-width="1.6" stroke-linecap="round" opacity=".45"/>`).join('')}
                </g>
                ${nodeMarkup({ node: map.nodes, x: CENTER.x, y: CENTER.y, type: 'root', width: 190, height: 58, fontSize: 15, maxUnits: 20, selected: selectedNodeId })}
                ${layoutData.branches.map((branch) => nodeMarkup({ node: branch.node, x: branch.x, y: branch.y, type: 'branch', width: 158, height: 46, fontSize: 13, maxUnits: 19, selected: selectedNodeId })).join('')}
                ${layoutData.leaves.map((leaf) => nodeMarkup({ node: leaf.node, x: leaf.x, y: leaf.y, type: 'leaf', width: 148, height: 38, fontSize: 12, maxUnits: 20, selected: selectedNodeId })).join('')}
              </svg>
              ${layoutData.branches.length === 0 ? `<div class="map-start-hint">${icon('plus', '', 16)} 在左侧选中根节点，点击「添加分支」开始</div>` : ''}
            </div>
            <div class="mindmap-foot">${icon('leaf', '', 14)} 从一个中心出发 — 每个分支都可以继续生长</div>
          </section>
        </div>
      </div>
    `;
  },

  mount(root, ctx) {
    const state = store.state;
    const map = state.maps.find((item) => item.id === state.ui.selectedMapId) || state.maps[0];
    if (!map) {
      root.addEventListener('click', (event) => {
        if (event.target.closest('[data-map-new]')) {
          createMap(ctx);
        }
      });
      return;
    }
    const selection = findNode(map.nodes, selectedNodeId);
    const selected = selection?.node || map.nodes;
    const selectedType = selection?.type || 'root';
    const svg = root.querySelector('#mindmap-svg');
    const titleInput = root.querySelector('#map-title-input');
    const nodeInput = root.querySelector('#map-node-text');
    const zoomLabel = root.querySelector('#map-zoom-label');
    let persistTimer = null;

    const persist = (immediate = false) => {
      map.updatedAt = nowISO();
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
      if (svg) svg.setAttribute('viewBox', viewBox());
      if (zoomLabel) zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
    };

    titleInput?.addEventListener('input', () => {
      map.title = titleInput.value;
      persist();
      const item = root.querySelector(`[data-map-id="${CSS.escape(map.id)}"] strong`);
      if (item) item.textContent = map.title || '未命名导图';
    });
    titleInput?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        titleInput.blur();
      }
    });

    nodeInput?.addEventListener('input', () => {
      selected.text = nodeInput.value;
      persist();
      const label = document.getElementById(`mind-node-text-${selected.id}`);
      if (label) {
        const maxUnits = selectedType === 'root' ? 20 : selectedType === 'branch' ? 19 : 20;
        label.textContent = fitLabel(selected.text || '未命名', maxUnits);
      }
    });
    nodeInput?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        nodeInput.blur();
      }
    });

    root.addEventListener('click', async (event) => {
      if (event.target.closest('[data-map-new]')) {
        createMap(ctx);
        return;
      }
      const mapItem = event.target.closest('[data-map-id]');
      if (mapItem) {
        persist(true);
        store.state.ui.selectedMapId = mapItem.dataset.mapId;
        selectedNodeId = 'root';
        zoom = 1;
        store.save();
        ctx.navigate('mindmap');
        return;
      }
      const nodeGroup = event.target.closest('[data-node-id]');
      if (nodeGroup) {
        persist(true);
        selectedNodeId = nodeGroup.dataset.nodeId;
        ctx.navigate('mindmap');
        return;
      }
      const colorButton = event.target.closest('[data-node-color]');
      if (colorButton) {
        selected.color = colorButton.dataset.nodeColor;
        persist(true);
        ctx.navigate('mindmap');
        return;
      }
      if (event.target.closest('[data-map-add-node]')) {
        persist(true);
        if (selectedType === 'root') {
          const child = { id: uid('branch'), text: '新分支', color: PALETTE[(map.nodes.children?.length || 0) % PALETTE.length], children: [] };
          map.nodes.children = [...(map.nodes.children || []), child];
          selectedNodeId = child.id;
        } else if (selectedType === 'branch') {
          const child = { id: uid('leaf'), text: '新想法', color: selected.color || '#6f8d77' };
          selected.children = [...(selected.children || []), child];
          selectedNodeId = child.id;
        } else {
          const parentResult = findNode(map.nodes, selectedNodeId);
          const parent = parentResult?.parent || map.nodes;
          const sibling = { id: uid('leaf'), text: '新想法', color: selected.color || '#6f8d77' };
          parent.children = [...(parent.children || []), sibling];
          selectedNodeId = sibling.id;
        }
        store.save();
        ctx.navigate('mindmap');
        return;
      }
      if (event.target.closest('[data-map-delete-node]')) {
        if (selectedType === 'root') return;
        const result = findNode(map.nodes, selected.id);
        if (!result?.parent) return;
        const childCount = selectedChildren(selected);
        const ok = await confirmDialog({
          title: '删除这个节点？',
          message: childCount ? `它会连同下面的 ${childCount} 个子节点一起删除。` : '这个节点将从导图中删除。',
          confirmLabel: '删除节点',
          danger: true,
          iconName: 'trash'
        });
        if (!ok) return;
        result.parent.children = result.parent.children.filter((child) => child.id !== selected.id);
        selectedNodeId = result.parent.id;
        persist(true);
        showToast('节点已删除', { type: 'info' });
        ctx.navigate('mindmap');
        return;
      }
      if (event.target.closest('[data-map-delete]')) {
        if (state.maps.length <= 1) {
          showToast('至少保留一张导图', { type: 'warn' });
          return;
        }
        const ok = await confirmDialog({
          title: '删除这张导图？',
          message: `「${map.title || '未命名导图'}」里的所有节点都会一起删除，无法恢复。`,
          confirmLabel: '删除导图',
          danger: true,
          iconName: 'trash'
        });
        if (!ok) return;
        persist(true);
        store.state.maps = state.maps.filter((item) => item.id !== map.id);
        store.state.ui.selectedMapId = store.state.maps[0]?.id || null;
        selectedNodeId = 'root';
        store.save();
        showToast('导图已删除', { type: 'info' });
        ctx.navigate('mindmap');
        return;
      }
      const zoomButton = event.target.closest('[data-map-zoom]');
      if (zoomButton) {
        const action = zoomButton.dataset.mapZoom;
        if (action === 'in') setZoom(zoom + 0.12);
        if (action === 'out') setZoom(zoom - 0.12);
        if (action === 'reset') setZoom(1);
      }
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

function resultRoot() {
  return { x: CENTER.x, y: CENTER.y };
}

function selectedChildren(node) {
  return (node.children || []).reduce((total, child) => total + countNodes(child), 0);
}

function createMap(ctx) {
  const state = store.state;
  const newNode = {
    id: uid('map'),
    title: '未命名导图',
    updatedAt: nowISO(),
    nodes: { id: 'root', text: '中心主题', color: '#3f6654', children: [] }
  };
  state.maps.unshift(newNode);
  state.ui.selectedMapId = newNode.id;
  selectedNodeId = 'root';
  zoom = 1;
  store.save();
  showToast('新建了一张思维导图');
  ctx.navigate('mindmap');
}
