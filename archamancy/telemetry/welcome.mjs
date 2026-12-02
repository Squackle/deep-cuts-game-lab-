// Optional invitation on each game launch while sharing is disabled.
// A decline dismisses it for this document; no reminder interrupts gameplay.
const prompted=new WeakSet();
export function mountTelemetryWelcome({doc,orientation,setEnabled,enabled}){
 if(!doc?.body||enabled()||prompted.has(doc))return;
 const checkbox=doc.getElementById('balanceTelemetry'),title=doc.getElementById('titleScreen');
 if(!checkbox||!title||doc.getElementById('balanceWelcome'))return;
 const show=()=>{
  if(orientation?.matches)return;
  orientation?.removeEventListener('change',show);
  if(enabled()||prompted.has(doc)||title.hidden||doc.querySelector('dialog[open]'))return;
  const el=(tag,text,className)=>{const node=doc.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node;};
  const dialog=el('dialog',null,'balance-welcome');dialog.id='balanceWelcome';
  if(typeof dialog.showModal!=='function')return;
  dialog.setAttribute('aria-labelledby','balanceWelcomeTitle');
  dialog.setAttribute('aria-describedby','balanceWelcomeDescription');
  const hero=el('header',null,'balance-welcome-hero'),crest=el('div',null,'balance-welcome-crest');crest.setAttribute('aria-hidden','true');
  for(const color of ['white','blue','black','red','green'])crest.append(el('span',null,'balance-gem balance-gem-'+color));
  const h=el('h2','Help shape ARCHEMANCY');h.id='balanceWelcomeTitle';
  const description=el('p','Your victories and defeats help us build a fairer, more rewarding game. Share your run statistics to help us refine towers, commanders and difficulty.','balance-welcome-intro');description.id='balanceWelcomeDescription';
  hero.append(crest,h);
  const details=el('div',null,'balance-welcome-details');
  for(const [kind,label,copy] of [['battle','Gameplay only','Battle results, towers, spells, difficulty and timing.'],['privacy','Privacy first','Broad device category; no names, emails or account details in reports.']]){
   const row=el('div',null,'balance-welcome-detail'),icon=el('span',null,'balance-welcome-symbol balance-symbol-'+kind);icon.setAttribute('aria-hidden','true');
   const body=el('div');body.append(el('strong',label),el('p',copy));row.append(icon,body);details.append(row);
  }
  const actions=el('div',null,'balance-welcome-actions'),accept=el('button','Share run data','primary'),decline=el('button','No thanks');
  accept.type=decline.type='button';decline.autofocus=true;
  const choose=value=>{
   setEnabled(value);checkbox.checked=enabled();dialog.close();dialog.remove();
  };
  accept.addEventListener('click',()=>choose(true));
  decline.addEventListener('click',()=>choose(false));
  dialog.addEventListener('cancel',event=>{event.preventDefault();choose(false);});
  actions.append(accept,decline);
  dialog.append(hero,description,details,actions,el('p','Always optional. Change your choice any time in Settings.','balance-welcome-note'));
  doc.body.append(dialog);
  try{dialog.showModal();prompted.add(doc);}catch{dialog.remove();}
 };
 if(orientation?.matches)orientation.addEventListener('change',show);
 else show();
}
