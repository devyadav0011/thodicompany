import {schema, migrations} from './migrations.mjs';

const migrationLock = 'SELECT pg_advisory_xact_lock(1796161203, 1)';
const batchLock = 'SELECT pg_advisory_xact_lock(1796161203, 2)';
const roomQuota = /^INSERT INTO thodi_company\.rooms\s*\([^)]*\)\s*SELECT\b/i;
const readyByPool = new WeakMap();
const tables = 'rooms|match_queue|match_pairs|match_blocks|match_reports|metrics_receipts|metrics_daily_totals';
const tableUse = new RegExp(`\\b(FROM|JOIN|UPDATE|INTO)\\s+(${tables})\\b`,'gi');

async function transaction(pool, fn) {
 const client=await pool.connect();
 let broken=false;
 try {
   await client.query('BEGIN');
   const result=await fn(client);
   await client.query('COMMIT');
   return result;
 } catch (error) {
   try { await client.query('ROLLBACK'); } catch { broken=true; }
   throw error;
 } finally { client.release(broken); }
}

export function initializePostgres(pool) {
 if (!readyByPool.has(pool)) {
   const work=transaction(pool, async client=>{
     await client.query(migrationLock);
     await client.query(`CREATE SCHEMA IF NOT EXISTS ${schema}`);
     await client.query(`CREATE TABLE IF NOT EXISTS ${schema}.schema_migrations (version INTEGER PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
     const saved=await client.query(`SELECT version FROM ${schema}.schema_migrations`);
     const versions=new Set(saved.rows.map(r=>r.version));
     for (const m of migrations) {
       if (versions.has(m.version)) continue;
       await client.query(m.sql);
       await client.query(`INSERT INTO ${schema}.schema_migrations (version) VALUES ($1)`,[m.version]);
     }
   }).catch(error=>{readyByPool.delete(pool);throw error;});
   readyByPool.set(pool,work);
 }
 return readyByPool.get(pool);
}

// These queries come from fixed application code, never from request data.
// Only D1 SQL forms used by this Worker are accepted as compatibility targets.
export function translateD1Sql(sql) {
 const trimmed=sql.trim().replace(/;$/, '');
 const ignore=/^INSERT\s+OR\s+IGNORE\s+INTO\b/i.test(trimmed);
 let count=0;
 const text=trimmed
   .replace(/^INSERT\s+OR\s+IGNORE\s+INTO\b/i,'INSERT INTO')
   .replace(/date\('now',\s*'-90 days'\)/gi, "to_char((now() AT TIME ZONE 'UTC') - INTERVAL '90 days', 'YYYY-MM-DD')")
   .replace(tableUse,(_,op,table)=>op+' '+schema+'.'+table.toLowerCase())
   .replace(/'(?:''|[^'])*'|"(?:""|[^"])*"|\?/g,token=>token==='?'?'$'+(++count):token)
   +(ignore?' ON CONFLICT DO NOTHING':'');
 return {text,count};
}

const numeric = new Set(['expires_at','started','created','activated_at','activations','revision']);
function normalize(row) {
 if (!row) return null;
 return Object.fromEntries(Object.entries(row).map(([key,value])=>{
   if (!numeric.has(key) || typeof value!=='string' || !/^-?\d+$/.test(value)) return [key,value];
   const n=Number(value);
   if (!Number.isSafeInteger(n)) throw Error('Unexpected out-of-range database value.');
   return [key,n];
 }));
}

export function createPostgresDb(pool) {
 const bindings=new WeakMap();
 const execute=async(client, statement)=>{
   const input=bindings.get(statement);
   if(!input || input.values.length!==input.count) throw new TypeError('Invalid bound database statement.');
   return client.query(input.text,input.values);
 };
 const format=result=>({success:true,results:result.rows.map(normalize),meta:{changes:result.rowCount??0}});
 function statement(query,values) {
   const base={
     bind(...next){return statement(query,next)},
     async run(){
       await initializePostgres(pool);
       if(roomQuota.test(query.text)){
         // Keep the count and insert atomic for a room owner, as SQLite did.
         // The lock uses a different key space than the two-key global locks.
         return transaction(pool,async client=>{
           await client.query("SELECT pg_advisory_xact_lock(hashtextextended('thodi-company:room-owner:' || $1, 0))",[values[1]]);
           return format(await execute(client,base));
         });
       }
       return format(await execute(pool,base));
     },
     async all(){await initializePostgres(pool);return format(await execute(pool,base))},
     async first(){await initializePostgres(pool);return normalize((await execute(pool,base)).rows[0])},
   };
   bindings.set(base,{...query,values});
   return base;
 }
 return {
   prepare(sql){return statement(translateD1Sql(sql),[])},
   async batch(statements){
     await initializePostgres(pool);
     return transaction(pool,async client=>{
       // D1 batches serialized writes. This Postgres transaction lock preserves
       // single allocation when concurrent arrivals search overlapping queues.
       await client.query(batchLock);
       const results=[];
       for(const query of statements)results.push(format(await execute(client,query)));
       return results;
     });
   }
 };
}
