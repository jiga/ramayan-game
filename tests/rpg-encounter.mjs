// Use the same guard to check normal damage, a timed defence, a miss and a return after defeat.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const base=process.env.BASE||pathToFileURL('dist/index.html').href
const out=process.env.SAVE||'output/rpg/encounter'
mkdirSync(out,{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--mute-audio']})
const p=await b.newPage({offline:base.startsWith('file:'),viewport:{width:1100,height:688}})
const report=[],errors=[]
p.on('pageerror',e=>errors.push(e.message.slice(0,366)))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,459))})
await p.routeWebSocket(/.*/,()=>{})
let s
const tick=async ms=>{
  s=await p.evaluate(ms=>{advanceTime(ms);return JSON.parse(render_game_to_text())},ms)
  assert.deepEqual(errors,[])
  return s
}
const press=key=>p.keyboard.press(key)
const guard=()=>s.foes.find(f=>f.kind==='guard')
async function save(name){
  console.log(name,s.mode,s.player.action,s.player.hp,'HP',s.player.stamina,'stamina',guard().action,guard().phase)
  report.push({name,player:s.player,foe:guard(),mode:s.mode})
  await p.screenshot({path:out+'/'+name+'.jpg',quality:89})
}
async function until(ok,interval=82,limit=80){
  for(let i=0;i<limit&&!ok();i++)await tick(interval)
  assert(ok(),JSON.stringify([s.mode,s.player,guard()]))
}
try {
 await p.goto(base+'?test#rpg')
 await p.waitForFunction(()=>window.render_game_to_text&&JSON.parse(render_game_to_text()).game==='rpg',null,{timeout:60000})
 await press('m')
 await tick(1137)
 await press('j')
 await tick(317)
 assert.equal(guard().hp,guard().max)
 await save('miss')
 await tick(731)
 await p.keyboard.down('Shift')
 await p.keyboard.down('w')
 await tick(3510)
 await p.keyboard.up('w')
 await p.keyboard.up('Shift')
 await press('q')
 await tick(131)
 assert.equal(s.player.locked,guard().id)
 await until(()=>s.player.hp<120)
 await save('hit')
 const hurt=s.player.hp
 await until(()=>s.player.action==='move')
 await press('r')
 await tick(619)
 assert.equal(s.player.flasks,2)
 assert.equal(s.player.hp,120)
 await save('heal')
 await until(()=>guard().action==='slash'&&guard().phase>.416&&guard().phase<.535,44,160)
 const hp=s.player.hp
 await p.keyboard.down('l')
 await until(()=>guard().action==='stagger',34,13)
 await save('parry')
 assert.equal(s.player.hp,hp)
 assert(hp<=120&&hurt>0)
 await p.keyboard.up('l')
 await until(()=>guard().windup&&guard().phase>.397,51,120)
 const before=s.player.hp
 await press('Space')
 await tick(312)
 assert(s.player.immune)
 await save('evade')
 await tick(639)
 assert.equal(s.player.hp,before)
 await tick(34500)
 await save('defeat')
 assert.equal(s.mode,'fallen')
 assert.equal(s.player.hp,0)
 await p.click('[data-link=revive]')
 await tick(809)
 await save('return')
 assert.equal(s.mode,'play')
 assert.equal(s.player.hp,s.player.maxHp)
 assert.equal(s.player.flasks,3)
 assert.equal(s.player.position[2],0)
 assert.equal(guard().hp,guard().max)
 assert.equal(s.player.footfalls>0,true)
 console.log('PASS miss, impact, drink, timed guard, dodge, defeat, revive')
}finally{
 writeFileSync(out+'/report.json',JSON.stringify({report,errors},null,2))
 await b.close()
}
