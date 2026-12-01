// Optional, first-visit invitation. This module never sends or reads battle data.
export function mountTelemetryWelcome({doc,orientation,hasChoice,setEnabled,enabled}){
 if(!doc?.body||hasChoice())return;
 const checkbox=doc.getElementById('balanceTelemetry'),title=doc.getElementById('titleScreen');
 if(!checkbox||!title||doc.getElementById('balanceWelcome'))return;
 const show=()=>{
  if(orientation?.matches)return;
  orientation?.removeEventListener('change',show);
  if(hasChoice()||title.hidden||doc.querySelector('dialog[open]'))return;
  const el=(tag,text,className)=>{const node=doc.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node;};
  const dialog=el('dialog',null,'balance-welcome');dialog.id='balanceWelcome';
  if(typeof dialog.showModal!=='function')return;
  dialog.setAttribute('aria-labelledby','balanceWelcomeTitle');
  dialog.setAttribute('aria-describedby','balanceWelcomeDescription');
  const eyebrow=el('p','ARCHEMANCY · PLAYTEST','balance-welcome-eyebrow');
  const h=el('h2','Help shape ARCHEMANCY');h.id='balanceWelcomeTitle';
  const description=el('p','Every battle helps us fine-tune towers, commanders and difficulty. Would you like to share your gameplay statistics automatically?','balance-welcome-intro');description.id='balanceWelcomeDescription';
  const details=el('div',null,'balance-welcome-details');
  details.append(el('strong','What is shared'),el('p','Battle results, tower and spell performance, difficulty, timing and broad device category. Your name, email and account details are not included in the gameplay report.'));
  const actions=el('div',null,'balance-welcome-actions'),accept=el('button','Share run data','primary'),decline=el('button','No thanks');
  accept.type=decline.type='button';decline.autofocus=true;
  const choose=value=>{
   setEnabled(value);checkbox.checked=enabled();dialog.close();dialog.remove();
  };
  accept.addEventListener('click',()=>choose(true));
  decline.addEventListener('click',()=>choose(false));
  dialog.addEventListener('cancel',event=>{event.preventDefault();choose(false);});
  actions.append(accept,decline);
  dialog.append(eyebrow,h,description,details,actions,el('p','Optional. You can change your choice any time in the in-game settings.','balance-welcome-note'));
  doc.body.append(dialog);
  try{dialog.showModal();}catch{dialog.remove();}
 };
 if(orientation?.matches)orientation.addEventListener('change',show);
 else show();
}
