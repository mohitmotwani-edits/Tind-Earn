import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import type { SqlDriverAdapterFactory } from '@prisma/client/runtime/client';
type Adapter=Awaited<ReturnType<SqlDriverAdapterFactory['connect']>>;
type Query=Parameters<Adapter['queryRaw']>[0];
class DriverAdapterError extends Error {
  constructor(public cause: {kind:string;constraint?:{fields:string[]};originalCode?:string;originalMessage?:string}){super(cause.originalMessage||cause.kind);this.name='DriverAdapterError';}
}
function translateError(error:unknown):never {
  const message=error instanceof Error?error.message:'SQLite operation failed';
  if(message.includes('UNIQUE constraint failed'))throw new DriverAdapterError({kind:'UniqueConstraintViolation',constraint:{fields:message.split(':').slice(1).join(':').split(',').map(v=>v.trim().split('.').pop()!)}});
  if(message.includes('FOREIGN KEY constraint failed'))throw new DriverAdapterError({kind:'ForeignKeyConstraintViolation',constraint:{fields:[]}});
  throw error;
}
/** Prisma driver adapter using Node 22.13+ SQLite. A connection mutex isolates awaited interactive transactions. */
export class NodeSqliteAdapter implements SqlDriverAdapterFactory {
  readonly provider='sqlite' as const;
  readonly adapterName='tindearn-node-sqlite';
  constructor(private filename:string){}
  async connect():Promise<Adapter> {
    const connection=new DatabaseSync(this.filename);
    connection.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
    let tail=Promise.resolve();
    const acquire=async()=>{let release!:()=>void;const next=new Promise<void>(resolve=>{release=resolve;});const previous=tail;tail=next;await previous;return release;};
    const args=(q:Query)=>q.args.map((value):SQLInputValue=>value instanceof Date?value.toISOString():typeof value==='boolean'?Number(value):value as SQLInputValue);
    const directQuery=async(q:Query)=>{
      try {
        const stmt=connection.prepare(q.sql),columns=stmt.columns();
        const records=stmt.all(...args(q));
        const columnNames=columns.map(c=>c.name);
        const columnTypes=columns.map((c,index)=>{const type=(c.type||'').toUpperCase();if(type.includes('BOOL'))return 5;if(type.includes('DATETIME')||type.includes('TIMESTAMP'))return 10;if(type==='JSONB'||type==='JSON')return 11;if(type.includes('INT'))return 0;if(type.includes('REAL')||type.includes('FLOAT')||type.includes('DOUBLE'))return 3;if(type.includes('BLOB'))return 13;const sample=records.find(r=>r[c.name]!=null)?.[columnNames[index]];return typeof sample==='number'?Number.isInteger(sample)?0:3:sample instanceof Uint8Array?13:7;});
        const rows=records.map(r=>columnNames.map((name,i)=>{const v=r[name];if(v==null)return null;if(columnTypes[i]===5)return Boolean(v);if(typeof v==='bigint')return v.toString();return v;}));
        return {columnNames,columnTypes,rows};
      }catch(error){return translateError(error);}
    };
    const directExecute=async(q:Query)=>{try{return Number(connection.prepare(q.sql).run(...args(q)).changes);}catch(error){return translateError(error);}};
    const exclusive=async<T>(fn:()=>Promise<T>)=>{const release=await acquire();try{return await fn();}finally{release();}};
    return {
      provider:'sqlite',adapterName:this.adapterName,
      queryRaw:q=>exclusive(()=>directQuery(q)),executeRaw:q=>exclusive(()=>directExecute(q)),
      executeScript:script=>exclusive(async()=>{connection.exec(script);}),
      getConnectionInfo:()=>({supportsRelationJoins:false,maxBindValues:999}),
      startTransaction:async()=>{
        const release=await acquire();try{connection.exec('BEGIN IMMEDIATE');}catch(error){release();throw error;}
        let finished=false;
        const finish=async(sql:string)=>{if(finished)return;try{connection.exec(sql);}finally{finished=true;release();}};
        return {provider:'sqlite',adapterName:this.adapterName,options:{usePhantomQuery:true},queryRaw:directQuery,executeRaw:directExecute,commit:()=>finish('COMMIT'),rollback:()=>finish('ROLLBACK')};
      },
      dispose:()=>exclusive(async()=>{connection.close();}),
    };
  }
}
