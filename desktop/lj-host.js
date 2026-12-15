(function(){
if(!(window.chrome&&chrome.webview))return;
var SEP='\u0001',pend={},seq=0;
chrome.webview.addEventListener('message',function(ev){if(String(ev.data).indexOf('\u0002update')===0){var v=String(ev.data).split(SEP)[1]||'';window.ljUpdateReady&&window.ljUpdateReady(v);window.__ljUpd=v;return}var p=String(ev.data).split(SEP),r=pend[p[0]];if(!r)return;delete pend[p[0]];p[1]==='1'?r.res(p[2]||''):r.rej(new Error(p[2]||'خطأ'))});
function call(op){var a=[].slice.call(arguments,1);return new Promise(function(res,rej){var id=String(++seq);pend[id]={res:res,rej:rej};chrome.webview.postMessage([id,op].concat(a).join(SEP))})}
function toB64(u){var s='',C=0x8000;for(var i=0;i<u.length;i+=C)s+=String.fromCharCode.apply(null,u.subarray(i,i+C));return btoa(s)}
function fromB64(b){var s=atob(b),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u}
var SCHEMA="CREATE TABLE IF NOT EXISTS accounts(code INTEGER PRIMARY KEY,name TEXT NOT NULL,type TEXT NOT NULL,od REAL DEFAULT 0,oc REAL DEFAULT 0);"+
"CREATE TABLE IF NOT EXISTS entries(no INTEGER PRIMARY KEY,date TEXT,doc TEXT,memo TEXT,src TEXT,ts INTEGER,att TEXT);"+
"CREATE TABLE IF NOT EXISTS lines(id INTEGER PRIMARY KEY AUTOINCREMENT,entry_no INTEGER NOT NULL REFERENCES entries(no) ON DELETE CASCADE,line_no INTEGER,account INTEGER REFERENCES accounts(code),dr REAL DEFAULT 0,cr REAL DEFAULT 0,memo TEXT,date TEXT);"+
"CREATE INDEX IF NOT EXISTS ix_lines_acc ON lines(account,date);CREATE INDEX IF NOT EXISTS ix_lines_entry ON lines(entry_no);"+
"CREATE TABLE IF NOT EXISTS registers(kind TEXT PRIMARY KEY,json TEXT NOT NULL,updated INTEGER);"+
"CREATE VIEW IF NOT EXISTS trial_balance AS SELECT a.code,a.name,a.type,a.od+IFNULL(SUM(l.dr),0) AS debit,a.oc+IFNULL(SUM(l.cr),0) AS credit,a.od-a.oc+IFNULL(SUM(l.dr),0)-IFNULL(SUM(l.cr),0) AS balance FROM accounts a LEFT JOIN lines l ON l.account=a.code GROUP BY a.code;"+
"CREATE VIEW IF NOT EXISTS journal AS SELECT e.no,l.date,e.doc,l.memo,a.name AS account,l.dr,l.cr FROM lines l JOIN entries e ON e.no=l.entry_no LEFT JOIN accounts a ON a.code=l.account ORDER BY l.date,e.no,l.line_no;";
var SQL,db,dbPath='',ready=null,wq=Promise.resolve();
function run(q,p){db.run(q,p)}
function rows(q,p){var st=db.prepare(q);if(p)st.bind(p);var o=[];while(st.step())o.push(st.getAsObject());st.free();return o}
function putEntry(e){run('DELETE FROM lines WHERE entry_no=?',[e.no]);run('INSERT OR REPLACE INTO entries(no,date,doc,memo,src,ts,att,ref,old_no) VALUES(?,?,?,?,?,?,?,?,?)',[e.no,e.date||'',e.doc||'',e.memo||'',e.src||'',e.ts||0,e.att&&e.att.length?JSON.stringify(e.att):null,e.ref||null,e.oldNo==null?null:e.oldNo]);
 (e.lines||[]).forEach(function(l,i){run('INSERT INTO lines(entry_no,line_no,account,dr,cr,memo,date) VALUES(?,?,?,?,?,?,?)',[e.no,i,l.a,l.dr||0,l.cr||0,l.m||'',l.d||e.date||''])})}
function putReg(k,r){run('INSERT OR REPLACE INTO registers(kind,json,updated) VALUES(?,?,?)',[k,JSON.stringify(r),Date.now()])}
function putAccounts(r){run('DELETE FROM accounts');r.forEach(function(a){run('INSERT INTO accounts(code,name,type,od,oc,old) VALUES(?,?,?,?,?,?)',[a.code,a.name,a.type,a.od||0,a.oc||0,a.old==null?null:a.old])})}
function seed(d){run('BEGIN');putAccounts(d.accounts);d.entries.forEach(putEntry);['assets','prepaid','shifts','employees','payroll','inventory'].forEach(function(k){putReg(k,d[k]||[])});putReg('settings',[d.settings||{}]);run('COMMIT')}
function flush(){var data=toB64(db.export());wq=wq.then(function(){return call('write',data)});return wq}
async function open(){SQL=await initSqlJs({locateFile:function(f){return f}});dbPath=await call('path');var b=await call('read');
 if(b){db=new SQL.Database(fromB64(b));db.exec(SCHEMA);mig()}else{db=new SQL.Database();db.exec(SCHEMA);seed(await (await fetch('seed.json')).json());await flush()}
 mig();db.exec('PRAGMA foreign_keys=ON');try{await call('backup')}catch(e){}}
function mig(){['ALTER TABLE entries ADD COLUMN att TEXT','ALTER TABLE entries ADD COLUMN ref TEXT','ALTER TABLE entries ADD COLUMN old_no INTEGER','ALTER TABLE accounts ADD COLUMN old INTEGER'].forEach(function(q){try{db.exec(q)}catch(e){}})}
function R(){return ready||(ready=open())}
function loadAll(){var acc=rows('SELECT code,name,type,od,oc,old FROM accounts ORDER BY code').map(function(a){if(a.old==null)delete a.old;return a}),ents=new Map();
 rows('SELECT * FROM entries').forEach(function(e){var o={no:e.no,date:e.date,doc:e.doc,memo:e.memo,src:e.src,ts:e.ts,att:e.att?JSON.parse(e.att):[],lines:[]};if(e.ref)o.ref=e.ref;if(e.old_no!=null)o.oldNo=e.old_no;ents.set(e.no,o)});
 rows('SELECT entry_no,account,dr,cr,memo,date FROM lines ORDER BY entry_no,line_no').forEach(function(l){var e=ents.get(l.entry_no);if(e)e.lines.push({a:l.account,dr:l.dr,cr:l.cr,m:l.memo,d:l.date})});
 var cfg={};rows('SELECT kind,json FROM registers').forEach(function(r){cfg[r.kind]=JSON.parse(r.json)});return {accounts:acc,entries:Array.from(ents.values()),cfg:cfg,dbPath:dbPath}}
window.lj={
 loadAll:async function(){await R();return loadAll()},
 saveEntry:async function(e){await R();run('BEGIN');try{putEntry(e);run('COMMIT')}catch(x){try{run('ROLLBACK')}catch(_){}throw x}await flush();return true},
 deleteEntry:async function(no){await R();run('DELETE FROM lines WHERE entry_no=?',[no]);run('DELETE FROM entries WHERE no=?',[no]);await flush();return true},
 replaceAll:async function(d){await R();db.exec('PRAGMA foreign_keys=OFF');try{run('BEGIN');run('DELETE FROM lines');run('DELETE FROM entries');putAccounts(d.accounts);d.entries.forEach(putEntry);Object.keys(d.regs||{}).forEach(function(k){putReg(k,d.regs[k])});run('COMMIT')}catch(e){try{run('ROLLBACK')}catch(_){}db.exec('PRAGMA foreign_keys=ON');throw e}db.exec('PRAGMA foreign_keys=ON');await flush();return true},
 saveCfg:async function(k,r){await R();run('BEGIN');try{k==='accounts'?putAccounts(r):putReg(k,r);run('COMMIT')}catch(x){try{run('ROLLBACK')}catch(_){}throw x}await flush();return true},
 saveAs:async function(n,bytes){return (await call('saveAs',n,toB64(new Uint8Array(bytes))))==='1'},
 openFolder:function(){return call('openFolder')},
 attSave:function(n,b64){return call('attSave',n,b64)},
 backupInfo:async function(){var p=(await call('backupInfo')).split('|');return {last:p[0],dir:p[1],mirror:p[2]||''}},
 pickMirror:async function(){return (await call('pickMirror'))==='1'},
 clearMirror:function(){return call('clearMirror')},
 openBackups:function(){return call('openBackups')},
 backupTick:async function(){await wq;return call('backup')},
 attOpen:function(f){return call('attOpen',f)},
 dbBytes:async function(){await R();await wq;return db.export()},
 applyUpdate:async function(){await wq;return call('applyUpdate')},
 version:async function(){return call('version')},
 checkUpdate:async function(){return call('checkUpdate')},
 backupNow:async function(){await wq;return (await call('backupNow'))==='1'},
 restoreDb:async function(){await R();var b=await call('pickRestore');if(!b)return false;var t=new SQL.Database(fromB64(b));
  try{t.exec('SELECT count(*) FROM entries; SELECT count(*) FROM accounts')}catch(e){t.close();throw new Error('الملف ليس قاعدة بيانات البرنامج')}
  await wq;await call('preRestore');db.close();db=t;db.exec(SCHEMA);mig();await flush();return true}
};
})();
