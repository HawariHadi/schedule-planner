import React, { useEffect, useMemo, useRef, useState } from "react"

const days=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]
const startHour=8
const endHour=22
const totalMinutes=(endHour-startHour)*60
const snap=30
const minBlock=30

function clamp(n,min,max){return Math.max(min,Math.min(max,n))}
function snapTo(n,step){return Math.round(n/step)*step}
function overlaps(a,b){return a.start<b.end&&a.end>b.start}
function colors(c){if(c==="Work")return"bg-blue-500";if(c==="Personal")return"bg-rose-500";if(c==="Study")return"bg-emerald-500";return"bg-amber-500"}

export default function App(){
  const [events,setEvents]=useState(()=>{try{const s=localStorage.getItem("schedule");return s?JSON.parse(s):[]}catch{ return [] }})
  const [title,setTitle]=useState("")
  const [day,setDay]=useState(0)
  const [start,setStart]=useState("09:00")
  const [end,setEnd]=useState("10:00")
  const [cat,setCat]=useState("Work")
  const [dur,setDur]=useState(60)
  const [notice,setNotice]=useState(null)
  const gridRef=useRef(null)
  const [drag,setDrag]=useState(null)

  useEffect(()=>{localStorage.setItem("schedule",JSON.stringify(events))},[events])
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(null),1600);return()=>clearTimeout(t)},[notice])

  const hours=useMemo(()=>{const a=[];for(let h=startHour;h<=endHour;h++)a.push(h);return a},[])

  function toMin(s){const [h,m]=s.split(":").map(Number);return clamp((h-startHour)*60+m,0,totalMinutes)}
  function toTime(m){const abs=startHour*60+m;const h=Math.floor(abs/60);const mm=abs%60;return`${String(h).padStart(2,"0")}:${String(mm).padStart(2,"0")}`}
  function sortedDayList(i){return events.filter(e=>e.day===i).sort((a,b)=>a.start-b.start)}
  function canPlace(c){const same=events.filter(e=>e.day===c.day&&e.id!==c.id);for(const e of same){if(overlaps(c,e))return false}return c.start<c.end}
  function notify(msg){setNotice(msg||"")}

  function addEvent(){
    const s=toMin(start), e=toMin(end)
    const ev={id:crypto.randomUUID(),title:title.trim()||"Event",day,start:s,end:e,cat}
    if(!canPlace(ev)){notify("Blocked: overlaps another event");return}
    setEvents(p=>[...p,ev]);setTitle("")
  }

  function smartSuggest(){
    const dur=Number(dur)
    for(let d=0;d<7;d++){const arr=sortedDayList(d);let cur=0
      for(const ev of arr){if(ev.start-cur>=dur)return{day:d,start:cur,end:cur+dur};cur=Math.max(cur,ev.end)}
      if(totalMinutes-cur>=dur)return{day:d,start:cur,end:cur+dur}}
    return null
  }

  function applySuggest(){
    const s=smartSuggest()
    if(!s){notify("No gap found");return}
    setDay(s.day);setStart(toTime(s.start));setEnd(toTime(s.end));notify(`Suggested ${toTime(s.start)}–${toTime(s.end)} on ${days[s.day]}`)
  }

  function onMouseDown(e,ev,mode){
    e.stopPropagation()
    const col=e.currentTarget.closest("[data-col]")
    const rect=col.getBoundingClientRect()
    const y0=e.clientY-rect.top
    const px=rect.height/totalMinutes
    setDrag({id:ev.id,mode,colRect:rect,pxPerMin:px,start0:ev.start,end0:ev.end,y0,day0:ev.day})
  }

  function onColMouseDown(e,idx){
    const rect=e.currentTarget.getBoundingClientRect()
    const y=e.clientY-rect.top
    const px=rect.height/totalMinutes
    const m=snapTo(y/px,snap)
    const ev={id:crypto.randomUUID(),title:"New",day:idx,start:m,end:clamp(m+60,0,totalMinutes),cat:"Other"}
    if(!canPlace(ev)){notify("Blocked: overlaps another event");return}
    setEvents(p=>[...p,ev])
  }

  useEffect(()=>{
    function onMove(e){
      if(!drag)return
      const y=clamp(e.clientY-drag.colRect.top,0,drag.colRect.height)
      const dmin=snapTo(y/drag.pxPerMin,snap)-snapTo(drag.y0/drag.pxPerMin,snap)
      setEvents(p=>p.map(x=>{
        if(x.id!==drag.id)return x
        if(drag.mode==="move"){const ns=clamp(drag.start0+dmin,0,totalMinutes);const ne=clamp(drag.end0+dmin,0,totalMinutes);return{...x,start:ns,end:ne}}
        if(drag.mode==="resize-top"){const ns=clamp(drag.start0+dmin,0,x.end-minBlock);return{...x,start:ns}}
        if(drag.mode==="resize-bot"){const ne=clamp(drag.end0+dmin,x.start+minBlock,totalMinutes);return{...x,end:ne}}
        return x
      }))
    }
    function onUp(){
      if(!drag)return
      setEvents(p=>{
        const l=[...p];const i=l.findIndex(x=>x.id===drag.id);const ev=l[i]
        const snapd={...ev,start:snapTo(ev.start,snap),end:snapTo(ev.end,snap)}
        if(!canPlace(snapd)){l[i]={...ev,day:drag.day0,start:drag.start0,end:drag.end0};notify("Move blocked")}else l[i]=snapd
        return l
      })
      setDrag(null)
    }
    window.addEventListener("mousemove",onMove)
    window.addEventListener("mouseup",onUp)
    return()=>{window.removeEventListener("mousemove",onMove);window.removeEventListener("mouseup",onUp)}
  },[drag])

  function changeEventDay(id,newDay){
    setEvents(p=>{
      const l=[...p];const i=l.findIndex(x=>x.id===id);const ev=l[i]
      const c={...ev,day:newDay};if(canPlace(c))l[i]=c;else notify("Blocked: overlaps")
      return l
    })
  }

  function removeEvent(id){setEvents(p=>p.filter(e=>e.id!==id))}

  return(
    <div className="max-w-[1200px] mx-auto p-4">
      <h1 className="text-2xl font-semibold mb-4">Interactive Schedule Planner</h1>
      {notice&&<div className="mb-3"><div className="inline-flex items-center gap-2 px-3 py-2 rounded bg-amber-100 text-amber-900 text-sm shadow-sm"><span>⚠️</span><span>{notice}</span></div></div>}

      <div className="grid md:grid-cols-5 gap-3 mb-4">
        <input className="border rounded px-3 py-2" placeholder="Title" value={title} onChange={e=>setTitle(e.target.value)} />
        <select className="border rounded px-3 py-2" value={day} onChange={e=>setDay(Number(e.target.value))}>{days.map((d,i)=><option key={d} value={i}>{d}</option>)}</select>
        <input className="border rounded px-3 py-2" type="time" value={start} onChange={e=>setStart(e.target.value)} min="08:00" max="22:00" step="1800" />
        <input className="border rounded px-3 py-2" type="time" value={end} onChange={e=>setEnd(e.target.value)} min="08:00" max="22:00" step="1800" />
        <select className="border rounded px-3 py-2" value={cat} onChange={e=>setCat(e.target.value)}><option>Work</option><option>Personal</option><option>Study</option><option>Other</option></select>
      </div>

      <div className="flex flex-wrap gap-3 mb-6">
        <button onClick={addEvent} className="px-4 py-2 bg-black text-white rounded">Add</button>
        <div className="flex items-center gap-2">
          <input className="border rounded px-2 py-2 w-24" type="number" min="30" step="30" value={dur} onChange={e=>setDur(e.target.value)} />
          <button onClick={applySuggest} className="px-4 py-2 bg-slate-700 text-white rounded">Smart Suggest</button>
        </div>
        <button onClick={()=>setEvents([])} className="px-4 py-2 bg-slate-200 rounded">Clear</button>
      </div>

      <div ref={gridRef} className="hidden md:grid grid-cols-8 gap-2">
        <div className="text-sm text-slate-600 select-none">{hours.map((h,i)=><div key={i} className="h-16">{String(h).padStart(2,"0")}:00</div>)}</div>
        {days.map((d,idx)=>{
          const list=sortedDayList(idx)
          return(
            <div key={d} data-col className="relative bg-white border rounded overflow-hidden" onMouseDown={e=>onColMouseDown(e,idx)} onDragOver={e=>e.preventDefault()} onDrop={e=>{const id=e.dataTransfer.getData("text/plain");changeEventDay(id,idx)}}>
              <div className="absolute inset-0">{hours.slice(0,-1).map((_,i)=><div key={i} className="h-16 border-b border-slate-100" />)}</div>
              {list.map(ev=>{
                const top=(ev.start/totalMinutes)*100
                const h=((ev.end-ev.start)/totalMinutes)*100
                return(
                  <div key={ev.id} draggable onDragStart={e=>e.dataTransfer.setData("text/plain",ev.id)} className={`absolute left-1 right-1 rounded text-white ${colors(ev.cat)} shadow`} style={{top:`${top}%`,height:`${h}%`}}>
                    <div className="flex justify-between items-center px-2 py-1 cursor-grab" onMouseDown={e=>onMouseDown(e,ev,"move")}>
                      <div className="truncate text-sm">{ev.title}</div>
                      <button onClick={e=>{e.stopPropagation();removeEvent(ev.id)}} className="text-xs bg-black/30 px-2 py-0.5 rounded">x</button>
                    </div>
                    <div className="absolute left-0 right-0 h-2 -top-1 cursor-ns-resize" onMouseDown={e=>onMouseDown(e,ev,"resize-top")} />
                    <div className="absolute left-0 right-0 h-2 -bottom-1 cursor-ns-resize" onMouseDown={e=>onMouseDown(e,ev,"resize-bot")} />
                    <div className="px-2 text-xs opacity-90">{toTime(ev.start)}–{toTime(ev.end)}</div>
                  </div>)})}
            </div>)})}
      </div>

      <div className="md:hidden space-y-3">
        {days.map((d,i)=>{
          const list=sortedDayList(i)
          return(
            <div key={d} className="bg-white border rounded">
              <div className="px-3 py-2 font-medium">{d}</div>
              <div className="divide-y">
                {list.length===0&&<div className="px-3 py-3 text-slate-500">No events</div>}
                {list.map(ev=>(
                  <div key={ev.id} className="px-3 py-2 flex items-center justify-between">
                    <div><div className="text-sm font-medium">{ev.title}</div><div className="text-xs text-slate-500">{toTime(ev.start)}–{toTime(ev.end)} • {ev.cat}</div></div>
                    <div className="flex items-center gap-2">
                      <select className="border rounded px-2 py-1 text-xs" value={ev.day} onChange={e=>changeEventDay(ev.id,Number(e.target.value))}>{days.map((x,j)=><option key={x} value={j}>{x}</option>)}</select>
                      <button onClick={()=>removeEvent(ev.id)} className="text-xs px-2 py-1 bg-slate-200 rounded">Del</button>
                    </div>
                  </div>))}
              </div>
            </div>)})}
      </div>
    </div>
  )
}
