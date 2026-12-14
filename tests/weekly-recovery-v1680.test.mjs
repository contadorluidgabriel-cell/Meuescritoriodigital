import {test} from 'node:test'
import assert from 'node:assert/strict'
import {recoveryReminder,markRecoveryRequested} from '../src/lib/officeRecoveryDownload.js'
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}}
test('weekly reminder is isolated by office and becomes due after seven days',()=>{
 const storage=memory(),date=new Date('2026-12-13T15:00:00Z'),now=date.getTime(),week=7*86400000
 assert.equal(recoveryReminder('a',now,storage).due,true)
 markRecoveryRequested('a',date,storage)
 assert.deepEqual(recoveryReminder('a',now,storage),{last:now,next:now+week,due:false})
 assert.equal(recoveryReminder('a',now+week-1,storage).due,false)
 assert.equal(recoveryReminder('a',now+week,storage).due,true)
 assert.equal(recoveryReminder('b',now,storage).due,true)
 markRecoveryRequested('a',new Date(now+week),storage)
 assert.equal(recoveryReminder('a',now+week,storage).due,false)
})
test('invalid, future and unavailable device storage do not suppress reminders',()=>{
 const storage=memory(),now=Date.parse('2026-12-13T15:00:00Z')
 markRecoveryRequested('a',new Date(now+86400000),storage)
 assert.equal(recoveryReminder('a',now,storage).due,true)
 storage.setItem('office-recovery-request-v1:a','invalid')
 assert.equal(recoveryReminder('a',now,storage).due,true)
 const unavailable={getItem(){throw Error('unavailable')},setItem(){throw Error('unavailable')}}
 assert.doesNotThrow(()=>markRecoveryRequested('a',new Date(now),unavailable))
 assert.equal(recoveryReminder('a',now,unavailable).due,true)
})
