import { registrationConsent } from '../../../web/js/shared/registration-consent.js';
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { randomBytes,randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import mysql from 'mysql2/promise';
import { resolveMysqlConfig } from '../../../src/infrastructure/mysql/client.mjs';

export async function startSfxFixture({sql=false,externalSql=false,port=0,label='run',publicHost='127.0.0.1',identityConfig={},identityOptions={}}={}){
 if(!['127.0.0.1','localhost'].includes(publicHost))throw new Error('QA public host must remain loopback.');
 if (!/^[a-z0-9-]+$/.test(label)) throw new Error('Invalid fixture label.');
 const root = fileURLToPath(new URL('../../../', import.meta.url));
 const previousCwd = process.cwd(), previousEnv = { ...process.env };
 const temp = fs.realpathSync(tmpdir());
 const directory = fs.mkdtempSync(path.join(temp, `momevia-${label}-`));
 const modules = path.join(directory, 'node_modules');
 function cleanup() {
  process.chdir(previousCwd);
  for (const key of Object.keys(process.env)) if (!(key in previousEnv)) delete process.env[key];
  Object.assign(process.env, previousEnv);
  if (path.dirname(directory) !== temp || fs.realpathSync(directory) !== directory) throw new Error('Unsafe fixture path.');
  if (fs.lstatSync(modules, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(modules);
  fs.rmSync(directory, { recursive: true, force: true, maxRetries: 3 });
 }
 const docker=(args)=>execFileSync('docker',args,{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe']}).trim();
 let container,connection,app,externalDatabase;
 try{
  for (const item of ['src', 'web', 'services']) {
   fs.cpSync(path.join(root, item), path.join(directory, item), { recursive: true, filter: p => path.basename(p) !== 'data' });
  }
  fs.copyFileSync(path.join(root, 'package.json'), path.join(directory, 'package.json'));
  fs.symlinkSync(path.join(root, 'node_modules'), modules, 'junction');
  Object.assign(process.env,{NODE_ENV:'test',MOMEVIA_DATA_DIR:path.join(directory,'data'),IDENTITY_STORAGE:sql?'mysql':'json',GIFTS_STORAGE:sql?'mysql':'json',SUPPORT_STORAGE:sql?'mysql':'json',DESIGNS_STORAGE:sql?'mysql':'json',PAYMENT_ENABLED:'false',PAYMENT_LIVE_ENABLED:'false',TEST_ACCOUNT_ENABLED:'false',CANVAS_READ_ENABLED:'true',CANVAS_EDIT_ENABLED:'true',CANVAS_PUBLISH_ENABLED:'true',SFX_CREATE_ENABLED:'true'});
  if(sql&&externalSql){
   const config=resolveMysqlConfig(previousEnv);
   if(!['127.0.0.1','localhost','::1'].includes(config.host))throw new Error('External QA only permits an existing local MySQL server.');
   connection=await mysql.createConnection({...config,multipleStatements:true,dateStrings:true,timezone:'Z'});
   const database='momevia_canvas_qa_music_'+randomBytes(6).toString('hex');
   await connection.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
   externalDatabase = database;
   await connection.changeUser({database:externalDatabase});
   for(const name of fs.readdirSync(path.join(root,'database/migrations')).filter(n=>n.endsWith('.sql')).sort())await connection.query(fs.readFileSync(path.join(root,'database/migrations',name),'utf8'));
   Object.assign(process.env,{MYSQL_DATABASE:externalDatabase});
  }else if(sql){
   const password = randomBytes(24).toString('hex');
   const id = docker(['run', '-d', '--rm', '--label', 'momevia.qa=canvas-sfx', '-p', '127.0.0.1::3306',
    '-e', 'MYSQL_ROOT_PASSWORD=' + password, 'mysql:8.4']);
   if (!/^[a-f0-9]{64}$/.test(id)) throw new Error('Missing test container ID.');
   container = id;
   const mysqlPort=Number(docker(['port',container,'3306/tcp']).split(':').at(-1));
   for(let i=0;i<60;i++){try{connection=await mysql.createConnection({host:'127.0.0.1',port:mysqlPort,user:'root',password,multipleStatements:true,dateStrings:true,timezone:'Z'});break;}catch{await new Promise(r=>setTimeout(r,1000));}}
   if(!connection)throw new Error('Isolated MySQL startup failed');
   const database='momevia_canvas_qa_sfx_'+randomBytes(5).toString('hex');await connection.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);await connection.changeUser({database});
   for(const name of fs.readdirSync(path.join(root,'database/migrations')).filter(n=>n.endsWith('.sql')).sort())await connection.query(fs.readFileSync(path.join(root,'database/migrations',name),'utf8'));
   Object.assign(process.env,{MYSQL_HOST:'127.0.0.1',MYSQL_PORT:String(mysqlPort),MYSQL_DATABASE:database,MYSQL_USER:'root',MYSQL_PASSWORD:password});
  }
  process.chdir(directory);
  const {createHttpApp}=await import(pathToFileURL(path.join(directory,'src/server/app.mjs')));
  const config={baseUrl:'http://127.0.0.1',jwtSecret:randomBytes(32).toString('hex'),internalKey:randomBytes(32).toString('hex'),demoEnabled:false,adminCode:'',giftTtlDays:365,testAccount:null,googleId:'',googleSecret:'',zaloId:'',zaloSecret:'',...identityConfig};
  async function listen(nextPort) {
    app = await createHttpApp(config, identityOptions);
    await new Promise((resolve, reject) => { app.server.once('error', reject); app.server.listen(nextPort, '127.0.0.1', resolve); });
  }
  await listen(port);
  // localhost separates browser QA cookies from the persistent 127.0.0.1 demo.
  const base=`http://${publicHost}:${app.server.address().port}`;config.baseUrl=base;
  async function request(route,{cookie,body,bytes,method,headers={}}={}){
   const res=await fetch(base+'/api'+route,{method:method||(body||bytes?'POST':'GET'),headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{}),...headers},body:bytes||(body?JSON.stringify(body):undefined)});
   const dataBytes=Buffer.from(await res.arrayBuffer());let data;try{data=JSON.parse(dataBytes);}catch{/* media */}return {status:res.status,data,bytes:dataBytes,headers:res.headers};
  }
  async function register(name){const email=`${randomUUID()}@example.test`,password='SfxLocalFixture2026',r=await request('/auth/register',{body:{name,email,password,consent: registrationConsent(true, true), confirmPassword:password}});if(r.status!==201)throw new Error(JSON.stringify(r.data));return {user:r.data.user,cookie:r.headers.get('set-cookie').split(';')[0],email,password};}
  return {get app(){return app;},base,directory,request,register,connection,container,
    async restart(configPatch = {}) {
      const { port: boundPort } = app.server.address();
      await closeApp();
      Object.assign(config, configPatch);
      await listen(boundPort);
    },
    close: dispose,
  };
 } catch (error) {
  try { await dispose(); }
  catch (cleanupError) { throw new AggregateError([error, cleanupError], 'Fixture setup and cleanup failed.'); }
  throw error;
 }

 async function closeApp() {
  if (!app) return;
  if (app.server.listening) await new Promise(resolve => app.server.close(resolve));
  await app.close();
  app = null;
 }

 async function dispose() {
  // Finish every cleanup step even if a previous one failed.
  const errors = [];
  const steps = [
   closeApp,
   async () => {
    if (externalDatabase && /^momevia_canvas_qa_music_[a-f0-9]{12}$/.test(externalDatabase)) {
     await connection.query('DROP DATABASE `' + externalDatabase + '`');
     externalDatabase = null;
    }
   },
   () => connection?.end(),
   () => container && docker(['stop', container]),
   cleanup,
  ];
  for (const step of steps) {
   try { await step(); } catch (error) { errors.push(error); }
  }
  if (errors.length) throw new AggregateError(errors, 'Fixture cleanup failed.');
 }
}
