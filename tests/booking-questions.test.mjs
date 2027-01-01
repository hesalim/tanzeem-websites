import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const src = await readFile(new URL('../js/audacity.js',import.meta.url),'utf8');
function context(elements={},groups={}) {
  const sandbox=vm.createContext({
    document:{
      getElementById:id=>elements[id]??null,
      getElementsByName:id=>groups[id]??[],
      querySelectorAll:()=>[],
      querySelector:()=>null,
    },
    window:{addEventListener(){}},
    console,
  });
  vm.runInContext(src.replace(/loadWorkshopsFromTanzeem\(\);\s*$/,''),sandbox);
  return sandbox;
}

test('custom embedded booking HTML escapes labels, options and responses',()=>{
  const c=context();
  c.b={questions:[
    {id:'one',label:'<script>alert(1)</script>',type:'SHORT_TEXT',required:true},
    {id:'two',label:'Drink?',type:'SINGLE_CHOICE',required:false,options:['Wine','<img src=x onerror=alert(1)>']},
    {id:'three',label:'Snacks?',type:'MULTI_CHOICE',required:false,options:['<b>Crackers</b>','Cheese']},
    {id:'four',label:'Water?',type:'YES_NO',required:true},
  ],answers:{one:'"><script>',two:'Wine',three:['Cheese'],four:false}};
  const html=vm.runInContext('bookingQuestionsHTML(b)',c);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>')&&!html.includes('<img'));
  assert.match(html,/value="Wine" selected/);
  assert.match(html,/value="Cheese" checked/);
  assert.match(html,/value="no" selected/);
});
test('collect answers keeps false as boolean and multi choices as array',()=>{
  const c=context({'booking-q-one':{value:'no'},'booking-q-two':{value:'Wine'}},{
    'booking-q-three':[{checked:true,value:'Crackers'},{checked:false,value:'Cheese'}],
  });
  c.b={questions:[{id:'one',type:'YES_NO'},{id:'two',type:'SINGLE_CHOICE'},{id:'three',type:'MULTI_CHOICE'}],answers:{}};
  vm.runInContext('collectBookingAnswers(b)',c);
  assert.deepEqual(JSON.parse(JSON.stringify(c.b.answers)),{one:false,two:'Wine',three:['Crackers']});
});
