{
// Escape text and double-quoted HTML attributes. Never use this for CSS,
// JavaScript or URL contexts; those must use fixed values or safe DOM APIs.
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character]));
const asText = value => typeof value === 'string' ? value : '';
const validTab = value => ['upcoming', 'history'].includes(value) ? value : 'open';
const validCount = value => Number.isInteger(Number(value)) && Number(value)>=0 && Number(value)<=1000 ? Number(value) : 0;
const validRange = value => ['7', '14', '30', 'month', 'all'].includes(value) ? value : 'all';
const validHistoryEvents = value => ['opened','closed'].includes(value) ? value : 'all';
const validHistoryRange = value => ['7', '14', '30', '90', 'all'].includes(value) ? value : '30';

class HouseholdTasksCard extends HTMLElement {
  setConfig(config) {
    const defaultRange = validRange(String(config.upcoming_range ?? 'all'));
    if (this._defaultRange !== defaultRange) this.upcomingRange = defaultRange;
    this._defaultRange = defaultRange;
    const defaultHistoryRange = validHistoryRange(String(config.history_range ?? '30'));
    if (this._defaultHistoryRange !== defaultHistoryRange) this.historyRange = defaultHistoryRange;
    this._defaultHistoryRange = defaultHistoryRange;
    const previous = this.config;
    this.config = config;
    if (!previous || previous.history_events !== config.history_events) this.historyEvents = validHistoryEvents(config.history_events);
    if (!previous || previous.layout !== config.layout) this.compact = config.layout === 'compact';
    if (!previous || previous.default_view !== config.default_view || config.show_tabs === false) this.filter = validTab(config.default_view);
    if (!previous || previous.upcoming_count !== config.upcoming_count) this.upcomingCount = validCount(config.upcoming_count);
    this.filter = validTab(this.filter);
    this.upcomingRange = validRange(this.upcomingRange);
    this.render();
  }
  set hass(hass) { this._hass = hass; this.render(); }
  // HA may detach hidden cards in newer dashboard layouts. Keep receiving
  // state changes so an empty card can automatically reappear.
  get connectedWhileHidden() { return true; }
  set preview(value) {
    if (this._preview !== (value === true)) { this._preview = value === true; this.render(); }
  }
  get preview() { return this._preview === true; }
  // Older frontend versions use editMode rather than preview.
  set editMode(value) {
    if (this._editMode !== (value === true)) { this._editMode = value === true; this.render(); }
  }
  get editMode() { return this._editMode === true; }
  updateVisibility(hidden) {
    if (this.hidden === hidden) return;
    this.style.display = hidden ? 'none' : '';
    this.hidden = hidden;
    // Match Home Assistant's native empty/conditional card behaviour so the
    // surrounding dashboard can reclaim the space and restore it later.
    this.dispatchEvent(new CustomEvent('card-visibility-changed', {
      detail:{value:!hidden}, bubbles:true, composed:true
    }));
  }
  static getStubConfig() { return { title: 'Household Tasks', upcoming_range: 'all', history_range: '30', history_events:'all', layout:'standard', default_view:'open', show_title:true, show_tabs:true, show_buttons:true, show_filters:true, show_layout_toggle:true, hide_when_empty:false, upcoming_count:0 }; }
  static getConfigForm() {
    return {
      schema: [
        {name:'title', selector:{text:{}}},
        {name:'layout', selector:{select:{options:[{value:'standard',label:'Standard'},{value:'compact',label:'Compact'}]}}},
        {name:'default_view', selector:{select:{options:[{value:'open',label:'Open'},{value:'upcoming',label:'Upcoming'},{value:'history',label:'History'}]}}},
        ...['show_title','show_tabs','show_buttons','show_filters','show_layout_toggle','hide_when_empty'].map(name=>({name,selector:{boolean:{}}})),
        {name:'upcoming_count',selector:{number:{min:0,max:1000,step:1,mode:'box'}}},
        {name:'upcoming_range', selector:{select:{options:[
          {value:'7',label:'7 days'}, {value:'14',label:'14 days'},
          {value:'30',label:'30 days'}, {value:'all',label:'All'}
        ]}}},
        {name:'history_events', selector:{select:{options:[{value:'all',label:'All events'},{value:'opened',label:'Opened only'},{value:'closed',label:'Closed only'}]}}},
        {name:'history_range', selector:{select:{options:[
          {value:'7',label:'7 days'}, {value:'14',label:'14 days'},
          {value:'30',label:'30 days'}, {value:'90',label:'90 days'}, {value:'all',label:'All available'}
        ]}}}
      ],
      computeLabel: field => ({upcoming_range:'Default upcoming time range',history_range:'Default history time range',history_events:'Default history event filter',title:'Title',layout:'Default layout',default_view:'Default or fixed view',show_title:'Show title',show_tabs:'Show navigation tabs',show_buttons:'Show completion controls',show_filters:'Show filters',show_layout_toggle:'Show layout toggle',hide_when_empty:'Hide card when empty',upcoming_count:'Maximum upcoming tasks (0 = unlimited)'})[field.name]
    };
  }
  async completeTask(button, entry, early) {
    this._pending ??= new Set();
    if (this._pending.has(entry) || button.disabled) return;
    this._pending.add(entry);
    button.disabled = true;
    this.render();
    try {
      await this._hass.callService('household_tasks', early ? 'complete_early' : 'complete', {entry_id:entry});
    } catch (error) {
      globalThis.alert('Could not complete task: ' + (error?.message || String(error)));
    } finally {
      this._pending.delete(entry);
      // The original button may have been replaced during the await.
      button.disabled = false;
      this.render();
    }
  }
  getCardSize() {
    if (this.hidden) return 0;
    const height = this.getBoundingClientRect?.().height;
    return height > 0 ? Math.max(1, Math.ceil(height / 50)) : 5;
  }
  render() {
    if (!this._hass || !this.config) return;
    if (!this.shadowRoot) this.attachShadow({mode:'open'});
    this.filter = validTab(this.filter);
    this.upcomingRange = validRange(this.upcomingRange);
    this.historyRange = validHistoryRange(this.historyRange);
    const tasks = Object.entries(this._hass.states)
      .filter(([id,s]) => id.startsWith('sensor.') && asText(s?.attributes?.task_entry_id).trim() && (['open','closed'].includes(s.state) || s.attributes.history_invalid === true))
      .map(([id,s]) => ({id, name:asText(s.attributes.task_name) || (asText(s.attributes.friendly_name) || id).replace(/\s+status$/i, ''), due:s.attributes.due, dueAtOpen:s.attributes.due_at_open, opened:s.attributes.last_opened,
        entry:s.attributes.task_entry_id, state:s.state, historyInvalid:s.attributes.history_invalid === true, category:asText(s.attributes.category), triggerType:s.attributes.trigger_type,
        warnings:Array.isArray(s.attributes.entity_warnings)?s.attributes.entity_warnings.filter(warning => typeof warning === 'string'):[],
        history:Array.isArray(s.attributes.history)?s.attributes.history:[],
        completedEarlyToday:s.attributes.completed_early_today === true,
        manualAllowed:s.attributes.manual_completion_allowed === true || (s.attributes.manual_completion_allowed == null && (!s.attributes.close_type || s.attributes.close_type === "manual" || asText(s.attributes.close_type).startsWith("manual_or_")))}));
    // Identify the registered diagnostic sensor by its marker, not its default
    // entity ID, so registry renames do not break the card.
    const aggregate = Object.values(this._hass.states).find(s =>
      s?.attributes?.household_tasks_error_summary === true &&
      !['unknown','unavailable'].includes(s.state) && Array.isArray(s.attributes.errors));
    const errors = aggregate ? aggregate.attributes.errors.filter(item =>
      typeof item?.task_name === 'string' && Array.isArray(item.warnings))
      .map(item=>({name:item.task_name, warnings:item.warnings.filter(w=>typeof w==='string')}))
      .filter(item=>item.warnings.length) :
      tasks.filter(t=>t.warnings.length).map(t=>({name:t.name,warnings:t.warnings}));
    const now = new Date();
    const language = this._hass.locale?.language || this._hass.language || navigator.language || 'en-GB';
    let timeZone = this._hass.config?.time_zone;
    try { new Intl.DateTimeFormat(language, {timeZone}).format(now); }
    catch { timeZone = undefined; }
    const dateParts = date => Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', {timeZone, year:'numeric',month:'2-digit',day:'2-digit'})
        .formatToParts(date).filter(p => ['day','month','year'].includes(p.type)).map(p => [p.type,p.value]));
    const dayNumber = date => {
      const p = dateParts(date);
      return Date.UTC(Number(p.year), Number(p.month)-1, Number(p.day)) / 86400000;
    };
    const checkAllViews = this.config.hide_when_empty === true && this.config.show_tabs !== false;
    const history = (this.filter === 'history' || checkAllViews) ? tasks.flatMap(t=>t.history.filter(event=>{
      if (typeof event?.action !== 'string' || typeof event.at !== 'string') return false;
      if (this.historyEvents === 'opened' && !['opened','reopened'].includes(event.action)) return false;
      if (this.historyEvents === 'closed' && !['completed','completed_early','auto_completed'].includes(event.action)) return false;
      const date = new Date(event.at);
      if (!Number.isFinite(date.getTime()) || date > now) return false;
      return this.historyRange === 'all' || dayNumber(now) - dayNumber(date) < Number(this.historyRange);
    }).map(event=>({name:t.name,action:event.action,at:event.at,completedBy:asText(event.completed_by)})))
      .sort((a,b)=>new Date(b.at)-new Date(a.at)) : [];
    const p = dateParts(now);
    const endOfRange = new Date(Date.UTC(Number(p.year), Number(p.month)-1, Number(p.day)));
    if (this.upcomingRange === 'month') {
      const day = endOfRange.getUTCDate();
      endOfRange.setUTCDate(1);
      endOfRange.setUTCMonth(endOfRange.getUTCMonth()+1);
      const last = new Date(Date.UTC(endOfRange.getUTCFullYear(), endOfRange.getUTCMonth()+1, 0)).getUTCDate();
      endOfRange.setUTCDate(Math.min(day,last));
    } else if (this.upcomingRange !== 'all') {
      endOfRange.setUTCDate(endOfRange.getUTCDate() + Number(this.upcomingRange));
    }
    const upcoming = tasks.filter(t => {
      if (t.state !== 'closed' || !t.due) return false;
      const due = new Date(t.due);
      return !Number.isNaN(due.getTime()) && due > now &&
        (this.upcomingRange === 'all' || dayNumber(due) <= endOfRange.getTime()/86400000);
    }).sort((a,b) => new Date(a.due) - new Date(b.due));
    const openTasks = tasks.filter(t=>t.state === 'open' || t.historyInvalid);
    const visible = this.filter === 'upcoming' ? (this.upcomingCount > 0 ? upcoming.slice(0,this.upcomingCount) : upcoming) : openTasks;
    const hasEntries = checkAllViews
      ? openTasks.length > 0 || upcoming.length > 0 || history.length > 0
      : this.filter === 'history' ? history.length > 0 : visible.length > 0;
    // Don't lose access to other tabs or hide warnings. Keep the card visible
    // while editing, even if there is currently nothing to display.
    const hideCard = this.config.hide_when_empty === true && !this.preview &&
      !this.editMode && !hasEntries && errors.length === 0;
    const formatDateTime = date => {
      const locale = this._hass.locale || {};

      const configuredOrder = String(locale.date_format || '').toUpperCase();
      const order = ['DMY', 'MDY', 'YMD'].includes(configuredOrder) ? configuredOrder : null;
      const parts = new Intl.DateTimeFormat(language, {timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
      const fields = Object.fromEntries(parts.filter(p => ['day','month','year'].includes(p.type)).map(p => [p.type,p.value]));
      const datePart = order === 'DMY' ? [fields.day,fields.month,fields.year].join('/') :
        order === 'MDY' ? [fields.month,fields.day,fields.year].join('/') :
        order === 'YMD' ? [fields.year,fields.month,fields.day].join('-') :
        new Intl.DateTimeFormat(language,{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
      return datePart;
    };
    const dueInfo = t => {
      const raw = t.state === 'open' ? (t.dueAtOpen || t.opened) : t.due;
      if (!raw) return '';
      const date = new Date(raw);
      if (Number.isNaN(date.getTime())) return '';
      if (t.state !== 'open') return 'Due: ' + formatDateTime(date);
      const scheduled = Boolean(t.dueAtOpen);
      const label = scheduled ? 'Due: ' : 'Opened: ';
      const days = dayNumber(now) - dayNumber(date);
      const overdue = scheduled ? (days > 0 ? ' · ' + days + (days === 1 ? ' day overdue' : ' days overdue') :
        days === 0 ? ' · Due today' : '') : '';
      return label + formatDateTime(date) + overdue;
    };
    const status = t => {
      const raw = t.state === 'open' ? (t.dueAtOpen || t.opened) : t.due;
      const date = raw ? new Date(raw) : null;
      const valid = date && !Number.isNaN(date.getTime());
      const today = new Date();
      const difference = valid ? dayNumber(date) - dayNumber(today) : null;
      if (t.warnings.length) return {key:'warning',label:'Needs attention'};
      if (t.state === 'closed') return {key:'upcoming',label:'Upcoming'};
      if (t.triggerType === 'numeric' || t.triggerType === 'state') return {key:'automatic',label:'Sensor triggered'};
      if (difference !== null && difference < 0 && t.dueAtOpen) return {key:'overdue',label:'Overdue'};
      if (difference === 0 && t.dueAtOpen) return {key:'today',label:'Due today'};
      return {key:'open',label:'Open'};
    };
    const actionLabels = {opened:'Opened', completed:'Completed', completed_early:'Completed early', auto_completed:'Automatically completed', skipped:'Skipped', expired:'Expired', reopened:'Reopened', snoozed:'Snoozed'};
    const historyMarkup = history.length ? history.map(event => {
      const date = new Date(event.at);
      const time = new Intl.DateTimeFormat(language,{timeZone,hour:'2-digit',minute:'2-digit'}).format(date);
      const action = Object.hasOwn(actionLabels,event.action) ? actionLabels[event.action] : event.action.replace(/_/g,' ');
      const actor = ['completed','completed_early'].includes(event.action) ?
        (event.completedBy.trim() ? ' by ' + event.completedBy : ' · No user recorded') : '';
      return `<div class="task history-item"><div class="task-body"><div class="task-title"><b>${escapeHtml(event.name)}</b></div><small>${escapeHtml(action + actor)} · ${escapeHtml(formatDateTime(date))} · ${escapeHtml(time)}</small></div></div>`;
    }).join('') : '<p>No task activity in this time range.</p>';
    const regions = {
      title: escapeHtml(asText(this.config.title) || 'Household Tasks'),
      tabs: `<button data-tab="open" aria-pressed="${this.filter === 'open' ? 'true' : 'false'}">Open (${tasks.filter(t=>t.state==='open').length})</button>
      <button data-tab="upcoming" aria-pressed="${this.filter === 'upcoming' ? 'true' : 'false'}">Upcoming (${upcoming.length})</button>
      <button data-tab="history" aria-pressed="${this.filter === 'history' ? 'true' : 'false'}">History</button>`,
      alerts: errors.length ? `<div class="health-alert" role="status">⚠ ${errors.length} ${errors.length===1?'task needs':'tasks need'} attention<ul>${errors.map(item=>`<li><b>${escapeHtml(item.name)}</b><br>${escapeHtml(item.warnings.join('; '))}</li>`).join('')}</ul></div>` : '',
      content: this.filter === 'history' ? historyMarkup : (visible.length ? visible.map(t=>`<div class="task status-${status(t).key}" title="${escapeHtml(status(t).label)}"><div class="task-body"><div class="task-title"><b>${escapeHtml(t.name)}</b><span class="status-pill">${escapeHtml(status(t).label)}</span></div><small>${escapeHtml(t.category||'')}
      ${dueInfo(t)?' · '+escapeHtml(dueInfo(t)):''}</small>${t.warnings.length?`<small class="warning">⚠ ${escapeHtml(t.warnings.join('; '))}</small>`:''}</div>
      ${this.config.show_buttons !== false && t.manualAllowed && (t.state==='open' || (t.state==='closed' && ['completion','weekly','monthly','monthly_weekday','yearly'].includes(t.triggerType) && t.due))?`<button data-${t.state==='open'?'complete':'early'}="${escapeHtml(t.entry)}" ${(this._pending?.has(t.entry) || (t.state==='closed' && t.completedEarlyToday)) ? 'disabled aria-disabled="true"' : ''} aria-label="${t.state==='open'?'Complete task':'Complete early'}" title="${t.state==='open'?'Complete task':'Complete early'}">✓ ${this.compact?'':t.state==='open'?'Done':(t.completedEarlyToday?'Completed today':'Complete early')}</button>`:''}</div>`).join(''):'<p>No tasks in this view.</p>')
    };
    if(this.filter==='upcoming' && visible.length<upcoming.length) regions.content += `<small>Showing ${visible.length} of ${upcoming.length} tasks</small>`;
    const structure = JSON.stringify([this.upcomingCount>0&&![3,5,10,15,20].includes(this.upcomingCount)?this.upcomingCount:0,this.compact,this.config.show_title!==false,this.config.show_tabs!==false,this.config.show_filters!==false,this.config.show_layout_toggle!==false]);
    const markup = `<ha-card><div class="wrap ${this.compact?'compact':''}"><div class="heading">${this.config.show_title!==false?'<h2>'+regions.title+'</h2>':''}${this.config.show_layout_toggle!==false?'<button id="layout-toggle" class="layout-toggle" aria-label="Switch to '+(this.compact?'standard':'compact')+' layout" title="Switch layout">'+(this.compact?'▤':'☰')+'</button>':''}</div>
      <div class="tabs" ${this.config.show_tabs===false?'hidden':''}>${regions.tabs}</div>
      ${this.config.show_filters===false?'':this.filter === 'upcoming' ? `<div class="range-filter"><div class="filter-group"><label for="upcoming-range">Due within</label>
      <select id="upcoming-range" aria-label="Upcoming task time range">
        <option value="7" ${this.upcomingRange === '7' ? 'selected' : ''}>7 days</option>
        <option value="14" ${this.upcomingRange === '14' ? 'selected' : ''}>14 days</option>
        <option value="30" ${this.upcomingRange === '30' ? 'selected' : ''}>30 days</option>${this.upcomingRange === 'month' ? '<option value="month" selected>1 month (legacy)</option>' : ''}
        <option value="all" ${this.upcomingRange === 'all' ? 'selected' : ''}>All</option>
      </select></div><div class="filter-group"><label for="upcoming-count">Limit</label><select id="upcoming-count" aria-label="Maximum upcoming tasks"><option value="0">All</option>${[3,5,10,15,20,...(validCount(this.config.upcoming_count)>0&&![3,5,10,15,20].includes(validCount(this.config.upcoming_count))?[validCount(this.config.upcoming_count)]:[])].map(n=>`<option value="${n}">${n}</option>`).join('')}</select></div></div>` : this.filter === 'history' ? `<div class="range-filter"><div class="filter-group"><label for="history-range">Period</label>
      <select id="history-range" aria-label="History time range">
        <option value="7" ${this.historyRange === '7' ? 'selected' : ''}>Last 7 days</option>
        <option value="14" ${this.historyRange === '14' ? 'selected' : ''}>Last 14 days</option>
        <option value="30" ${this.historyRange === '30' ? 'selected' : ''}>Last 30 days</option>
        <option value="90" ${this.historyRange === '90' ? 'selected' : ''}>Last 90 days</option>
        <option value="all" ${this.historyRange === 'all' ? 'selected' : ''}>All available</option>
      </select></div><div class="filter-group"><label for="history-events">Events</label><select id="history-events" aria-label="History event filter"><option value="all">All events</option><option value="opened">Opened only</option><option value="closed">Closed only</option></select></div></div>` : ''}
      <div class="alerts">${regions.alerts}</div>
      <div class="task-list">${regions.content}</div>
      </div></ha-card><style>.wrap{padding:16px}h2{margin:0 0 16px;font-size:20px}
      .heading{display:flex;align-items:center;justify-content:space-between;gap:8px}.heading h2{flex:1}.layout-toggle{margin-left:auto;min-width:44px;min-height:44px;border:0;background:none;color:var(--primary-text-color);font-size:22px;cursor:pointer}.tabs[hidden]{display:none}.compact{padding:12px}.compact .task{padding:3px 0;margin:0;border-left:0;border-radius:0;border-bottom:1px solid var(--divider-color);background:none;gap:8px;flex-wrap:nowrap}.compact .task:before{content:'';width:7px;height:7px;border-radius:50%;background:var(--task-accent);flex-shrink:0}.compact .task-title b{font-weight:400}.compact .status-pill{display:none}.compact .task button{width:44px;min-height:44px;border:0;background:none;color:var(--primary-color);padding:0}.compact .task-body small{margin-top:0;font-size:11px}.range-filter input{width:65px;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);padding:7px;border-radius:8px}.tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}.tabs button,.task button{border:1px solid var(--divider-color);
      border-radius:8px;padding:9px;background:var(--card-background-color);color:var(--primary-text-color);cursor:pointer}
      .task{--task-accent:var(--primary-color,#2196f3);display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px;margin:8px 0;border-left:4px solid var(--task-accent);border-radius:9px;background:var(--secondary-background-color,rgba(127,127,127,.07))}
      .task-body{min-width:0;flex:1}.task-title{display:flex;align-items:center;gap:9px;flex-wrap:wrap}.task-title b{overflow-wrap:anywhere}
      .status-pill{font-size:11px;font-weight:600;border:1px solid var(--task-accent);color:var(--task-accent);border-radius:12px;padding:2px 8px;white-space:nowrap}
      .status-overdue{--task-accent:var(--error-color,#db4437)}.status-today{--task-accent:var(--warning-color,#e5a100)}
      .status-upcoming{--task-accent:var(--success-color,#43a047)}.status-automatic{--task-accent:var(--info-color,#2196f3)}
      .status-warning{--task-accent:var(--warning-color,#e5a100)}
      .tabs button[aria-pressed="true"]{border-color:var(--primary-color)}
      .range-filter{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 12px}
      .filter-group{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;max-width:100%}.filter-group label{white-space:nowrap}.range-filter label{font-size:13px;color:var(--secondary-text-color)}
      .range-filter select{background:var(--card-background-color);color:var(--primary-text-color);border:1px solid var(--divider-color);border-radius:8px;padding:7px 10px;font:inherit}
      .task button{flex-shrink:0;min-height:44px}button:focus-visible,select:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}@media(max-width:420px){.task{flex-wrap:wrap}.task button{width:100%}}.task button:disabled{opacity:.55;cursor:default}.health-alert,.warning{color:var(--warning-color,#c77b00)}.health-alert ul{margin:6px 0 0;padding-inline-start:20px}.health-alert li{margin:4px 0;overflow-wrap:anywhere}.health-alert{margin:8px 0;padding:8px;border:1px solid currentColor;border-radius:8px;font-size:13px}small{display:block;color:var(--secondary-text-color);margin-top:4px}</style>`;
    if (markup === this._lastMarkup) { this.updateVisibility(hideCard); return; }
    const focused = this.shadowRoot.activeElement;
    const focusKey = focused?.dataset ? ['tab','complete','early'].find(key => focused.dataset[key] !== undefined) : undefined;
    const focusValue = focusKey ? focused.dataset[focusKey] : undefined;
    const focusId = ['upcoming-range','history-range','upcoming-count','history-events','layout-toggle'].includes(focused?.id) ? focused.id : null;
    // Keep the native range control mounted when task state changes. Replacing
    // its node closes the OS/browser popup, even if focus is restored.
    const selectors = {title:'h2',tabs:'.tabs',alerts:'.alerts',content:'.task-list'};
    const nodes = Object.fromEntries(Object.entries(selectors).map(([key,selector]) =>
      [key,this.shadowRoot.querySelector(selector)]));
    if (this._lastStructure === structure && this._lastTab === this.filter && Object.entries(nodes).every(([key,node])=>key==='title' && this.config.show_title===false || Boolean(node))) {
      for (const key of Object.keys(regions)) {
        if (nodes[key] && this._lastRegions?.[key] !== regions[key]) nodes[key].innerHTML = regions[key];
      }
    } else {
      this.shadowRoot.innerHTML = markup;
    }
    this._lastStructure = structure;
    this._lastMarkup = markup;
    const toggle=this.shadowRoot.querySelector('.layout-toggle');
    if(toggle) toggle.onclick=()=>{this.compact=!this.compact;this.render();};
    const countInput=this.shadowRoot.querySelector('#upcoming-count');
    if(countInput){
      countInput.value=String(this.upcomingCount||0);
      countInput.onchange=()=>{
        const raw=countInput.value;
        if(raw!==null && String(raw).trim() && Number.isInteger(Number(raw)) && Number(raw)>=0 && Number(raw)<=1000){
          this.upcomingCount=Number(raw);
          this.render();
        }
        const current=this.shadowRoot.querySelector('#upcoming-count');
        if(current) current.value=String(this.upcomingCount||0);
      };
    }
    this._lastTab = this.filter;
    this._lastRegions = regions;
    this.shadowRoot.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{this.filter=validTab(b.dataset.tab);this.render()});
    const eventSelector=this.shadowRoot.querySelector('#history-events');
    if(eventSelector){eventSelector.value=validHistoryEvents(this.historyEvents);eventSelector.onchange=()=>{this.historyEvents=validHistoryEvents(eventSelector.value);this.render();};}
    const historySelected = this.filter === 'history';
    const rangeSelector = this.shadowRoot.querySelector(historySelected ? '#history-range' : '#upcoming-range');
    if (rangeSelector) {
      const key = historySelected ? 'historyRange' : 'upcomingRange';
      const validate = historySelected ? validHistoryRange : validRange;
      if (rangeSelector.value !== this[key]) rangeSelector.value = this[key];
      rangeSelector.onchange = event => { this[key] = validate(event.target.value); this.render(); };
    }
    this.shadowRoot.querySelectorAll('[data-complete]').forEach(b=>b.onclick=()=>this.completeTask(b,b.dataset.complete,false));
    this.shadowRoot.querySelectorAll('[data-early]').forEach(button => {
      button.onclick = async () => {
        if (button.disabled) return;
        const task = tasks.find(t => t.entry === button.dataset.early);
        if (!task) return;
        const confirmed = globalThis.confirm(
          'Complete "' + task.name + '" early?\n\n' +
          'This records a completion now and updates its next due date.'
        );
        if (!confirmed) return;
        await this.completeTask(button,button.dataset.early,true);
      };
    });
    // Match dataset values in JavaScript, never interpolate task IDs into selectors.
    const replacement = focusId ? this.shadowRoot.querySelector('#'+focusId) : focusKey ?
      Array.from(this.shadowRoot.querySelectorAll('[data-' + focusKey + ']'))
        .find(element => element.dataset[focusKey] === focusValue) : null;
    if (replacement && replacement !== focused && !replacement.disabled) replacement.focus?.({preventScroll:true});
    this.updateVisibility(hideCard);
  }
}
if (!customElements.get?.('household-tasks-card')) customElements.define('household-tasks-card',HouseholdTasksCard);
window.customCards=window.customCards||[];
if (!window.customCards.some(card => card.type === 'household-tasks-card')) window.customCards.push({type:'household-tasks-card',name:'Household Tasks',description:'Open and upcoming household tasks, errors and recent activity'});
}
