/* Run from repo root with jsdom available. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');

async function main(){
  const source=JSON.parse(fs.readFileSync('data/forecast.json','utf8'));
  const d=source.hourly;
  d.precipitation.fill(0);
  d.snowfall.fill(null);
  for(const [i,total,snow] of [[4,2,0],[7,2,2],[12,2,1],[24,2,null],[36,2,3],[72,1,.5],[73,2,1]]){
    d.precipitation[i]=total;
    d.snowfall[i]=snow;
  }
  const doc=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://example.test/',runScripts:'outside-only'});
  const w=doc.window;
  try {
    w.fetch=async url=>{assert.equal(url,'./data/forecast.json?v=20');return {ok:true,json:async()=>source};};
    w.setInterval=()=>0;
    w.eval(fs.readFileSync('app.js','utf8'));
    await new Promise(resolve=>setImmediate(resolve));
    const groups=[...w.document.querySelectorAll('#precip-chart g')].filter(g=>g.querySelector('rect[data-precip-kind]'));
    assert.deepEqual(groups.map(g=>[...g.querySelectorAll('rect')].map(r=>r.dataset.precipKind)),
      [['rain'],['snow'],['rain','snow'],['unknown'],['snow'],['rain','snow'],['rain','snow']]);
    assert.match(groups[3].querySelector('title').textContent,/druh neurčen/);
    const doc=w.document;
    const axis=()=>[...doc.querySelectorAll('#precip-chart text[x="50"]')].map(n=>Number(n.textContent.replace(',','.')));
    const reload=async()=>{doc.querySelector("#refresh").click();await new Promise(r=>setImmediate(r));};
    assert.deepEqual(axis(),[0,1,2,3,4,5]);
    assert.equal(groups[0].querySelector('rect').getAttribute('fill'),'#2879d0');
    assert.equal(groups[1].querySelector('rect').getAttribute('fill'),'#27834b');
    assert.equal(doc.querySelector('#precip-note').hidden,false);
    const total=g=>[...g.querySelectorAll('rect')].reduce((sum,r)=>sum+Number(r.getAttribute('height')),0);
    for(const i of [1,2,3,4,6]) assert.ok(Math.abs(total(groups[0])-total(groups[i]))<1e-10);
    for(const id of ['temperature-chart','wind-chart','precip-chart','pressure-chart','cloud-chart'])
      assert.ok(w.document.querySelector('#'+id+' path'),id);
    assert.ok(w.document.querySelector('#error').hidden);
    d.precipitation.fill(0);d.snowfall.fill(0);
    await reload();assert.deepEqual(axis(),[0,1,2,3,4,5]);
    assert.equal(doc.querySelector('#precip-note').hidden,true);
    d.precipitation[32]=1;await reload();
    assert.deepEqual(axis(),[0,1,2,3,4,5]);
    const one=doc.querySelector('#precip-chart rect[data-precip-kind=rain]');
    assert.ok(Math.abs(Number(one.getAttribute('height'))-39.2)<1e-8);
    d.precipitation[32]=12;await reload();
    assert.deepEqual(axis(),[0,5,10,15]);
    console.log('Meteogram: colours, missing phase notice, 5 mm/h floor, larger range and other panels OK');
  } finally {w.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
