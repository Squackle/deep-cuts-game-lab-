export function h(tag,attrs={},...children){
  const node=document.createElement(tag);
  for(const [key,value] of Object.entries(attrs)){
    if(value==null||value===false)continue;
    if(key.startsWith('on'))node.addEventListener(key.slice(2).toLowerCase(),value);
    else node.setAttribute(key,value===true?'':String(value));
  }
  for(const child of children.flat(Infinity)){
    if(child!==null&&child!==undefined&&child!==false)node.append(child instanceof Node?child:String(child));
  }
  return node;
}
export const button=(label,onClick,style='',attrs={})=>h('button',{type:'button',class:'btn '+style,onClick,...attrs},label);
export const link=(label,href,style='',attrs={})=>h('a',{href,class:'btn '+style,...attrs},label);
export const small=(text,cls='')=>h('span',{class:'eyebrow '+cls},text);
export const actionRow=(...children)=>h('div',{class:'actions'},children);
export const img=(src,attrs={})=>h('img',{src,alt:'',decoding:'async',...attrs});
export function screenHead(title,summary,action){
  return h('header',{class:'screen-head'},h('div',{},h('h1',{},title),summary&&h('p',{},summary)),action);
}
export function external(label,href){
  return href&&h('a',{class:'ref',href,target:'_blank',rel:'noopener noreferrer'},label+' ↗');
}
export function download(name,source){
  const url=URL.createObjectURL(new Blob([source],{type:'application/json'}));
  const anchor=h('a',{href:url,download:name});
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
