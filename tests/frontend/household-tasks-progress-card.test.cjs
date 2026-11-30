const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
let Card;
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../custom_components/household_tasks/frontend/household-tasks-progress-card.js'),'utf8'),{
  HTMLElement:class {}, customElements:{get:()=>undefined,define:(_name,c)=>{Card=c;}}, window:{}
});
const task=(attributes={},state='closed')=>({state,attributes:{task_entry_id:'one',task_name:'Task',...attributes}});
const id='sensor.task_status';
const now=new Date('2026-11-30T23:30:00Z');
const hass=(states,time_zone='Europe/London')=>({states,config:{time_zone}});
const scheduled=task({cycle_start:'2026-11-24',due:'2026-12-01T00:00:00+00:00'});
test('calendar progress respects HA timezone',()=>{
  const [r]=Card.progressRows(hass({[id]:scheduled}),{},now);
  assert.equal(r.remaining,'1 day left');
  assert.equal(r.detail,'6 / 7 days elapsed');
  assert.ok(Math.abs(r.percent-600/7)<1e-9);
  const [other]=Card.progressRows(hass({[id]:scheduled},'Europe/Paris'),{},now);
  assert.equal(other.remaining,'Due today');
});
test('open overdue uses original due date and clamps bar',()=>{
  const [r]=Card.progressRows(hass({[id]:task({cycle_start:'2026-11-21',due_at_open:'2026-11-28',due:'2026-12-05'},'open')}),{},now);
  assert.equal(r.percent,100);
  assert.equal(r.remaining,'2 days overdue');
});
test('usage source and invalid sensor',()=>{
  const config={usage:[{task:id,entity:'sensor.cycles',target:30,unit:'cycles'}]};
  const states={[id]:task(),'sensor.cycles':{state:'23'}};
  const [r]=Card.progressRows(hass(states),config,now);
  assert.equal(r.remaining,'7 cycles left');
  assert.equal(r.detail,'23 / 30 cycles elapsed');
  states['sensor.cycles'].state='unavailable';
  const [unknown]=Card.progressRows(hass(states),config,now);
  assert.equal(unknown.percent,null);
  assert.equal(unknown.remaining,'Usage unavailable');
});
test('entity filtering, open filter and unknown cycles',()=>{
  assert.equal(Card.progressRows(hass({[id]:scheduled}),{entities:['sensor.other']},now).length,0);
  assert.equal(Card.progressRows(hass({[id]:task({},'open')}),{show_open:false},now).length,0);
  assert.equal(Card.progressRows(hass({[id]:task()}),{},now).length,0);
});
