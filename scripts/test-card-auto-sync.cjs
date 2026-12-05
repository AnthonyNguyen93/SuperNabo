const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const card = {name:'Test credit card',bankId:'MB',last4:'0000',holder:'TEST',limit:1000000,limitNote:'Test',statementDay:null,dueDay:3,cashback:'Unknown',autopay:'Unknown',annualFee:'Unknown'};
const sync = {data:[card],ready:true,loaded:true,status:'synced',message:'Đã đồng bộ.',pause(){},persist(){throw Error('Rendering must not save');}};
const exportsObject = {};
function requireUI(name) {
  if (['react','react/jsx-runtime','lucide-react'].includes(name)) return require(name);
  if (name === '@/components/settings/useNotebookCloud') return {useNotebookCloud:kind=>{assert.equal(kind,'profiles');return sync;}};
  if (name === '@/store/useFinanceStore') return {useFinanceStore:select=>select({wallets:[]})};
  if (name === '@/lib/utils/cardActivation') return {profileWallet:()=>undefined,cardProfileId:c=>c.last4};
  if (name === '@/lib/utils/cardIntake') return {};
  if (name === '@/lib/constants/bankBranding') return {getBankBranding:()=>({})};
  if (name === '@/lib/constants/previewCardProfiles') return {previewCardProfiles:[]};
  if (name === '@/lib/utils/formatters') return {formatVND:value=>String(value)};
  if (name === '@/lib/utils/notebookSync') return {profileIdentity:c=>c.last4};
  if (name === './BankLogo') return {BankLogo:()=>null};
  if (name === './CardProfileEditor') return {CardProfileEditor:()=>null};
  throw Error('Unexpected UI dependency: '+name);
}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/wallets/CardDraftPreview.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,{exports:exportsObject,require:requireUI,process});
function render() {
  return renderToStaticMarkup(React.createElement(exportsObject.CardDraftPreview,{children:(cards,count,controls)=>{
    assert.equal(count,1);
    return React.createElement('div',null,cards,controls);
  }}));
}
const html = render();
assert.match(html,/Test credit card/);
assert.doesNotMatch(html,/Mật khẩu|Mở đồng bộ|Đồng bộ &amp; bổ sung|Đăng xuất đồng bộ/);
assert.match(html,/Nhập \/ xuất hồ sơ thẻ/);
sync.status='pending';sync.message='Chưa đồng bộ được. Bản trên thiết bị vẫn giữ nguyên.';
assert.match(render(),/Chưa đồng bộ được/);
sync.status='conflict';
assert.match(render(),/lấy bản cloud/);
console.log('PASS: saved cards display without login controls; offline and conflict recovery remain visible');

const panelExports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/settings/NotebookSyncPanel.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,{exports:panelExports,require:requireUI,process});
sync.status='synced';sync.message='Đã đồng bộ.';
const notebookHTML = renderToStaticMarkup(React.createElement(panelExports.NotebookSyncPanel,{sync}));
assert.match(notebookHTML,/Máy mua bán tự đồng bộ/);
assert.doesNotMatch(notebookHTML,/Mật khẩu|Mở đồng bộ|Đăng xuất|type="password"/);
sync.status='pending';
assert.match(renderToStaticMarkup(React.createElement(panelExports.NotebookSyncPanel,{sync})),/Thử kết nối lại/);
console.log('PASS: notebook has automatic sync status and recovery without password/session controls');
