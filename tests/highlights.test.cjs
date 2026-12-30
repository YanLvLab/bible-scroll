const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../reader/highlights.js');
const source='test-source',key='23:v:1:0',text='在起初天主创造了天地。';
const span=(start,end,other={})=>({source,key,start,end,quote:text.slice(start,end),...other});
test('all six colors persist exactly on selected substring',()=>{
 for(const color of H.colors){let result=H.changes([], [span(1,6)],color);assert.deepEqual(result,[{...span(1,6),color}]);assert.equal(H.forText(result,source,key,text).length,1)}
});
test('recolor an interior range splits earlier highlights without losing neighboring text',()=>{
 let r=H.changes([],[span(0,10)],'yellow');r=H.changes(r,[span(3,6)],'pink');
 assert.deepEqual(r.map(x=>[x.start,x.end,x.color,x.quote]),[[0,3,'yellow',text.slice(0,3)],[3,6,'pink',text.slice(3,6)],[6,10,'yellow',text.slice(6,10)]]);
});
test('cancel selected subrange only, preserve others and different verse anchors',()=>{
 let r=H.changes([],[span(0,10),span(0,4,{key:'23:v:2:0'})],'green');
 r=H.changes(r,[span(2,7)],null);assert.deepEqual(r.filter(x=>x.key===key).map(x=>[x.start,x.end]),[[0,2],[7,10]]);assert.equal(r.filter(x=>x.key!==key).length,1);
});
test('adjacent highlights same color merge and corrupt or outdated sources never display',()=>{
 let r=H.changes([],[span(0,3)],'blue');r=H.changes(r,[span(3,6)],'blue');assert.equal(r.length,1);assert.equal(r[0].quote,text.slice(0,6));assert.equal(H.forText(r,source,key,'不同的字词').length,0);assert.equal(H.forText(r,'another-source',key,text).length,0);assert.equal(H.clean([{...r[0],quote:'wrong'}]).length,0);
});
test('one selection may cover multiple verse anchors without mixing them',()=>{
 const other={key:'23:v:2:0'};const r=H.changes([],[span(3,7),span(0,4,other)],'purple');assert.equal(r.length,2);assert.equal(H.overlap(r,span(4,6)),true);assert.equal(H.overlap(r,span(7,9)),false)
});
