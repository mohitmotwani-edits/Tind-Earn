import 'dotenv/config';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync,readFileSync,mkdirSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
const url=process.env.DATABASE_URL||'file:./dev.db';
if(!url.startsWith('file:'))throw new Error('This migration runner is for local SQLite only.');
const filename=path.resolve('prisma',url.slice(5));mkdirSync(path.dirname(filename),{recursive:true});
const db=new DatabaseSync(filename);db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS _tindearn_migrations (name TEXT PRIMARY KEY, checksum TEXT NOT NULL, appliedAt TEXT NOT NULL);');
try {for(const name of readdirSync('prisma/migrations').filter(n=>/^\d/.test(n)).sort()){
  const sql=readFileSync(path.join('prisma/migrations',name,'migration.sql'),'utf8'),checksum=createHash('sha256').update(sql).digest('hex');
  const applied=db.prepare('SELECT checksum FROM _tindearn_migrations WHERE name=?').get(name);
  if(applied){if(applied.checksum!==checksum)throw new Error('Applied migration was modified: '+name);continue;}
  db.exec('BEGIN IMMEDIATE');try{db.exec(sql);db.prepare('INSERT INTO _tindearn_migrations VALUES (?,?,?)').run(name,checksum,new Date().toISOString());db.exec('COMMIT');console.log('Applied migration '+name);}catch(e){db.exec('ROLLBACK');throw e;}
}}finally{db.close();}
