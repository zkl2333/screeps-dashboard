import {useCallback,useEffect,useState} from 'react';
import {api} from '../lib/api.js';
export function useDashboard(){
  const [overview,setOverview]=useState(null);const [config,setConfig]=useState(null);const [loading,setLoading]=useState(true);const [error,setError]=useState(null);
  const refresh=useCallback(async()=>{setLoading(true);try{const [nextConfig,nextOverview]=await Promise.all([api('/api/config'),api('/api/overview')]);setConfig(nextConfig);setOverview(nextOverview);setError(null)}catch(e){setError(e.message)}finally{setLoading(false)}},[]);
  useEffect(()=>{refresh();const timer=setInterval(refresh,30_000);return()=>clearInterval(timer)},[refresh]);
  return {overview,config,loading,error,refresh};
}
export function useRoomDetail(room,shard,open){
  const [data,setData]=useState(null);const [history,setHistory]=useState([]);const [loading,setLoading]=useState(false);const [error,setError]=useState(null);
  useEffect(()=>{if(!open||!room)return;let active=true;setLoading(true);setError(null);Promise.all([api(`/api/rooms/${room}?shard=${shard}`),api(`/api/rooms/${room}/history?shard=${shard}`)]).then(([d,h])=>{if(active){setData(d);setHistory(h)}}).catch(e=>active&&setError(e.message)).finally(()=>active&&setLoading(false));return()=>{active=false}},[room,shard,open]);
  return {data,history,loading,error};
}
