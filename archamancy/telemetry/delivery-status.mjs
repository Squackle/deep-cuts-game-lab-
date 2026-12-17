// Display delivery status without exposing the report or player identity.
export function mountTelemetryStatus({doc,client}){
 const end=doc.getElementById('endScreen'),settings=doc.getElementById('balanceTelemetry');
 if(!end||!settings||doc.getElementById('balanceDelivery'))return;
 const anchor=end.querySelector('.end-actions'),preference=settings.closest('.balance-preference');
 if(!anchor||!preference)return;
 const el=(tag,text)=>{const node=doc.createElement(tag);if(text)node.textContent=text;return node;};
 const panel=el('div');panel.id='balanceDelivery';panel.className='balance-delivery';
 const status=el('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const retry=el('button','Retry sharing');retry.type='button';retry.hidden=true;retry.addEventListener('click',()=>void client.retry());
 panel.append(status,retry);anchor.before(panel);
 const settingsStatus=el('small');settingsStatus.id='balanceSettingsStatus';settingsStatus.setAttribute('role','status');
 const settingsRetry=el('button','Retry pending reports');settingsRetry.type='button';settingsRetry.hidden=true;settingsRetry.addEventListener('click',()=>void client.retry());
 preference.append(settingsStatus,settingsRetry);
 client.subscribe(state=>{
  const {enabled,last,waiting,blocked,storageWarning}=state;
  const pending=waiting+blocked;
  let message=!enabled?'Balance reports are off. Enable sharing in Settings.':
   last?.state==='sent'?'Latest balance report received.':
   last?.state==='rejected'?'Latest report rejected (HTTP '+last.http+'). Retry or copy battle stats.':
   last?.state==='not-captured'||last?.state==='queue-full'?'Latest report not saved. Copy battle stats.':
   pending?'Balance report pending. It will retry automatically when possible.':
   'Balance reporting enabled.';
  if(enabled&&storageWarning)message+=' Browser storage unavailable; keep this tab open or copy battle stats.';
  status.textContent=message;
  settingsStatus.textContent=enabled?(pending?waiting+' waiting · '+blocked+' rejected':'Sharing enabled'):'Sharing disabled';
  retry.hidden=settingsRetry.hidden=!enabled||!pending;
 });
}
