import {createFinishHandoff} from './finish-handoff.mjs';

const handoff=createFinishHandoff();
export const claimFinishHandoff=key=>handoff.claim(key);
export const clearFinishHandoff=()=>handoff.clear();

// Copy the rendered final frame in the same animation tick, before WebGL's
// drawing buffer is cleared. The original scene can then release its GPU resources.
export function holdFinishFrame(key,source){
  if(!source||document.hidden||!source.querySelector('canvas'))return;
  let layer;
  const copies=[];
  try{
    const rect=source.getBoundingClientRect();if(rect.width<1||rect.height<1)return;
    layer=source.cloneNode(true);
    const originalCanvases=source.querySelectorAll('canvas'),clonedCanvases=layer.querySelectorAll('canvas');
    originalCanvases.forEach((canvas,i)=>{
      const copy=clonedCanvases[i];copy.width=canvas.width;copy.height=canvas.height;
      const context=copy.getContext('2d');if(!context)throw Error('Finish image unavailable');
      context.drawImage(canvas,0,0);copies.push(copy);
    });
    const computed=getComputedStyle(source);
    for(const property of computed)if(property.startsWith('--'))layer.style.setProperty(property,computed.getPropertyValue(property));
    layer.style.fontFamily=computed.fontFamily;layer.style.fontSize=computed.fontSize;layer.style.color=computed.color;
    for(const [property,value] of Object.entries({position:'fixed',inset:'auto',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',margin:'0','min-height':'0','max-width':'none','max-height':'none','z-index':'10000',opacity:'1',transform:'none'}))layer.style.setProperty(property,value,'important');
    layer.dataset.finishHandoff=key;layer.setAttribute('aria-hidden','true');layer.inert=true;
    for(const node of [layer,...layer.querySelectorAll('*')]){
      node.removeAttribute('id');node.style.setProperty('animation','none','important');node.style.setProperty('transition','none','important');node.style.setProperty('pointer-events','none','important');
    }
    let animation;
    const cancel=()=>handoff.clear(key),visibility=()=>{if(document.hidden)cancel();};
    handoff.begin(key,{
      fade(){
        const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:420;
        layer.style.removeProperty('opacity');
        animation=layer.animate([{opacity:1},{opacity:0}],{duration,easing:'ease-in-out',fill:'forwards'});
        return duration;
      },
      dispose(){
        animation?.cancel();layer.remove();for(const canvas of copies)canvas.width=canvas.height=0;
        document.removeEventListener('pointerdown',cancel,true);document.removeEventListener('keydown',cancel,true);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('popstate',cancel);
      },
    });
    document.body.append(layer);
    document.addEventListener('pointerdown',cancel,true);document.addEventListener('keydown',cancel,true);document.addEventListener('visibilitychange',visibility);window.addEventListener('popstate',cancel);
  }catch{handoff.clear(key);layer?.remove();for(const canvas of copies)canvas.width=canvas.height=0;}
}
