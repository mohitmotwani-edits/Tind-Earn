// Maintainer utility: produces the initial SQLite DDL from this repository's Prisma schema.
// Existing applied migration checksums must never be changed.
import { readFileSync,writeFileSync,mkdirSync,existsSync } from 'node:fs';
const target='prisma/migrations/202612070001_initial/migration.sql';
if(existsSync(target))throw new Error('Baseline already exists; add a new migration instead.');
const schema=readFileSync('prisma/schema.prisma','utf8');
const models=[...schema.matchAll(/model (\w+) \{([\s\S]*?)\n\}/g)].map(m=>({name:m[1],lines:m[2].split('\n').map(l=>l.trim()).filter(Boolean)}));
const enums=Object.fromEntries([...schema.matchAll(/enum (\w+) \{([\s\S]*?)\n\}/g)].map(m=>[m[1],m[2].trim().split(/\s+/)]));
const types={String:'TEXT',Int:'INTEGER',Float:'REAL',Boolean:'BOOLEAN',DateTime:'DATETIME',Json:'JSONB',Bytes:'BLOB'};
const indexes=[];let sql='-- Initial TindEarn schema. Money is integer paise; timestamps are ISO 8601 UTC.\n';
const quote=s=>'"'+s+'"';
const fields=s=>s.split(',').map(s=>quote(s.trim())).join(', ');
for(const model of models){
  const defs=[];
  for(const line of model.lines){
    if(line.startsWith('@@')){const match=line.match(/^@@(id|unique|index)\(\[([^\]]+)\]/);if(!match)continue;const [,kind,cols]=match;if(kind==='id')defs.push('PRIMARY KEY ('+fields(cols)+')');else indexes.push(`CREATE ${kind==='unique'?'UNIQUE ':''}INDEX "${model.name}_${cols.replaceAll(',','').replaceAll(' ','_')}_${kind}" ON "${model.name}" (${fields(cols)});`);continue;}
    const m=line.match(/^(\w+) (\w+)(\?|\[\])?(.*)$/);if(!m)throw new Error(line);const [,name,type,optional,attrs]=m;
    if(types[type]||enums[type]){
      let def=quote(name)+' '+(types[type]||'TEXT')+(optional==='?'?'':' NOT NULL')+(attrs.includes('@id')?' PRIMARY KEY':'');
      const d=attrs.match(/@default\(("(?:\\.|[^"\\])*"|[-\d.]+|true|false|\w+)(?:\(\))?\)/)?.[1];
      if(d&&d!=='cuid'&&d!=='uuid'){
        const value=d==='now'?"(strftime('%Y-%m-%dT%H:%M:%fZ','now'))":d==='true'?'1':d==='false'?'0':d.startsWith('"')?"'"+JSON.parse(d).replaceAll("'","''")+"'":enums[type]?"'"+d+"'":d;
        def+=' DEFAULT '+value;
      }
      if(enums[type])def+=' CHECK ('+quote(name)+' IN ('+enums[type].map(v=>"'"+v+"'").join(',')+'))';
      defs.push(def);
      if(attrs.includes('@unique'))indexes.push(`CREATE UNIQUE INDEX "${model.name}_${name}_unique" ON "${model.name}" (${quote(name)});`);
    } else if(attrs.includes('@relation')){
      const from=attrs.match(/fields:\[([^\]]+)\]/)?.[1],to=attrs.match(/references:\[([^\]]+)\]/)?.[1],onDelete=attrs.match(/onDelete:(\w+)/)?.[1]||'Restrict';
      if(from){defs.push(`FOREIGN KEY (${fields(from)}) REFERENCES "${type}" (${fields(to)}) ON DELETE ${onDelete.toUpperCase()} ON UPDATE CASCADE`);indexes.push(`CREATE INDEX IF NOT EXISTS "${model.name}_${from}_fk" ON "${model.name}" (${fields(from)});`);}
    }
  }
  const checks={Wallet:['"balancePaise" >= 0'],Shift:['"baseRatePaise" > 0','"ratePaise" > 0','"capacity" > 0','"acceptedCount" >= 0 AND "acceptedCount" <= "capacity"','"endsAt" > "startsAt"'],Withdrawal:['"amountPaise" > 0'],Rating:['"score" BETWEEN 1 AND 5'],ShiftSession:['"demoSeconds" >= 0','"approvedSeconds" IS NULL OR "approvedSeconds" >= 0'],AcademicSchedule:['"day" BETWEEN 0 AND 6','"startMinute" BETWEEN 0 AND 1439','"endMinute" BETWEEN 0 AND 1439'],AvailabilityBlock:['"day" BETWEEN 0 AND 6','"startMinute" BETWEEN 0 AND 1439','"endMinute" BETWEEN 0 AND 1439'],PlatformSettings:['"commissionBps" BETWEEN 0 AND 3000']};
  for(const check of checks[model.name]||[])defs.push('CHECK ('+check+')');
  sql+='\nCREATE TABLE "'+model.name+'" (\n  '+defs.join(',\n  ')+'\n);\n';
}
sql+='\n'+indexes.join('\n')+'\n';
sql+=`\n-- Financial history is append-only. Maintenance reset is a local CLI operation.\nCREATE TRIGGER ledger_no_update BEFORE UPDATE ON LedgerTransaction BEGIN SELECT RAISE(ABORT, 'Ledger history is immutable'); END;\nCREATE TRIGGER ledger_no_delete BEFORE DELETE ON LedgerTransaction BEGIN SELECT RAISE(ABORT, 'Ledger history is immutable'); END;\n`;
mkdirSync('prisma/migrations/202612070001_initial',{recursive:true});writeFileSync(target,sql);console.log('Created '+target);
