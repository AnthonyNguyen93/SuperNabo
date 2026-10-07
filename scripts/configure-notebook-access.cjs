// Run interactively. Never send the chosen password to chat or commit the output.
const {randomBytes,scryptSync} = require('node:crypto');
const {createInterface} = require('node:readline/promises');
const {Writable} = require('node:stream');
const fs = require('node:fs');
const path = require('node:path');
let muted = false;
const output = new Writable({write(chunk,_encoding,callback) {if (!muted) process.stdout.write(chunk);callback();}});
const prompt = createInterface({input:process.stdin,output,terminal:true});
async function password(question) {
  process.stdout.write(question);muted=true;
  try {return await prompt.question('');} finally {muted=false;process.stdout.write('\n');}
}
(async()=>{
  const family = (await prompt.question('Ma gia dinh trong app: ')).trim().toUpperCase();
  if (!/^[\w-]{1,100}$/.test(family)) throw Error('Ma gia dinh khong hop le.');
  const chosen = await password('Mat khau chung (8-128 ky tu, an khi nhap): ');
  const repeated = await password('Nhap lai mat khau: ');
  if (chosen.length<8 || chosen.length>128 || chosen!==repeated) throw Error('Mat khau chua hop le/khong khop.');
  const salt = randomBytes(16).toString('hex');
  const config = {family,salt,passwordHash:scryptSync(chosen,salt,64).toString('hex'),secret:randomBytes(32).toString('hex')};
  const file = path.resolve(__dirname,'..','.env.notebook.local');
  fs.writeFileSync(file,'NOTEBOOK_ACCESS_CONFIG='+JSON.stringify(config)+'\n',{flag:'wx',mode:0o600});
  console.log('Da tao '+file+' (khong luu mat khau goc). Import file nay vao Vercel > Environment Variables > Production. Khong gui file vao chat/GitHub.');
})().catch(error=>{console.error(error.code==='EEXIST'?'File cau hinh da co; khong ghi de.':error.message);process.exitCode=1;}).finally(()=>prompt.close());

