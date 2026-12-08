import { cardRules } from './cards.mjs';
import { illustration } from './card-art.mjs';

export function h(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key,value] of Object.entries(attributes)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) element.addEventListener(key.slice(2).toLowerCase(),value);
    else element.setAttribute(key,value === true ? '' : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child != null && child !== false) element.append(child instanceof Node ? child : String(child));
  }
  return element;
}
export const button = (name,onClick,style = '',attrs = {}) => h('button',{type:'button',class:'button '+style,onClick,...attrs},name);
export const link = (name,href,style = '') => h('a',{class:'button '+style,href},name);
export const row = (...children) => h('div',{class:'actions'},children);
export const panel = (...children) => h('div',{class:'panel'},children);
export const note = text => h('p',{class:'muted'},text);
export function field(name,element) {
  if (!element.hasAttribute('aria-label')) element.setAttribute('aria-label',name);
  return h('label',{class:'field'},name,element);
}
export function select(options,value,change,attrs={}) {
  const node = h('select',{onChange:e=>change(e.target.value),...attrs},
    options.map(option=>h('option',{value:option[0]},option[1])));
  node.value=value;
  return node;
}
export function cardTile(card,{onClick,amount,available,selected,shards,action,reason}={}) {
  const pips=card.cost?.match(/\d+|[WUBRGC]/g)||[];
  return h(onClick?'button':'article',{type:onClick?'button':null,
    class:'card'+(available?' available':'')+(selected?' selected':''),'data-color':card.color,
    'data-type':card.type.toLowerCase(),onClick,title:reason,'data-reason':reason,
    'aria-pressed':onClick&&selected!=null?String(selected):null},
    h('span',{class:'card-title'},h('span',{},card.name),
      pips.length?h('span',{class:'mana-string','aria-label':'Mana cost '+pips.join(' ')},
        pips.map(pip=>h('span',{class:'cost-pip','data-mana':pip,'aria-hidden':'true'},pip))):null),
    h('span',{class:'card-art'},h('img',{src:illustration(card),alt:'',loading:'lazy',decoding:'async',width:270,height:270})),
    h('span',{class:'card-type'},[card.type,card.typeLine].filter(Boolean).join(' · ')),
    h('span',{class:'card-description'},cardRules(card)),
    h('span',{class:'card-footer'},h('span',{class:action?'card-action':null},action??(shards?'+'+shards+' shards':amount??card.rarity??'Token')),
      card.type==='Creature'?h('b',{},card.power+'/'+card.toughness):null),
    reason?h('span',{class:'card-reason'},reason):null);
}
export function head(section,title,description,actions) {
  return h('div',{class:'screen-head'},h('div',{},section&&h('div',{class:'overline'},section),h('h1',{},title),note(description)),actions);
}
export function screen(...children) {return h('section',{class:'shell screen'},children);}
