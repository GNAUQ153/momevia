import {socialDefaults} from '../src/sources/providers.mjs';
// Mô phỏng chỉ chạy khi được gọi. Không nạp cấu hình hoặc cơ sở dữ liệu thật.
async function demo(args = []) {
  const { createInterface } = await import('node:readline/promises');
  const { readFileSync, readdirSync } = await import('node:fs');
  const { default: assert } = await import('node:assert/strict');
  const { DatabaseSync } = await import('node:sqlite');
  const { Socket } = await import('node:net');
  let attempts = 0;
  globalThis.fetch = Socket.prototype.connect = () => {
    attempts++;
    throw Error('Mô phỏng không cho phép kết nối mạng.');
  };
  const { default: worker, pump } = await import('../src/worker.mjs');
  const sql = new DatabaseSync(':memory:');
  for (const name of readdirSync('migrations').filter(n => n.endsWith('.sql')).sort()) {
    sql.exec(readFileSync('migrations/' + name, 'utf8'));
  }
  const changes = sql.prepare('SELECT total_changes() AS n');
  function prepare(query, args = []) {
    const statement = sql.prepare(query);
    function run() {
      const before = changes.get().n;
      const results = statement.all(...args);
      return { results, success: true, meta: { changes: changes.get().n - before } };
    }
    return {
      bind: (...values) => prepare(query, values), run, all: run,
      first(column) {
        const row = run().results[0];
        return (column ? row?.[column] : row) ?? null;
      },
    };
  }
  const db = { prepare, batch(statements) {
    sql.exec('BEGIN');
    try {
      const results = statements.map(s => s.run());
      sql.exec('COMMIT');
      return results;
    } catch (error) { sql.exec('ROLLBACK'); throw error; }
  }};
  let sequence = 0;
  const time = { now: Date.parse('2026-12-26T00:00:00Z') };
  const env = { BOT_DB: db, BOT_ID: '800001', BOT_USERNAME: 'fixture_bot', BOT_ROUTE: '/internal/hook',
    TRUSTED_ADMINS: '1', DELIVERY: 'mock', BOT_SECRET: crypto.randomUUID(), CLOCK: () => time.now };
  const box = (env.MAILBOX = []);
  env.RSS_FIXTURE = readFileSync('fixtures/rss.xml', 'utf8');
  let buttons = [];
  function display(messages) {
    buttons = [];
    for (const m of messages) {
      console.log('\n' + m.text);
      buttons.push(...(m.reply_markup?.inline_keyboard.flat() ?? []));
    }
    if (buttons.length) console.log(buttons.map((b, i) => '[' + (i + 1) + '] ' + b.text).join('  '));
  }
  async function input(text, cb = false) {
    const before = box.length;
    const id = ++sequence, tasks = [];
    const from = { id: 1 }, bot = { id: Number(env.BOT_ID), is_bot: true };
    const message = { chat: { id: -10, type: 'supergroup' }, from: cb ? bot : from, text, reply_to_message: { from: bot } };
    const payload = cb ? { callback_query: { id: 'Q' + id, from, message, data: text } } : { message };
    const request = new Request('https://test.example' + env.BOT_ROUTE, {
      method: 'POST', body: JSON.stringify({ update_id: id, ...payload }),
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': env.BOT_SECRET },
    });
    const res = await worker.fetch(request, env, { waitUntil: task => tasks.push(task) });
    assert.equal(res.status, 200);
    await Promise.all(tasks.splice(0));
    assert.ok(box.length > before, 'Chưa có tin, kiểm tra hàng chờ');
    return box.slice(before);
  }
  console.log('MÔ PHỎNG · tin nhắn giả · đồng hồ 07:00 ngày 26/12/2026 tại Việt Nam · không dùng mạng');
  if (args.includes('--interactive')) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    console.log(
      'Nhập lệnh hoặc số trên nút. +60 để tăng 60 phút và chạy Cron. exit để thoát, xóa dữ liệu thử trong bộ nhớ.',
    );
    display(await input('/start'));
    for await (const raw of rl) {
      const text = raw.trim();
      if (text === 'exit') break;
      if (!text) continue;
      if (/^\+\d{1,6}$/.test(text)) {
        time.now += Number(text) * 60000;
        const n = box.length;
        await pump(env, true);
        console.log(new Date(time.now).toISOString());
        display(box.slice(n));
      } else {
        const action = buttons[Number(text) - 1]?.callback_data;
        display(await input(action ?? text, !!action));
      }
    }
    rl.close();
  } else {
    for (const text of [
      '/start',
      '/settings sources rss',
      '/settings channels tiktok',
      '/settings approval auto',
      '/settings apply',
      '/settings target here',
      '/calendar daily 08:17',
      '/calendar on',
    ])
      await input(text);
    console.log(box.at(-1).text);
    const before = box.length;
    time.now += 78 * 60000;
    await pump(env, true);
    const digest = box.slice(before);
    assert.match(digest.map((m) => m.text).join(' '), /CTA/);
    console.log('\nBản tin tới hộp giả khi Cron trễ một phút\n' + digest[0].text.slice(0, 950));
    for (const text of ['/settings sources threads', '/settings apply']) await input(text);
    const social=(await input('/setup social')).at(-1);
    assert.match(social.text,/Threads · Đã chọn.*Chưa đủ.*SOURCE_FIXTURE/);
    let msg = (
      await input('/analyze Bạn bè hẹn cà phê cuối năm | TikTok 15 giây, 2 người, không lộ mặt, 500.000 đồng')
    ).at(-1);
    assert.match(msg.text, /Threads · chưa quét/);
    const press = async (label) => {
      const data = msg.reply_markup.inline_keyboard.flat().find((b) => b.text === label).callback_data;
      msg = (await input(data, true)).at(-1);
    };
    for (const label of ['Lưu', 'Đổi kênh', 'reels', 'Sửa', 'CTA']) await press(label);
    msg = (await input('Hẹn nhau một ngày rồi gửi thiệp nhé!')).at(-1);
    await press('Phân tích sâu');
    assert.match(msg.text, /reels/);
    assert.match(msg.text, /Hẹn nhau một ngày rồi gửi thiệp nhé/);
    console.log('\nMở lại sau khi đổi kênh và sửa CTA\n' + msg.text);
    assert.equal(attempts, 0);
    console.log('PASS · Không kết nối ngoài. Dữ liệu thử chỉ nằm trong bộ nhớ.');
  }
  sql.close();
}

// JSONC của Wrangler có thể có chú thích và dấu phẩy cuối. Không thực thi mã cấu hình.
export function parseDeployment(text) {
  const plain=text.replace(/^\uFEFF/,'').replace(
    /"(?:[^"\\]|\\.)*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g,
    part=>part.startsWith('"')?part:' '
  );
  const data=JSON.parse(plain.replace(/"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])/g,part=>part===','?'':part));
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('wrangler.jsonc');
  return data;
}

const smokeConfig={compatibilityDate:'2026-09-01',compatibilityFlags:['fetch_redirect_error']};

export async function inspectFile(file) {
  const {config}=await import('../src/config.mjs');
  const vars=file.vars??{};
  // Chỉ xét biến công khai đã biết. Không truyền secret từ tệp cho bộ chạy.
  const {BOT_ID,BOT_USERNAME,BOT_ROUTE,BOT_WEBHOOK_URL,TRUSTED_ADMINS,CONFIRMED_BOT,CONFIRMED_CHATS}=vars;
  const k=config({BOT_ID,BOT_USERNAME,BOT_ROUTE,BOT_WEBHOOK_URL,TRUSTED_ADMINS,CONFIRMED_BOT,CONFIRMED_CHATS});
  const lines=[];
  if(!['src/worker.mjs','./src/worker.mjs'].includes(file.main))lines.push('Kiểm main. Điểm vào của bot là src/worker.mjs.');
  if(file.compatibility_date!==smokeConfig.compatibilityDate||
      JSON.stringify(file.compatibility_flags)!==JSON.stringify(smokeConfig.compatibilityFlags))
    lines.push('Ngày hoặc cờ tương thích khác mốc tương thích của bot. Kiểm tra trước khi triển khai.');
  const db=Array.isArray(file.d1_databases)?file.d1_databases.filter(d=>d?.binding==='BOT_DB'):[];
  const id=db[0]?.database_id;
  const valid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id??'')&&!/^0[-0]*$/.test(id);
  lines.push(db.length!==1?'Cần đúng một binding D1 tên BOT_DB.':
    valid?'Đã khai báo BOT_DB. Chưa kiểm tra đích hoặc lược đồ thật.':
    'Đã khai báo BOT_DB với mã mẫu hoặc mã không hợp lệ. Chưa có đích D1 được xác minh.');
  if(db[0]?.migrations_dir&&db[0].migrations_dir!=='migrations')
    lines.push('Kiểm tra migrations_dir của BOT_DB, lược đồ trong dự án nằm ở migrations/.');
  if(!file.workers_dev&&!file.route&&!file.routes?.length)
    lines.push('Chưa có đường công khai trong tệp. Nếu dùng tên miền riêng, kiểm tra tại Cloudflare.');
  if(!Array.isArray(file.triggers?.crons)||!file.triggers.crons.includes('* * * * *'))
    lines.push('Chưa thấy Cron mỗi phút cho lịch và hàng chờ.');
  if(!k.webhook)lines.push('Kiểm BOT_WEBHOOK_URL đầy đủ, đường nhận phải khớp BOT_ROUTE nếu có.');
  if(!/^[1-9]\d{0,15}$/.test(k.bot))lines.push('Thiếu hoặc sai BOT_ID.');
  if(!/^\w+$/.test(k.username))lines.push('Kiểm BOT_USERNAME để nhận lệnh có @.');
  if(!k.admins.length)lines.push('Thiếu TRUSTED_ADMINS để khởi tạo nhóm.');
  if(['BOT_SECRET','BOT_TOKEN','BOT_SOCIAL'].some(field=>Object.hasOwn(vars,field)))
    lines.push('Cảnh báo có trường bí mật trong vars. Chuyển sang Secrets, không chia sẻ tệp này.');
  if(vars.DELIVERY==='authorized'){
    if(!k.bot||CONFIRMED_BOT!==k.bot)lines.push('CONFIRMED_BOT phải khớp BOT_ID đã xác nhận, không dùng ID quản trị.');
    if(!k.confirmedChats.length)lines.push('Thiếu CONFIRMED_CHATS, sẽ không thể trả lời nhóm.');
    lines.push('Đã yêu cầu gửi thật. Chưa xác nhận khả năng gửi.');
  }else lines.push(vars.DELIVERY==='mock'?'Telegram mô phỏng.':
    vars.DELIVERY==='preview'||!vars.DELIVERY?'Telegram ở chế độ preview, chưa phát tin.':
    'DELIVERY không hợp lệ, bot sẽ chỉ xem trước.');
  const mock=vars.DELIVERY==='mock';
  const network=!mock&&vars.SOURCE_NETWORK==='authorized';
  const ai=!mock&&vars.AI_ACCESS==='authorized';
  lines.push(network?'Mạng nguồn đã mở, có thể gọi thật cả trong preview.':'Mạng nguồn thật đang tắt theo tệp.');
  lines.push(ai?'AI đã được cho phép ở hạ tầng. Cần kiểm riêng binding, model, giá và giới hạn nhóm.':
    'AI thật đang tắt theo tệp.');
  if(ai)lines.push((vars.AI_RSS_ACCESS??vars.SOURCE_NETWORK)==='authorized'?
    'Cho phép xét RSS đã lưu với AI.':'Chưa cho phép AI dùng RSS đã lưu.');
  if(file.env)lines.push('Có môi trường riêng. Kết quả này chỉ xét cấu hình cấp gốc.');
  return lines;
}

async function diagnoseLocal(localOnly = false){
  const {readFileSync,existsSync}=await import('node:fs');
  if(!localOnly)console.log('Kiểm tệp cục bộ · không nạp .env, không kiểm Secrets, DNS hay dịch vụ thật.');
  if(!existsSync('migrations/0001_initial.sql')){
    console.error('Thiếu lược đồ migrations/0001_initial.sql.');
    process.exitCode=1;return;
  }
  try{
    const deployment=parseDeployment(readFileSync('wrangler.jsonc','utf8'));
    for(const line of await inspectFile(deployment)){
      if(!localOnly || /Cảnh báo|có thể gọi thật|Đã yêu cầu gửi thật|AI đã được cho phép/.test(line))console.log('· '+line);
    }
  }catch{
    if(localOnly){ console.warn('Cảnh báo: chưa đọc được wrangler.jsonc. Chỉ dựng cục bộ. Kiểm tra tệp trước khi chuẩn bị Telegram.'); return; }
    console.error('Không đọc được wrangler.jsonc. Kiểm tra tệp, cú pháp JSONC và thư mục bot.');
    process.exitCode=1;
  }
}

// Chỉ dùng lại kết quả của bản cục bộ. CI và npm run check luôn chạy đầy đủ.
async function setupState(){
  const {createHash}=await import('node:crypto');
  const {existsSync,readFileSync,readdirSync,realpathSync,writeFileSync,rmSync,statSync,lstatSync}=await import('node:fs');
  const {join,relative,resolve,sep}=await import('node:path');
  const {tmpdir}=await import('node:os');
  const hash=()=>createHash('sha256');
  const root=realpathSync('.');
  const cache=join(tmpdir(),'momevia-setup-'+hash().update(root).digest('hex')+'.json');
  if(resolve(cache).startsWith(root+sep))return null;
  function inputs(){
    const digest=hash().update(JSON.stringify([process.version,process.platform,process.arch]));
    const take=file=>{
      const bytes=readFileSync(file);
      digest.update(JSON.stringify([relative(root,file),bytes.length,statSync(file).mode])).update(bytes);
    };
    for(const file of ['package.json','package-lock.json'])take(file);
    if(existsSync('wrangler.jsonc'))take('wrangler.jsonc');
    for(const folder of ['src','scripts','migrations','fixtures','node_modules']){
      const files=readdirSync(folder,{withFileTypes:true,recursive:true});
      const filesByName=new Map(files.map(f=>[join(f.parentPath,f.name),f]));
      for(const file of [...filesByName.keys()].sort()){
        const item=file.split(sep);
        if(folder==='node_modules'&&item[1]==='.cache')continue;
        const entry=filesByName.get(file);
        if(entry.isSymbolicLink()){
          const target=realpathSync(file);
          if(folder!=='node_modules'||item[1]!=='.bin'||!target.startsWith(join(root,'node_modules')+sep))
            throw Error('external dependency');
          digest.update(JSON.stringify([file,relative(root,target)]));
          continue;
        }
        if(entry.isFile())take(file);
      }
    }
    return digest.digest('hex');
  }
  const bundle=()=>hash().update(readFileSync('dist/worker.mjs')).digest('hex');
  const before=inputs();
  let saved;
  if(existsSync(cache)){
    const info=lstatSync(cache);
    if(!info.isFile()||(process.getuid&&info.uid!==process.getuid()))return null;
    try{saved=JSON.parse(readFileSync(cache,'utf8'))}catch{ /* hỏng thì kiểm lại */ }
  }
  const matches=saved?.inputs===before&&existsSync('dist/worker.mjs')&&saved.bundle===bundle();
  return {
    matches,
    invalidate(){rmSync(cache,{force:true})},
    remember(){
      if(inputs()!==before)throw Error('inputs changed');
      writeFileSync(cache,JSON.stringify({inputs:before,bundle:bundle()}),{flag:'wx',mode:0o600});
    }
  };
}

async function setup(force=false){
  const {existsSync,readFileSync}=await import('node:fs');
  const {spawnSync}=await import('node:child_process');
  const [major,minor]=process.versions.node.split('.').map(Number);
  if(major<24||major===24&&minor<14){
    console.error('Cần Node.js 24.14 trở lên. Kiểm tra bằng node --version.');
    process.exitCode=1;return;
  }
  await diagnoseLocal(true);
  if(process.exitCode)return;
  const npm=process.env.npm_execpath;
  if(!npm||!existsSync(npm)){console.error('Chạy npm run setup trong thư mục bot.');process.exitCode=1;return;}
  const run=(...args)=>spawnSync(process.execPath,[npm,...args],{
    stdio:'inherit',env:{...process.env,npm_config_offline:'true',npm_config_update_notifier:'false'}
  }).status===0;
  if(!existsSync('node_modules')){
    console.log('Chưa có gói. Đang cài từ bộ nhớ đệm npm, không dùng mạng.');
    if(!run('ci','--offline','--ignore-scripts','--no-audit','--no-fund')){
      console.error('Cài ngoại tuyến chưa xong. Kiểm tra package-lock.json và bộ nhớ đệm npm.');
      process.exitCode=1;return;
    }
  }
  const pkg=JSON.parse(readFileSync('package.json','utf8'));
  for(const [name,version] of Object.entries({...pkg.dependencies,...pkg.devDependencies})){
    const manifest='node_modules/'+name+'/package.json';
    let installed;
    try{installed=JSON.parse(readFileSync(manifest,'utf8')).version}catch{ /* thiếu hoặc hỏng */ }
    if(installed!==version){
      console.warn('Cần '+name+' '+version+'. Giữ nguyên gói hiện có. Kiểm tra bằng npm ls '+name+'.');
      if(name==='esbuild'&&!force&&process.env.CI===undefined){
        try{await import('../src/worker.mjs');console.warn('Chưa dựng Worker. Có thể dùng npm run local từ mã nguồn.');return;}
        catch{console.error('Không thể nạp mã nguồn bot. Kiểm tra các gói đã cài.');}
      }
      process.exitCode=1;return;
    }
  }
  let state;
  if(process.env.CI===undefined){
    try{
      state=await setupState();
      if(state?.matches&&!force){
        console.log('Dùng lại kết quả cục bộ đã đạt. Mã, gói, cấu hình và bản dựng không đổi.');
        console.log('Mở npm run local để dùng thử. Chưa kiểm Telegram, nguồn hoặc bản tin thật.');
        return;
      }
      state?.invalidate();
    }catch{
      state=null;
      console.log('Không dùng được kết quả cũ. Sẽ kiểm lại cục bộ.');
    }
  }
  if(!run('run','build')){
    console.error('Chưa dựng được Worker. Kiểm tra esbuild và lỗi phía trên.');
    process.exitCode=1;return;
  }
  try{state?.remember()}catch{console.log('Không lưu dấu kiểm. Lần sau sẽ chạy lại.')}
  console.log('Đã dựng Worker cục bộ. Chạy npm run local khi cần thử. Chưa kiểm Telegram, nguồn hoặc bản tin thật.');
}

// Chỉ lấy các trường công khai của bot. Không nhận token hoặc Secret qua trình thiết lập.
export async function prepareProfile({identity,admin,chat,url,confirmed=false}){
  const {config}=await import('../src/config.mjs');
  const id=String(identity?.id??''),username=identity?.username;
  if(identity?.is_bot!==true||!/^[1-9]\d{0,15}$/.test(id)||!Number.isSafeInteger(Number(id))||
      typeof username!=='string'||!/^\w+$/.test(username))throw Error('getMe');
  if(!/^[1-9]\d{0,15}$/.test(admin)||!Number.isSafeInteger(Number(admin)))throw Error('TRUSTED_ADMINS');
  if(!/^-[1-9]\d{0,15}$/.test(chat)||!Number.isSafeInteger(Number(chat)))throw Error('CONFIRMED_CHATS');
  const vars={BOT_ID:id,BOT_USERNAME:username,BOT_WEBHOOK_URL:url,TRUSTED_ADMINS:String(admin),
    DELIVERY:'preview',SOURCE_NETWORK:'off',AI_ACCESS:'off',AI_RSS_ACCESS:'off'};
  const route=config(vars);
  if(!route.webhook)throw Error('BOT_WEBHOOK_URL');
  if(confirmed){
    vars.CONFIRMED_BOT=id;
    vars.CONFIRMED_CHATS=String(chat);
  }
  return vars;
}

export function socialTemplate(){
  const grant={approved:false,read:false,storage:false,telegram:false,free:false,auto:false,
    daily:0,account:'',token:''};
  return {
    defaults:socialDefaults(),
    '<bot_id>:<chat_id>':{
      threads:{...grant,useDefaults:true,useApprovedQueries:true,queries:[]},
      instagram:{...grant,useDefaults:true,useApprovedQueries:true,queries:[]},
      facebook:{pages:[{...grant,useDefaults:true}]},
      tiktok:{...grant,useDefaults:true,regions:[]},
      youtube:{...grant,useApprovedQueries:true,queries:[],archiveGrant:false}
    }
  };
}

const profilePath='.local/telegram.vars.json';

// Chỉ đọc đúng phiếu preview do trình chuẩn bị tạo. Không lấy biến của máy hoặc Secrets.
export async function verifiedPreview(data,declared={}){
  const vars=await prepareProfile({
    identity:{id:data?.BOT_ID,is_bot:true,username:data?.BOT_USERNAME},
    admin:data?.TRUSTED_ADMINS,chat:data?.CONFIRMED_CHATS,url:data?.BOT_WEBHOOK_URL,confirmed:true
  });
  if(Object.keys(data).some(k=>!Object.hasOwn(vars,k))||
     Object.entries(vars).some(([k,v])=>data[k]!==v))throw Error('profile');
  const {config}=await import('../src/config.mjs');
  const k=config(declared);
  if(declared.BOT_USERNAME&&k.username!==vars.BOT_USERNAME.toLowerCase()||
      declared.TRUSTED_ADMINS&&!k.admins.includes(vars.TRUSTED_ADMINS)||
      declared.CONFIRMED_CHATS&&!k.confirmedChats.includes(vars.CONFIRMED_CHATS))throw Error('destination');
  if(declared.BOT_WEBHOOK_URL&&k.webhook!==new URL(vars.BOT_WEBHOOK_URL).href)throw Error('destination');
  for(const key of ['BOT_ID','CONFIRMED_BOT']){
    if(declared[key]!=null&&declared[key]!==''&&String(declared[key])!==vars[key])throw Error('destination');
  }
  if(declared.BOT_ROUTE!=null&&declared.BOT_ROUTE!==new URL(vars.BOT_WEBHOOK_URL).pathname)throw Error('destination');
  return vars;
}

async function storedPreview(){
  const {existsSync,readFileSync}=await import('node:fs');
  if(!existsSync(profilePath))return null;
  try{
    const data=JSON.parse(readFileSync(profilePath,'utf8'));
    const deployment=parseDeployment(readFileSync('wrangler.jsonc','utf8'));
    return await verifiedPreview(data,deployment.vars);
  }catch{
    console.error('Phiếu preview không hợp lệ hoặc khác đích hiện tại. Giữ nguyên tệp. Kiểm tra riêng .local/telegram.vars.json và wrangler.jsonc.');
    process.exitCode=1;
    return null;
  }
}

// Bản tùy chỉnh chỉ chứa mẫu tắt và khóa nhóm của phiếu preview. Không in mã nhóm.
async function prepareSocial(vars){
  const {existsSync,writeFileSync}=await import('node:fs');
  const path='.local/social.template.json';
  if(existsSync(path)){
    console.log('Đã có '+path+'. Giữ nguyên tệp, đối chiếu đích trước khi dùng.');
    return;
  }
  const sample=socialTemplate();
  sample[vars.BOT_ID+':'+vars.CONFIRMED_CHATS]=sample['<bot_id>:<chat_id>'];
  delete sample['<bot_id>:<chat_id>'];
  writeFileSync(path,JSON.stringify(sample,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log('Đã chuẩn bị mẫu năm nguồn cho nhóm tại '+path+'. Mọi quyền đều tắt. Chỉ đặt khóa trong Secrets.');
}

async function prepareLocal(){
  const {createInterface}=await import('node:readline/promises');
  const {mkdirSync,writeFileSync,readFileSync}=await import('node:fs');
  const {lstatSync}=await import('node:fs');
  for(const name of ['.local',profilePath,'.local/social.template.json']){
    if(lstatSync(name,{throwIfNoEntry:false})?.isSymbolicLink()){
      console.error('Không dùng liên kết thay cho thư mục hoặc tệp chuẩn bị. Giữ nguyên dữ liệu.');
      process.exitCode=1;return;
    }
  }
  const previous=await storedPreview();
  if(process.exitCode)return;
  if(previous){
    console.log('Dùng lại phiếu Telegram đã xác nhận cục bộ. Chưa kiểm dịch vụ thật.');
    try{await prepareSocial(previous)}catch{
      console.error('Không thể tạo mẫu nguồn. Giữ nguyên phiếu Telegram.');
      process.exitCode=1;
    }
    return;
  }
  if(!process.stdin.isTTY){
    console.error('Cần cửa sổ PowerShell tương tác để xác nhận đích.');
    process.exitCode=1;return;
  }
  const rl=createInterface({input:process.stdin,output:process.stdout});
  const ask=async label=>(await rl.question(label+' ')).trim();
  try{
    console.log('Chỉ chuẩn bị biến preview cho một nhóm. Không dán token, Secret hoặc nội dung nhóm.');
    let declared;
    try{declared=parseDeployment(readFileSync('wrangler.jsonc','utf8')).vars??{}}
    catch{throw Error('wrangler.jsonc')}
    const {config}=await import('../src/config.mjs');
    const k=config(declared);
    let identity;
    if(/^[1-9]\d{0,15}$/.test(k.bot)&&/^\w+$/.test(k.username)&&declared.CONFIRMED_BOT===k.bot){
      identity={id:k.bot,is_bot:true,username:declared.BOT_USERNAME.trim().replace(/^@/,'')};
      console.log('Dùng định danh bot đã xác nhận trong cấu hình.');
    }else{
      let me;
      try{me=JSON.parse(await ask('JSON getMe đã kiểm tra (id, is_bot, username):'))}
      catch{throw Error('getMe')}
      identity=me?.result??me;
    }
    const admin=k.admins.length===1?k.admins[0]:await ask('ID người quản trị (from.id):');
    const chat=k.confirmedChats.length===1&&k.confirmedChats[0].startsWith('-')?
      k.confirmedChats[0]:await ask('ID nhóm thử, giữ dấu âm (chat.id):');
    let url=k.webhook??await ask('URL HTTPS của Worker hoặc webhook:');
    if(/^https:\/\/[^/?#]+\/?$/i.test(url))url=url.replace(/\/$/,'')+(k.route??'/marketing/hook');
    const input={identity,admin,chat,url};
    const preview=await prepareProfile({...input,confirmed:true});
    try{await verifiedPreview(preview,declared)}catch{throw Error('wrangler.jsonc')}
    console.log('Đã điền thông tin có sẵn. Đối chiếu đích với wrangler.jsonc trước khi lưu.');
    const confirm=await ask('Đã đối chiếu đúng bot và nhóm vừa nhập? Gõ DONG Y để lưu bản preview tại .local/telegram.vars.json.');
    if(confirm!=='DONG Y'){console.log('Đã dừng, không ghi tệp.');return}
    mkdirSync('.local',{recursive:true});
    writeFileSync(profilePath,JSON.stringify(preview,null,2)+'\n',{flag:'wx',mode:0o600});
    console.log('Đã lưu bản preview riêng. Không gửi tệp này cho người khác. Chưa thay đổi Worker, D1 hoặc webhook.');
    try{await prepareSocial(preview)}catch{
      console.error('Phiếu Telegram đã lưu, chưa thể tạo mẫu nguồn. Chạy lại --prepare để bổ sung.');
      process.exitCode=1;
    }
  }catch(error){
    const labels=['wrangler.jsonc','getMe','TRUSTED_ADMINS','CONFIRMED_CHATS','BOT_WEBHOOK_URL'];
    console.error(error.code==='EEXIST'?'Tệp đã có, giữ nguyên bản cũ.':
      labels.includes(error.message)?'Kiểm tra '+error.message+'. Chưa lưu tệp.':'Không thể chuẩn bị tệp cục bộ.');
    process.exitCode=1;
  }finally{rl.close()}
}

const adminEndpoint = '/internal/momevia-admin';
const adminPermissions = ['open', 'status'];
const optionalAdminPermissions = ['content', 'profile', 'sources', 'schedule', 'ai'];

function adminOrigin(input) {
  if (!/^https:\/\/[^/?#\\\s]+\/?$/i.test(input)) throw new Error('URL gốc HTTPS của Worker');
  const url = new URL(input);
  if (url.username || url.password || !url.hostname.includes('.') ||
      /(?:^|\.)(?:localhost|local|internal)\.?$/i.test(url.hostname) ||
      /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) throw new Error('URL gốc HTTPS của Worker');
  return url.origin;
}

function adminGrant({ actor, id, label, chat, member, topic, permissions }) {
  if (typeof actor !== 'string' || !actor || actor.length > 128 || /[\s\p{Cc}]/u.test(actor)) throw new Error('ID tài khoản Momevia');
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error('bí danh cấp quyền');
  if (typeof label !== 'string' || !label.trim() || label.length > 120 || /\p{Cc}/u.test(label)) throw new Error('tên nhóm hiển thị');
  if (typeof chat !== 'string' || !/^-[1-9]\d{0,15}$/.test(chat)) throw new Error('ID nhóm Telegram');
  if (typeof member !== 'string' || !/^[1-9]\d{0,15}$/.test(member)) throw new Error('ID quản trị Telegram');
  if (topic !== null && (!Number.isSafeInteger(topic) || topic < 1)) throw new Error('ID chủ đề Telegram');
  const allPermissions = [...adminPermissions, ...optionalAdminPermissions];
  if (!Array.isArray(permissions) || !adminPermissions.every(value => permissions.includes(value)) ||
      !permissions.every(value => allPermissions.includes(value)) || new Set(permissions).size !== permissions.length) throw new Error('quyền Marketing');
  return { actor, id, label, chat, member, topic, permissions };
}

function adminSettings(origin, grant, key) {
  return {
    site: { MARKETING_ADMIN_URL: origin + adminEndpoint, MARKETING_ADMIN_KEY: key },
    worker: { MARKETING_ADMIN_KEY: key, MARKETING_ADMIN_GRANTS: JSON.stringify([grant]) },
  };
}

async function prepareAdmin() {
  const { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { randomBytes } = await import('node:crypto');
  const { isDeepStrictEqual } = await import('node:util');
  const { fileURLToPath } = await import('node:url');
  const directory = join(realpathSync(fileURLToPath(new URL('../', import.meta.url))), '.local');
  const filename = 'marketing-admin.json';
  const path = join(directory, filename);
  const displayPath = '.local/' + filename;
  const checkDirectory = () => {
    const entry = lstatSync(directory, { throwIfNoEntry: false });
    if (entry && !entry.isDirectory()) throw new Error('thư mục .local');
  };
  const showTarget = (origin, { actor, id, label, chat, member, topic, permissions }) => {
    console.log('Worker ' + origin + ' · nhóm ' + label + ' (' + chat + ') · chủ đề ' + (topic ?? 'chung'));
    console.log('Tài khoản Momevia ' + actor + ' · bí danh ' + id + ' · quản trị Telegram ' + member);
    console.log('Quyền ' + permissions.join(', '));
  };
  const instructions = () => console.log('Mở riêng ' + displayPath + '. Dùng mục site cho website và mục worker cho đúng Worker trong kho Secrets.');
  let prompt;
  try {
    checkDirectory();
    const previous = lstatSync(path, { throwIfNoEntry: false });
    if (previous) {
      try {
        if (!previous.isFile() || previous.nlink !== 1 || previous.size > 16000 ||
            (process.platform !== 'win32' && (previous.mode & 0o077))) throw new Error();
        const saved = JSON.parse(readFileSync(path, 'utf8'));
        const key = saved.site.MARKETING_ADMIN_KEY;
        if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(key) ||
            Buffer.from(key, 'base64url').toString('base64url') !== key) throw new Error();
        const origin = adminOrigin(new URL(saved.site.MARKETING_ADMIN_URL).origin);
        const grants = JSON.parse(saved.worker.MARKETING_ADMIN_GRANTS);
        if (!Array.isArray(grants) || grants.length !== 1) throw new Error();
        const grant = adminGrant(grants[0]);
        if (!isDeepStrictEqual(saved, adminSettings(origin, grant, key))) throw new Error();
        console.log('Dùng lại cấu hình Marketing đã lưu. Khóa giữ nguyên.');
        showTarget(origin, grant);
        instructions();
      } catch {
        console.error('Cấu hình Marketing đã có nhưng không hợp lệ hoặc quyền đọc tệp chưa phù hợp. Giữ nguyên tệp để đối chiếu.');
        process.exitCode = 1;
      }
      return;
    }
    if (!process.stdin.isTTY) {
      console.error('Mở terminal tương tác để đối chiếu đích và xác nhận tạo cấu hình Marketing.');
      process.exitCode = 1;
      return;
    }
    const { createInterface } = await import('node:readline/promises');
    prompt = createInterface({ input: process.stdin, output: process.stdout });
    const ask = async text => (await prompt.question(text + ' ')).trim();
    console.log('Chỉ nhập thông tin đích đã đối chiếu. Công cụ tự tạo khóa dành riêng cho cổng Marketing.');
    const origin = adminOrigin(await ask('URL gốc HTTPS của Worker:'));
    const actor = await ask('user.id của Admin Momevia đã có email:');
    const id = await ask('Bí danh cấp quyền (chữ, số, gạch ngang hoặc gạch dưới):');
    const label = await ask('Tên nhóm hiển thị trên website:');
    const chat = await ask('ID nhóm Telegram, giữ dấu âm:');
    const member = await ask('ID thành viên Telegram có vai trò admin trong bot ở nhóm đó:');
    const inputTopic = await ask('ID chủ đề Telegram (số nguyên dương, bỏ trống nếu dùng kênh chung):');
    if (inputTopic && !/^[1-9]\d*$/.test(inputTopic)) throw new Error('ID chủ đề Telegram');
    const extra = await ask('Quyền bổ sung (content,profile,sources,schedule,ai; bỏ trống để chỉ mở và xem tổng quan):');
    const permissions = [...adminPermissions, ...(extra ? extra.split(',').map(value => value.trim()) : [])];
    const grant = adminGrant({ actor, id, label, chat, member, topic: inputTopic ? Number(inputTopic) : null, permissions });
    showTarget(origin, grant);
    if (await ask('Gõ DONG Y để lưu cấu hình cho đúng tài khoản, nhóm và Worker ở trên:') !== 'DONG Y') {
      console.log('Đã dừng trước khi ghi tệp.');
      return;
    }
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    checkDirectory();
    const settings = adminSettings(origin, grant, randomBytes(32).toString('base64url'));
    writeFileSync(path, JSON.stringify(settings, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    instructions();
  } catch (error) {
    const fields = ['URL gốc HTTPS của Worker', 'ID tài khoản Momevia', 'bí danh cấp quyền', 'tên nhóm hiển thị',
      'ID nhóm Telegram', 'ID quản trị Telegram', 'ID chủ đề Telegram', 'quyền Marketing', 'thư mục .local'];
    console.error(error.code === 'EEXIST' ? 'Tệp đã có. Giữ nguyên bản cũ và chạy lại để xem đích đã lưu.' :
      fields.includes(error.message) ? 'Kiểm tra ' + error.message + '. Chưa tạo cấu hình mới.' :
        'Không thể chuẩn bị cấu hình Marketing. Kiểm tra thư mục .local trước khi thử lại.');
    process.exitCode = 1;
  } finally {
    prompt?.close();
  }
}

const {pathToFileURL}=await import('node:url');
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,...args]=process.argv.slice(2);
  if(mode==='demo')await demo(args);
  else if(mode==='diagnose')await diagnoseLocal();
  else if(mode==='setup'&&args.length===1&&args[0]==='--admin')await prepareAdmin();
  else if(mode==='setup'&&args.length===1&&args[0]==='--prepare')await prepareLocal();
  else if(mode==='setup'&&args.length===1&&args[0]==='--social')console.log(JSON.stringify(socialTemplate(),null,2));
  else if(mode==='setup'&&args.length===1&&args[0]==='--force')await setup(true);
  else if(mode==='setup'&&!args.length)await setup();
  else { console.error('Dùng npm run setup [-- --admin | --force | --prepare | --social], npm run local hoặc npm run diagnose.'); process.exitCode=1; }
}
