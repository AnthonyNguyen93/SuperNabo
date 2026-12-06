const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const exportsObject = {};
const sync = {data:{quotes:[],trades:[]},ready:true,loaded:true,persist:()=>{throw Error('Rendering must not save data');}};
function requireUI(name) {
  if (name === 'react' || name === 'react/jsx-runtime' || name === 'lucide-react') return require(name);
  if (name === '@/lib/utils/phoneLedger') return {};
  if (name === '@/lib/utils/phonePurchases') return {};
  if (name === './useNotebookCloud') return {useNotebookCloud:()=>sync};
  if (name === '@/store/useFinanceStore') return {useFinanceStore:select=>select({wallets:[],transactions:[]})};
  if (name === './NotebookSyncPanel') return {NotebookSyncPanel:()=>React.createElement('p',null,'Sync content')};
  if (name === '@/components/wallets/WalletDialog') return {WalletDialog:()=>null};
  if (name === './PhoneTrades') return {PhoneTrades:()=>React.createElement('p',null,'Trade content')};
  throw Error('Unexpected import: '+name);
}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/settings/ProductPrices.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,{exports:exportsObject,require:requireUI,process});
const html = renderToStaticMarkup(React.createElement(exportsObject.ProductPrices, {sync}));
assert.match(html,/aria-expanded="false"/,'Notebook starts collapsed');
const controls = html.match(/aria-controls="([^"]+)"/);
assert.ok(controls,'Toggle identifies its content');
assert.ok(html.includes(`id="${controls[1]}" hidden=""`),'Content is hidden but stays mounted');
assert.ok(html.includes('Trade content') && html.includes('Sync content'),'Collapse preserves child forms and sync');
assert.match(html,/>Máy mua bán</);
assert.doesNotMatch(html,/Giá tham khảo|Giá thợ thu/);
console.log('PASS: notebook starts collapsed, accessible toggle, mounted content and no persistence writes');
