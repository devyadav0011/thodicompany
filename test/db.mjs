import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
export function testDB(){
 const db=new DatabaseSync(':memory:');
 for(const f of readdirSync(new URL('../drizzle/',import.meta.url)).filter(x=>x.endsWith('.sql')).sort())db.exec(readFileSync(new URL('../drizzle/'+f,import.meta.url),'utf8'));
 return {async batch(stmts){db.exec('BEGIN');try{const out=stmts.map(s=>s.sync());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}},prepare(sql){return {bind(...args){return {
    async run(){return this.sync()},sync(){const {changes}=db.prepare(sql).run(...args);return {meta:{changes:Number(changes)}};},
    async first(){return db.prepare(sql).get(...args)??null;},
 };}};}};
}
