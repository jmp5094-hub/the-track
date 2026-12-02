import {useEffect,useRef} from 'react';
import {stadiumBed} from './stadium-bed';

export function useStadiumAmbience(key,enabled,level){
  const lease=useRef(null),latest=useRef(level);latest.current=level;
  useEffect(()=>{
    if(!enabled)return;
    const owner=stadiumBed.claim(key,{level:latest.current,speed:1});lease.current=owner;
    return()=>{owner.release();if(lease.current===owner)lease.current=null;};
  },[key,enabled]);
  useEffect(()=>{lease.current?.set({level,speed:1});},[level]);
}
