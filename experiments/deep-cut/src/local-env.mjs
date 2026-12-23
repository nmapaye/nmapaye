/**
 * Local preview adapter (Node 24 built-in SQLite, no network or installs).
 * createLocalEnv({dbPath=':memory:', ai, enableAi=false, clock}) ->
 * {DB, AI, AI_ENABLED, __clock}. Call env.DB.close() when done.
 * DB is API-compatible for the methods used by this Worker. No claim of full D1 emulation.
 */
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
const migration = readFileSync(new URL('../migrations/0001_init.sql',import.meta.url),'utf8');
export function createLocalEnv({dbPath=':memory:',ai,enableAi=false,clock}={}) {
  const db=new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys=ON;');
  db.exec(migration);
  return {AI:ai,AI_ENABLED:enableAi?'true':'false',__clock:clock,DB:{
    prepare(sql){
      const prepared=db.prepare(sql);
      const bound=(args)=>({
        bind(...values){return bound(values);},
        async first(column){const row=prepared.get(...args);return row==null?null:(column?row[column]:row);},
        async all(){return {results:prepared.all(...args),success:true};},
        async run(){const result=prepared.run(...args);return {success:true,meta:{changes:Number(result.changes)}};}
      });
      return bound([]);
    },
    close(){db.close();}
  }};
}
