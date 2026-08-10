const compact = new Intl.NumberFormat('zh-CN',{notation:'compact',maximumFractionDigits:1});
const standard = new Intl.NumberFormat('zh-CN');
export function formatNumber(value,mode='compact'){return (mode==='full'?standard:compact).format(Number(value)||0)}
export function formatPercent(value){return `${Number(value||0).toFixed(value>=10?1:2)}%`}
export function formatUpdated(iso){if(!iso)return '尚未更新';const seconds=Math.max(0,Math.round((Date.now()-new Date(iso))/1000));if(seconds<5)return '刚刚更新';if(seconds<60)return `${seconds} 秒前`;return `${Math.floor(seconds/60)} 分钟前`}
export function energyRatio(room){return room.energyCapacity?room.energyAvailable/room.energyCapacity*100:0}
