export function horseLabel(id,name){
  const number=Number(id)+1,text=String(name||'Horse '+number);
  return text.startsWith('#'+number+' ')?text:`#${number} ${text}`;
}
