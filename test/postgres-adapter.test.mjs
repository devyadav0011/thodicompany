import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPostgresDb, initializePostgres, translateD1Sql} from '../postgres/adapter.mjs';
import {migrations} from '../postgres/migrations.mjs';

function emulate({rejectFirstMigration=false}={}){
 const calls=[];
 let pendingFailure=rejectFirstMigration;
 let version=0;
 const result=(rows=[],rowCount=rows.length)=>({rows,rowCount});
 async function query(text,values=[],where='transaction'){
   calls.push({where,text,values});
   if(text.includes('SELECT version FROM thodi_company.schema_migrations')) return result(version?[{version}]:[]);
   if(text.includes('CREATE TABLE IF NOT EXISTS thodi_company.rooms')){
     if(pendingFailure){pendingFailure=false;throw Error('transient migration failure');}
     return result();
   }
   if(text.includes('INSERT INTO thodi_company.schema_migrations')){version=values[0];return result([],1);}
   if(text.includes('not_valid_column'))throw Error('bad query');
   if(text.includes('SELECT expires_at'))return result([{expires_at:'1796161203000',payload:'123'}]);
   if(text.includes('COUNT(*)'))return result([{activations:'3'}]);
   if(text.includes('INSERT INTO thodi_company.rooms'))return result([],1);
   return result();
 }
 const pool={
  query:(q,v)=>query(q,v,'pool'),
  connect:async()=>({query,release:(broken)=>calls.push({where:'release',broken})}),
 };
 return {calls,pool};
}

test('Postgres D1 adapter translates bind slots, schema, ignores and UTC dates',()=>{
 assert.deepEqual(
   translateD1Sql("INSERT OR IGNORE INTO rooms(id,expires_at,payload) VALUES (?,?, '?');"),
   {text:"INSERT INTO thodi_company.rooms(id,expires_at,payload) VALUES ($1,$2, '?') ON CONFLICT DO NOTHING",count:2},
 );
 assert.equal(
   translateD1Sql('SELECT a FROM match_pairs JOIN rooms ON id = ? WHERE expires_at > ?').text,
   'SELECT a FROM thodi_company.match_pairs JOIN thodi_company.rooms ON id = $1 WHERE expires_at > $2'
 );
 const daily=translateD1Sql("SELECT * FROM metrics_daily_totals WHERE activation_day >= date('now','-90 days')");
 assert.match(daily.text,/FROM thodi_company\.metrics_daily_totals/);
 assert.match(daily.text,/AT TIME ZONE 'UTC'/);
 assert.equal(daily.count,0);
 assert.match(migrations[0].sql,/expires_at BIGINT/);
});

test('Postgres D1 adapter initializes once, and projects safe numeric bigint fields',async()=>{
 const {pool,calls}=emulate();
 const db=createPostgresDb(pool);
 await Promise.all([initializePostgres(pool),initializePostgres(pool)]);
 const row=await db.prepare('SELECT expires_at,payload FROM rooms WHERE id = ?').bind('test-key').first();
 assert.deepEqual(row,{expires_at:1796161203000,payload:'123'});
 const results=await db.prepare('SELECT COUNT(*) AS activations FROM metrics_receipts').all();
 assert.deepEqual(results.results,[{activations:3}]);
 assert.equal(await db.prepare('SELECT member_key FROM match_queue').first(),null);
 assert.equal(calls.filter(c=>c.text?.startsWith('INSERT INTO thodi_company.schema_migrations')).length,1);
 assert.ok(calls.some(c=>c.text==='SELECT pg_advisory_xact_lock(1796161203, 1)'));
 assert.ok(calls.some(c=>c.values?.[0]==='test-key'&&c.where==='pool'));
});

test('Postgres D1 adapter reattempts transient migrations and rolls back a batch',async()=>{
 const {pool,calls}=emulate({rejectFirstMigration:true});
 const db=createPostgresDb(pool);
 await assert.rejects(()=>initializePostgres(pool),/transient migration failure/);
 await initializePostgres(pool);
 const write=db.prepare('INSERT OR IGNORE INTO rooms (id,owner,expires_at,revision,payload) VALUES (?,?,?,0,?)').bind('room-id','owner-id',1796161203000,'{}');
 const readBad=db.prepare('SELECT not_valid_column FROM rooms');
 await assert.rejects(()=>db.batch([write,readBad]),/bad query/);
 assert.deepEqual(calls.slice(-6).map(c=>c.text??'RELEASE'),[
   'BEGIN','SELECT pg_advisory_xact_lock(1796161203, 2)',
   'INSERT INTO thodi_company.rooms (id,owner,expires_at,revision,payload) VALUES ($1,$2,$3,0,$4) ON CONFLICT DO NOTHING',
   'SELECT not_valid_column FROM thodi_company.rooms','ROLLBACK','RELEASE',
 ]);
 const statuses=await db.batch([write]);
 assert.equal(statuses[0].meta.changes,1);
 assert.deepEqual(calls.slice(-2).map(c=>c.text??'RELEASE'),['COMMIT','RELEASE']);
 await assert.rejects(()=>db.prepare('SELECT * FROM rooms WHERE id = ?').first(),/Invalid bound/);
});
