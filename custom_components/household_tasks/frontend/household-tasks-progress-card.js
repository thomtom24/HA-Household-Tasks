{
const asText = value => typeof value === 'string' ? value : '';
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[c]));
const numeric = value => {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
const isoDay = value => {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(asText(value));
  if (!match) return null;
  const [y,m,d] = match.slice(1).map(Number);
  const ms = Date.UTC(y,m-1,d);
  const check = new Date(ms);
  return check.getUTCFullYear() === y && check.getUTCMonth() === m-1 && check.getUTCDate() === d ? ms / 86400000 : null;
};
const localToday = (now, timeZone) => {
  let parts;
  try {
    parts = new Intl.DateTimeFormat('en-GB', {timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  } catch {
    parts = new Intl.DateTimeFormat('en-GB', {year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  }
  const fields = Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return isoDay(fields.year+'-'+fields.month+'-'+fields.day);
};
const clamp = n => Math.max(0, Math.min(100,n));
const format = n => String(Math.round(n*100)/100);
class HouseholdTasksProgressCard extends HTMLElement {
  static getStubConfig() {
    return {title:'Household maintenance cycles', show_open:true};
  }
  static getConfigForm() {
    return {schema:[
      {name:'title',selector:{text:{}}},
      {name:'entities',selector:{entity:{multiple:true,filter:[{domain:'sensor',integration:'household_tasks'}]}}},
      {name:'show_open',selector:{boolean:{}}},
      {name:'max_items',selector:{number:{min:0,max:1000,step:1,mode:'box'}}},
      {name:'sort',selector:{select:{options:[
        {value:'progress',label:'Most due first'},{value:'name',label:'Task name'}
      ]}}}
    ],computeLabel: field=>({title:'Title',entities:'Tasks (empty = all)',show_open:'Show open tasks',sort:'Sort by',max_items:'Maximum tasks (0 = unlimited)'})[field.name]};
  }
  setConfig(config) {
    this._config = {...config};
    this.render();
  }
  set hass(hass) { this._hass=hass; this.render(); }
  connectedCallback() {
    if (!this._timer) this._timer=setInterval(()=>this.render(),60000);
    this.render();
  }
  disconnectedCallback() { clearInterval(this._timer); this._timer=null; }
  getCardSize() { return Math.max(2,Math.ceil((this._rowCount || 0)*1.4+1)); }
  static progressRows(hass, config, now=new Date()) {
    const today=localToday(now,hass.config?.time_zone);
    const selected=Array.isArray(config.entities) && config.entities.length ? new Set(config.entities) : null;
    const sources=new Map((Array.isArray(config.usage) ? config.usage : [])
      .filter(item=>item && typeof item.task === 'string').map(item=>[item.task,item]));
    const rows=[];
    for (const [id,s] of Object.entries(hass.states || {})) {
      const a=s?.attributes || {};
      if (!id.startsWith('sensor.') || !asText(a.task_entry_id).trim() || (selected && !selected.has(id))) continue;
      const open=s.state==='open';
      if (!open && s.state!=='closed') continue;
      if (open && config.show_open===false) continue;
      if (a.history_invalid===true) continue;
      const name=asText(a.task_name) || asText(a.friendly_name) || id;
      const source=sources.get(id);
      let elapsed,total,unit,remaining,detail;
      if (source) {
        const current=hass.states[source.entity];
        elapsed=numeric(current?.state);
        total=numeric(source.target);
        unit=asText(source.unit).trim() || asText(current?.attributes?.unit_of_measurement).trim() || 'units';
        if (elapsed===null || elapsed<0 || total===null || total<=0) {
          rows.push({id,name,open,percent:null,remaining:'Usage unavailable',detail:'Check usage sensor and target.',warning:true});
          continue;
        }
      } else {
        const start=isoDay(a.cycle_start);
        const end=isoDay(open ? (a.due_at_open || a.due) : a.due);
        if (start===null || end===null || today===null || end<=start) continue;
        total=end-start;
        elapsed=Math.max(0,today-start);
        unit='days';
      }
      const left=total-elapsed;
      if (left<0) remaining=source ? format(-left)+' '+unit+' past target' : format(-left)+' '+(-left===1?'day':'days')+' overdue';
      else if (left===0) remaining=source?'Target reached':'Due today';
      else remaining=format(left)+' '+(!source&&left===1?'day':unit)+' left';
      detail=format(elapsed)+' / '+format(total)+' '+unit+' elapsed';
      const percent=clamp(elapsed/total*100);
      rows.push({id,name,open,percent,remaining,detail,warning:a.has_entity_warning===true});
    }
    rows.sort((a,b)=>config.sort==='name' ? a.name.localeCompare(b.name) :
      Number(b.open)-Number(a.open) || (b.percent??-1)-(a.percent??-1) || a.name.localeCompare(b.name));
    const limit=Number(config.max_items);
    return Number.isSafeInteger(limit) && limit>0 ? rows.slice(0,limit) : rows;
  }
  render() {
    if (!this._hass || !this._config) return;
    if (!this.shadowRoot) this.attachShadow({mode:'open'});
    const rows=HouseholdTasksProgressCard.progressRows(this._hass,this._config);
    this._rowCount=rows.length;
    const title=asText(this._config.title) || 'Household maintenance cycles';
    const items=rows.map(r=>{
      const level=r.open || r.percent>=80 ? 'red' : r.percent>=60 ? 'amber' : 'green';
      const bar=r.percent===null ? '' :
        '<div class="track" role="progressbar" aria-label="'+escapeHtml(r.name)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(r.percent)+'">'+
        '<div class="fill '+level+'" style="width:'+r.percent+'%"></div></div>';
      return '<div class="task"><div class="line"><strong>'+escapeHtml(r.name)+'</strong><span>'+escapeHtml(r.remaining)+'</span></div>'+
        bar+'<div class="detail">'+escapeHtml(r.detail)+(r.open?' · Open':'')+(r.warning?' · Check task warnings':'')+'</div></div>';
    }).join('');
    const markup='<ha-card><div class="wrap"><h2>'+escapeHtml(title)+'</h2>'+
      (items || '<p>No tasks with a known maintenance cycle. Configure usage sensors for event-driven tasks.</p>')+
      '</div></ha-card><style>'+
      ':host{display:block}.wrap{padding:16px}h2{font-size:20px;margin:0 0 16px;font-weight:500}'+
      '.task{margin:0 0 16px}.task:last-child{margin-bottom:0}.line{display:flex;justify-content:space-between;gap:12px;align-items:baseline;margin-bottom:6px}.line strong{font-weight:500;overflow-wrap:anywhere;min-width:0}.line span{text-align:right;flex-shrink:0;color:var(--secondary-text-color)}'+
      '.track{height:12px;border-radius:6px;overflow:hidden;background:var(--divider-color,rgba(127,127,127,.22))}.fill{height:100%;border-radius:6px}.green{background:var(--success-color,#359568)}.amber{background:var(--warning-color,#e6a23c)}.red{background:var(--error-color,#dc2626)}'+
      '.detail,p{font-size:12px;color:var(--secondary-text-color);margin-top:4px}@media(max-width:340px){.line{flex-wrap:wrap;gap:3px}.line span{text-align:left;flex-shrink:1}}'+
      '</style>';
    if (markup!==this._lastMarkup) { this.shadowRoot.innerHTML=markup; this._lastMarkup=markup; }
  }
}
if (!customElements.get?.('household-tasks-progress-card')) customElements.define('household-tasks-progress-card',HouseholdTasksProgressCard);
window.customCards=window.customCards||[];
if (!window.customCards.some(card=>card.type==='household-tasks-progress-card')) window.customCards.push({
  type:'household-tasks-progress-card',name:'Household Tasks Progress',description:'Maintenance cycle progress and remaining time or usage',preview:true
});
}
