import {fileURLToPath, pathToFileURL} from 'node:url';
import {socialTemplate, prepare, describeProfiles, checkTelegram} from './connections.mjs';
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {operatorGuidance} from './setup-grants.mjs';

const botRoot=fileURLToPath(new URL('../',import.meta.url));
// Mô phỏng chỉ chạy khi được gọi. Không nạp cấu hình hoặc cơ sở dữ liệu thật.
async function demo(args = [], ask) {
  const { createInterface } = await import('node:readline/promises');
  const { default: assert } = await import('node:assert/strict');
  const { fixture } = await import('./simulation.mjs');
  const { pump } = await import('../src/worker.mjs');
  const { env, send, setNow, close } = fixture();
  const box = env.MAILBOX;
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
    const { status, messages } = await send(text, 1, -10, cb);
    assert.equal(status, 200);
    assert.ok(messages.length, 'Chưa có tin, kiểm tra hàng chờ');
    return messages;
  }
  console.log('MÔ PHỎNG · tin nhắn giả · đồng hồ 07:00 ngày 26/12/2026 tại Việt Nam · không dùng mạng');
  if (args.includes('--interactive')) {
    const rl = ask ? null : createInterface({ input: process.stdin, output: process.stdout });
    async function* answers(){
      for(;;){
        const line=await ask('>');
        if(line===null)return;
        yield line;
      }
    }
    console.log(
      'Nhập lệnh hoặc số trên nút. +60 để tăng 60 phút và chạy Cron. exit để thoát, xóa dữ liệu thử trong bộ nhớ.',
    );
    display(await input('/start'));
    console.log('/content Thiệp mời họp lớp | cả 4 kênh | 15 giây, 2 người, không lộ mặt, 0 đồng');
    for await (const raw of rl??answers()) {
      const text = raw.trim();
      if (text === 'exit') break;
      if (!text) continue;
      if (/^\+\d{1,6}$/.test(text)) {
        setNow(env.CLOCK() + Number(text) * 60000);
        const n = box.length;
        await pump(env, true);
        console.log(new Date(env.CLOCK()).toISOString());
        display(box.slice(n));
      } else {
        const action = buttons[Number(text) - 1]?.callback_data;
        display(await input(action ?? text, !!action));
      }
    }
    rl?.close();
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
    setNow(env.CLOCK() + 78 * 60000);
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
    assert.match(msg.text, /Instagram · Reels/);
    assert.match(msg.text, /10–15s .*Lời thoại/);
    assert.match(msg.text, /Hẹn nhau một ngày rồi gửi thiệp nhé/);
    console.log('\nMở lại sau khi đổi kênh và sửa CTA\n' + msg.text);
  }
  close();
  if (!args.includes('--interactive')) console.log('PASS · Không kết nối ngoài. Dữ liệu thử chỉ nằm trong bộ nhớ.');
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

export async function inspectFile(file) {
  const {config}=await import('../src/config.mjs');
  const vars=file.vars??{};
  // Chỉ xét biến công khai đã biết. Không truyền secret từ tệp cho bộ chạy.
  const {BOT_ID,BOT_USERNAME,BOT_ROUTE,BOT_WEBHOOK_URL,TRUSTED_ADMINS,CONFIRMED_BOT,CONFIRMED_CHATS}=vars;
  const k=config({BOT_ID,BOT_USERNAME,BOT_ROUTE,BOT_WEBHOOK_URL,TRUSTED_ADMINS,CONFIRMED_BOT,CONFIRMED_CHATS});
  const lines=[];
  if(!['src/worker.mjs','./src/worker.mjs'].includes(file.main))lines.push('Kiểm main. Điểm vào của bot là src/worker.mjs.');
  if(!file.compatibility_date)lines.push('Chưa khai báo ngày tương thích của Worker.');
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
    vars.DELIVERY==null?'Chế độ Telegram theo Thiết lập kết nối của nhóm. Mặc định chỉ xem trước.':
    vars.DELIVERY==='preview'?'Telegram bị giới hạn ở chế độ preview.':
    'DELIVERY không hợp lệ, bot sẽ chỉ xem trước.');
  const mock=vars.DELIVERY==='mock';
  const network=!mock&&vars.SOURCE_NETWORK==='authorized';
  const ai=!mock&&vars.AI_ACCESS==='authorized';
  lines.push(!mock&&vars.SOURCE_NETWORK==null?'Quyền mạng theo nguồn và nhóm, mặc định tắt.':
    network?'Mạng nguồn đã mở, có thể gọi thật cả trong preview.':'Mạng nguồn thật đang tắt theo tệp.');
  lines.push(!mock&&vars.AI_ACCESS==null?'Quyền AI theo nhóm, mặc định tắt. Kiểm riêng model và hạn mức.':
    ai?'AI đã được cho phép ở hạ tầng. Cần kiểm riêng binding, model, giá và giới hạn nhóm.':
    'AI thật đang tắt theo tệp.');
  if(ai)lines.push((vars.AI_RSS_ACCESS??vars.SOURCE_NETWORK)==='authorized'?
    'Cho phép xét RSS đã lưu với AI.':'Chưa cho phép AI dùng RSS đã lưu.');
  if(file.env)lines.push('Có môi trường riêng. Kết quả này chỉ xét cấu hình cấp gốc.');
  return lines;
}

export function runtimeStatus(root=botRoot,version=process.versions.node){
  const [major,minor]=version.split('.').map(Number);
  const supported=major>=24 || major===22&&minor>=13;
  const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
  const missing=[];
  for(const [name,expected] of Object.entries({...pkg.dependencies,...pkg.devDependencies})){
    let actual;
    try{actual=JSON.parse(readFileSync(join(root,'node_modules',name,'package.json'),'utf8')).version}catch{}
    if(actual!==expected)missing.push(name+'@'+expected);
  }
  const demoReady=supported&&!missing.some(dep=>Object.keys(pkg.dependencies).some(name=>dep.startsWith(name+'@')));
  return {version:pkg.version,supported,missing,demoReady};
}

export async function localReport(root=botRoot){
  const at=new Date().toISOString(), report=[];
  const add=(code,level,reason,next)=>report.push({code,level,owner:'Người vận hành',reason,next,at});
  let migrations=[];
  try{migrations=readdirSync(join(root,'migrations')).filter(n=>/^\d+_.+\.sql$/.test(n)).sort()}catch{}
  for(const name of ['0001_initial.sql','0002_trend_statistics.sql']){
    if(!migrations.includes(name))add('schema','lỗi','Thiếu migrations/'+name+'.','Khôi phục đúng bản mã rồi kiểm lại.');
  }
  add('files','thông tin',migrations.length+' tệp migration. Chưa kiểm DB thật.','Đối chiếu binding, định danh và sổ migration trước khi nâng cấp.');
  try{
    const deployment=parseDeployment(readFileSync(join(root,'wrangler.jsonc'),'utf8'));
    for(const line of await inspectFile(deployment)){
      const field=line.match(/\b(?:BOT_[A-Z_]+|TRUSTED_ADMINS|CONFIRMED_[A-Z_]+|Cron|main|DELIVERY)\b/)?.[0];
      const repair=/^(Kiểm|Chưa|Thiếu|Cần|Cảnh báo|CONFIRMED|DELIVERY)|mã mẫu/.test(line);
      add(field??'worker',repair?'cần kiểm':'thông tin',line,repair?
        'Đối chiếu wrangler.jsonc với phiếu đúng đích rồi chạy npm run diagnose.':
        'Xác minh riêng trên Worker đúng đích.');
    }
  }catch{
    add('jsonc','lỗi','Không đọc được wrangler.jsonc.','Kiểm tệp và cú pháp JSONC rồi chạy npm run diagnose.');
  }
  return report;
}

async function diagnoseLocal(log=console.log){
  const report=await localReport();
  log('Kiểm tệp cục bộ lúc '+report[0].at+'. Không nạp .env hoặc kết nối dịch vụ.');
  for(const {code,level,owner,reason,next} of report)log('· '+code+' · '+level+' · '+reason+' '+owner+' → '+next);
  if(report.some(row=>row.level==='lỗi'))process.exitCode=1;
}

// Setup chỉ chuẩn bị gói của chính dự án. Mỗi máy dùng cấu hình npm hiện có.
async function setup(force=false){
  const {existsSync,readFileSync}=await import('node:fs');
  const {spawnSync}=await import('node:child_process');
  const npm=process.env.npm_execpath;
  const installed=existsSync('node_modules');
  const {dependencies}=JSON.parse(readFileSync('package.json','utf8'));
  if(!installed || Object.keys(dependencies).some(name=>!existsSync('node_modules/'+name))){
    if(!npm){
      console.log('Chạy npm ci trong thư mục bot để cài các gói từ package-lock.json.');
      process.exitCode=1;
      return;
    }
    const install=spawnSync(process.execPath,[npm,...(installed?['install','--no-save']:['ci']),
      '--include=dev','--ignore-scripts','--no-audit','--no-fund'],{stdio:'inherit'});
    if(install.status!==0){process.exitCode=1;return}
  }
  try{
    await import('../src/worker.mjs');
  }catch(error){
    console.error('Không nạp được mã nguồn bot. Kiểm tra các gói bằng npm ls.',error.message);
    process.exitCode=1;
    return;
  }
  if(npm && (force || existsSync('node_modules/esbuild'))){
    const build=spawnSync(process.execPath,[npm,'run','build'],{stdio:'inherit'});
    if(build.status!==0){
      if(force){process.exitCode=1;return}
      console.warn('Chưa dựng được Worker. Vẫn có thể chạy bot cục bộ từ mã nguồn.');
    }
  }else if(force){
    console.error('Dùng npm run build để dựng Worker.');
    process.exitCode=1;
    return;
  }
  console.log('Có thể chạy npm run local. Việc kết nối dịch vụ thực hiện riêng khi cần.');
}

export async function setupMenu({ask,log=console.log,directory,demoRun=demo,diagnose=diagnoseLocal,runtime=runtimeStatus(),request,credentials,events}){
  log('Momevia Marketing Bot '+runtime.version+' · Node '+process.versions.node);
  if(!runtime.supported)log('Cần Node 22.13 trở lên trong nhánh 22 hoặc Node từ 24. Vẫn có thể kiểm tệp.');
  if(runtime.missing.length)log('Thiếu hoặc sai phiên bản '+runtime.missing.join(', ')+'. Kiểm npm ls. Dùng npm ci để khôi phục gói khi được phép.');
  log('1  Thử trên máy\n2  Thiết lập bot lần đầu\n3  Kết nối bot đã có hoặc thêm nhóm\n4  Kiểm tra và sửa cấu hình\n5  Cập nhật bot\n0  Thoát');
  let choice;
  do {
    choice=await ask('Chọn 0–5, gõ /cancel để hủy:');
    if(choice===null||choice==='0'||choice==='/cancel')return;
  }while(!/^[1-5]$/.test(choice));
  if(choice==='1'){
    if(!runtime.demoReady)return log('Chưa chạy được mô phỏng. Kiểm Node và gói chạy. Vẫn có thể chuẩn bị phiếu hoặc kiểm tệp.');
    return demoRun(['--interactive'],ask);
  }
  if(choice==='5'){
    await diagnose(log);
    try{
      const {localSchema}=await import('./inspection.mjs');
      const schema=localSchema();
      log('SQLite RAM · '+schema.migrations.length+' migration · '+(schema.state==='ready'?'đủ cấu trúc thử.':'thiếu cấu trúc. Kiểm lại mã và migration.'));
    }catch{log('Chưa xác minh được lược đồ thử. Kiểm Node và migration trên SQLite RAM.')}
    return log('Kế hoạch cập nhật cục bộ · kiểm tương thích bản đang chạy, sao lưu và đối chiếu quyền, nháp, lịch, tin chờ. Chưa tải mã, chạy migration hay triển khai.');
  }
  describeProfiles(directory,log);
  const options={ask,directory,log,request,credentials,events};
  if(choice==='4'){
    await diagnose(log);
    operatorGuidance(log);
    const action=await ask('1  Sửa phiếu Telegram · 2  Kiểm webhook qua Telegram · 3  Chuẩn bị mẫu nguồn · Enter để thoát:');
    if(action==='2')return checkTelegram(options);
    if(action==='3')return prepare('sources',ask,directory,log,options);
    if(action!=='1')return;
  }
  return prepare(choice==='3'?'connect':'telegram',ask,directory,log,options);
}

async function prepareConnection(kind){
  const {createInterface}=await import('node:readline');
  const prompt=createInterface({input:process.stdin,output:process.stdout,crlfDelay:Infinity});
  prompt.on('SIGINT',()=>prompt.close());
  const lines=prompt[Symbol.asyncIterator]();
  try{
    const ask=async label=>{
      process.stdout.write(label+' ');
      const {value,done}=await lines.next();
      return done||value.trim()==='/cancel'?null:value.trim();
    };
    if(kind==='menu')await setupMenu({ask});
    else await prepare(kind,ask);
  }catch(error){
    console.error(error.code?'Không xử lý được tệp. Kiểm tra phụ thuộc và quyền thư mục .local.':error.message);
    process.exitCode=1;
  }finally{prompt.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  // Chỉ đổi thư mục của tiến trình CLI. Import module không thay đổi thư mục của bên gọi.
  process.chdir(botRoot);
  const [mode,...args]=process.argv.slice(2);
  // Nhận cả đối số thường vì một số shell tách mất dấu -- trước khi gọi npm.
  const option=args.length===1?args[0].replace(/^--/,''):null;
  if(mode==='demo')await demo(args);
  else if(mode==='diagnose')await diagnoseLocal();
  else if(mode==='setup'&&option==='admin')await prepareConnection('admin');
  else if(mode==='setup'&&option==='prepare')await prepareConnection('telegram');
  else if(mode==='setup'&&option==='social')console.log(JSON.stringify(socialTemplate(),null,2));
  else if(mode==='setup'&&option==='force')await setup(true);
  else if(mode==='setup'&&!args.length&&process.stdin.isTTY&&process.stdout.isTTY)await prepareConnection('menu');
  else if(mode==='setup'&&!args.length)await setup();
  else { console.error('Dùng npm run setup [admin | force | prepare | social], npm run local hoặc npm run diagnose.'); process.exitCode=1; }
}
